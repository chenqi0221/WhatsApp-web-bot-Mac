# WebSocket 事件文档

前端通过 Socket.io 与后端建立 WebSocket 连接，实时接收状态变更通知。

## 连接

```javascript
const socket = io('http://localhost:3003');
```

## 服务端 → 客户端事件

### 账号连接状态

| 事件 | Payload | 说明 |
|------|---------|------|
| `qr_code` | `{ accountId, qrCode }` | 扫码登录二维码(base64) |
| `connection_status` | `{ accountId, status }` | 状态变化：`authenticated` / `ready` / `disconnected` |
| `connection_error` | `{ accountId, message }` | 连接错误 |

### 群发进度

| 事件 | Payload | 说明 |
|------|---------|------|
| `broadcast:start` | `{ accountId, targetCount }` | 群发开始 |
| `broadcast:progress` | `{ accountId, sent, failed, total, currentChat }` | 实时进度 |
| `broadcast:complete` | `{ accountId, sentCount, failedCount, runId }` | 群发完成 |
| `broadcast:error` | `{ accountId, chatId, error }` | 单条发送失败 |
| `broadcast:pause` | `{ accountId, reason }` | 暂停（频率限制/休息时间） |
| `broadcast:resume` | `{ accountId }` | 恢复发送 |

### 账号操作

| 事件 | Payload | 说明 |
|------|---------|------|
| `account:update` | `{ accountId, dailySent, totalSent, ... }` | 账号数据更新 |
| `account:logout` | `{ accountId }` | 账号已登出 |

### 联系人同步

| 事件 | Payload | 说明 |
|------|---------|------|
| `contacts:sync_start` | `{ accountId }` | 开始同步 |
| `contacts:sync_progress` | `{ accountId, current, total }` | 同步进度 |
| `contacts:sync_complete` | `{ accountId, count }` | 同步完成 |

### 模拟行为反馈

| 事件 | Payload | 说明 |
|------|---------|------|
| `sim:typing` | `{ accountId, chatId, duration }` | 模拟打字中 |
| `sim:pause` | `{ accountId, chatId, duration }` | 模拟暂停 |

## 客户端 → 服务端事件

| 事件 | Payload | 说明 |
|------|---------|------|
| `start_broadcast` | `{ accountId, config }` | 触发群发 |
| `stop_broadcast` | `{ accountId }` | 停止群发 |
| `refresh_contacts` | `{ accountId }` | 刷新通讯录 |

## 错误事件

| 事件 | Payload | 说明 |
|------|---------|------|
| `error` | `{ message, code }` | 通用错误 |

## 前端监听示例

```typescript
import { io } from 'socket.io-client';

const socket = io('http://localhost:3003');

// 监听连接状态
socket.on('connection_status', (data) => {
    if (data.status === 'ready') {
        console.log('账号已连接:', data.accountId);
    }
});

// 监听群发进度
socket.on('broadcast:progress', (data) => {
    const percent = Math.round((data.sent / data.total) * 100);
    updateProgressBar(percent);
});

// 监听群发完成
socket.on('broadcast:complete', (data) => {
    showToast(`群发完成: 成功${data.sentCount}条, 失败${data.failedCount}条`);
});

// 监听通用错误
socket.on('error', (data) => {
    showError(data.message);
});