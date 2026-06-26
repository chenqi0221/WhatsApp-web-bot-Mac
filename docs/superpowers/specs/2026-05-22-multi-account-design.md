# 多账号管理系统 — 设计文档

**日期**: 2026-05-22
**版本**: v1

---

## 1. 需求概述

将 WhatsApp Bot 从单账号改造为**多账号独立运行**系统：

1. **账号管理页统一管理**：创建、编辑、删除账号，每个账号绑定独立浏览器
2. **多账号同时登录**：每个账号有自己的 Puppeteer 浏览器实例和 WhatsApp Web session，互不干扰
3. **仪表盘账号切换**：单窗口模式下通过下拉框切换活跃账号，所有操作（发消息、查联系人等）自动关联当前选中账号
4. **群发多账号轮动**：发送导入联系人时，按账号等级依次排尽配额（新号30条 → 稳定号80条 → 成熟号150条），自动切换

---

## 2. 架构概要

```
┌─────────────────────────────────────────────────┐
│              前端 (Vue + Pinia)                  │
│  activeAccountStore — 全局活跃账号ID状态          │
│  仪表盘 / 账号管理 / 广播页面 / 其他功能          │
│  所有 API 请求自动附加 clientId                   │
└─────────────────┬───────────────────────────────┘
                  │
                  ▼
┌─────────────────────────────────────────────────┐
│           后端 (Express + Socket.IO)             │
│  API 中间件: 解析 clientId → req.clientRef      │
│  client-manager: 多客户端 (独立浏览器/独立session)│
│  rate-limiter: 按账号独立计数                    │
│  broadcast: 多账号轮动引擎                       │
└─────────────────────────────────────────────────┘
```

核心原则：**前端选账号 → 所有操作自动用该账号 → 后端按账号隔离速率和计数**

---

## 3. 后端改动

### 3.1 速率限制按账号隔离 (`rate-limiter.js`)

**现状**: 全局单例 `dailySendStats`，`canSend()` 不区分账号
**改为**:

```javascript
const accountStats = new Map()  // accountId → { date, sent, failed }

function canSend(accountId)       // 按账号检查
function recordSend(accountId, success)  // 按账号记录
function getDailyStats(accountId) // 按账号查询
function setAccountLevel(accountId, level) // 按账号设置等级
```

- 每日跨天后自动重置各账号计数
- `initClient` ready 后从数据库 `accounts.daily_sent` + `accounts.daily_date` 恢复当日计数
- 发送结束后同步回数据库

### 3.2 客户端管理增强 (`client-manager.js`)

- 已有基础：每个 `clientId` 对应独立的 Puppeteer 浏览器 + `whatsapp-web.js` client + 独立 session 目录
- `initClient()` ready 后自动回填 `rate-limiter` 的当日计数
- `getAllClients()` 扩充返回：`pushname`、`phone`、`connectedAt`、连接时长、账号等级
- 通过 Socket.IO `status` 事件广播各账号状态变化

### 3.3 账号管理 API (`routes/accounts.js`)

新增接口：

| 方法 | 路径 | 功能 |
|------|------|------|
| POST | `/api/accounts/:id/login` | 启动该账号浏览器，开始 WhatsApp 登录流程 |
| POST | `/api/accounts/:id/logout` | 断开该账号连接，关闭浏览器 |
| GET  | `/api/accounts/:id/qr` | 获取该账号当前 QR 码 |
| POST | `/api/accounts/batch-login` | 批量启动多个账号登录 |

登录状态通过 Socket.IO `status` 事件实时推送。

### 3.4 广播多账号轮动 (`broadcast.js` + `services/broadcast.js`)

**轮动策略**: 依次排尽

```
输入: 参与账号列表 [A(新号), B(稳定号), C(成熟号)]
     目标联系人列表 groupA

for each 联系人 in 目标列表:
    找下一个还有配额且 client ready 的账号
    if 所有账号配额用完 → 结束，提示
    用该账号的 client.sendMessage() 发送
    记录 accountId 到 broadcast_details
    该账号计数器 +1
```

