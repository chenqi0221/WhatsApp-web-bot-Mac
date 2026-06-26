# WhatsApp Bot 测试程序

## 测试目标
验证账号管理、群发限制、广播服务等核心模块的正确性与稳定性，覆盖正常场景、边界条件和异常情况。

## 测试范围
- **单元测试**: `tests/unit/`
  - `account-repository.test.js` — 账号数据仓库 CRUD、统计、每日限制
  - `account-store.test.js` — 账号管理服务、格式化、业务逻辑
  - `rate-limiter.test.js` — 发送频率限制、每日上限、账号隔离
  - `broadcast.test.js` — 广播进度、停止、间隔计算
  - `message-randomizer.test.js` — 消息随机化、URL 保护
- **集成测试**: `tests/integration/`
  - `api-routes.test.js` — 基于内存数据库的 Express 路由集成测试（无需外部服务）
  - `api.test.js` — 端到端 API 测试（需要后端服务在运行）

## 测试环境
- Node.js v18+（内置 `node:test` 运行器）
- `better-sqlite3` 内存数据库（测试隔离）
- 无需额外测试框架依赖

## 运行测试

```bash
# 运行全部测试
npm test

# 仅运行单元测试
npm run test:unit

# 仅运行集成测试（内存数据库，无需服务）
npm run test:integration

# 端到端测试（需先启动后端服务）
npm run test:e2e
```

## 测试数据准备
测试使用 `helpers/test-db.js` 创建内存 SQLite 数据库并自动执行 `001_initial_schema.sql` 迁移。每个测试用例在 `beforeEach` 中重置数据库，确保测试完全隔离。

## 测试结果记录
`node:test` 运行器自动输出 TAP 格式结果，包含：
- 通过/失败计数
- 失败用例的断言详情与堆栈
- 测试执行耗时

## 覆盖场景
| 场景类型 | 覆盖内容 |
|---------|---------|
| 正常场景 | 账号创建、查询、更新、删除；发送计数递增；等级切换 |
| 边界条件 | 每日上限恰好达到、跨日重置、`dailyLimit >= dailySent`、空输入 |
| 异常情况 | 非法等级、不存在的账号、重复 ID、缺失必填字段、404 路由 |