**前端请求参数新增**:
```json
{
  "targetType": "imported",
  "rotationAccountIds": ["acc_xxx", "acc_yyy"],
  "autoRotation": true
}
```

**广播明细** (`broadcast_details`) 中每条记录携带 `account_id`，可追溯每条消息由哪个账号发出。

### 3.5 API 中间件 (`api-server.js`)

保持现有逻辑不变：
```javascript
app.use('/api', (req, _res, next) => {
    const clientId = req.query.clientId || (req.body && req.body.clientId) || null;
    const resolved = resolveClient(clientId);
    req.clientRef = { client: resolved?.client || null, currentClientId: resolved?.clientId || clientId || null };
    req.clientState = resolved?.state || { status: 'disconnected', qr: null, connectedAt: null };
    next();
});
```

前端 `tauri.ts` 自动在所有 API 请求中附加 `clientId`。

---

## 4. 前端改动

### 4.1 全局活跃账号状态

**新建** `src/stores/activeAccount.ts`:

```typescript
export const useActiveAccountStore = defineStore('activeAccount', () => {
    const activeAccountId = ref<string | null>(null)

    function setActive(id: string) {
        activeAccountId.value = id
    }

    function getClientId(): string | null {
        return activeAccountId.value
    }

    return { activeAccountId, setActive, getClientId }
})
```

`src/api/tauri.ts` 的 `getClientId()` 改为从 `useActiveAccountStore` 读取。

### 4.2 仪表盘 (`Dashboard.vue`)

- 账号下拉框改为**即时切换**（移除「先断开才能切换」限制）
- 切换后：仪表盘信息实时更新（头像、pushname、手机号、在线状态）
- 显示当前账号的今日发送进度
- 选中未登录账号时提示扫码

### 4.3 账号管理页 (`AccountManage.vue`)

新增功能：
- 每个账号卡片增加「登录」/「断开」按钮
- 等待扫码时卡片内嵌 QR 码显示
- 在线账号显示：头像、pushname、手机号、在线时长、今日进度条
- 「一键全部登录」按钮：批量启动所有未登录账号

### 4.4 广播页面 (`Broadcast.vue`)

新增功能：
- 发送对象为「导入联系人」时，显示「参与轮动账号」多选区域
- 每个账号显示：名称、等级徽章、今日已发/配额
- 发送过程中实时展示：
  - 当前正在用哪个账号发送（高亮）
  - 何时触发账号切换及原因（配额用完）
  - 轮动日志

---

## 5. 数据库改动

**无需新增表。** `accounts` 表已有所有必要字段。

`broadcast_details.account_id` + `broadcast_records.account_id` 新增轮动场景下的多账号关联（轮动广播时 `broadcast_records.account_id` 记录发起账号，`broadcast_details.account_id` 记录每条的实际发送账号）。

---

## 6. 文件清单

### 新建文件
| 文件 | 说明 |
|------|------|
| `src/stores/activeAccount.ts` | 全局活跃账号 Pinia store |

### 修改文件
| 文件 | 改动 |
|------|------|
| `src-node/services/rate-limiter.js` | 全局计数器 → 按账号 Map 管理 |
| `src-node/services/client-manager.js` | 增加 `batchInitClients`、账号信息查询 |
| `src-node/routes/accounts.js` | 新增登录/登出/QR 查询接口 |
| `src-node/routes/broadcast.js` | 广播增加多账号轮动参数和逻辑 |
| `src-node/services/broadcast.js` | 广播引擎支持按账号轮动切换 client |
| `src/api/tauri.ts` | `getClientId()` 读 Pinia store |
| `src/views/Dashboard.vue` | 即时账号切换、当前账号展示 |
| `src/views/AccountManage.vue` | 登录按钮、QR 码、批量登录 |
| `src/views/Broadcast.vue` | 轮动账号选择、实时切换展示 |