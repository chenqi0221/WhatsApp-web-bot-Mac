# 变更日志

## [3.0.0] — 2025-05

### 架构重构
- 迁移至 **Tauri v2** 桌面框架，替代纯 Web 架构
- Node.js 后端独立为 `src-node/` 目录
- Rust 层负责进程管理和网络代理

### 新增
- 统一错误处理中间件 (`AppError` 体系)
- 请求验证中间件 (`validator.js`)
- 健康检查路由 (`/api/health`, `/api/health/db`)
- Metrics 监控中间件 (`/api/metrics`)
- 数据库迁移系统 (`migration-runner.js`)
- 集成测试框架 (`api.test.js`)
- E2E 冒烟测试 (`smoke.spec.ts`)
- OpenAPI 3.0.3 规范文档
- 共享类型定义 (`types.json`)
- 环境配置分层 (`environments.json`)
- DI 容器 (`container.js`)
- TypeScript 迁移指南
- 5个架构决策记录 (ADR)

### 修复
- 群发功能竞态条件修复 (`_runId` 机制)
- Emoji 打字模拟不支持问题（Unicode 码点拆分）
- 模拟打字默认开启问题（`?? true` → `?? false`）

---

## [2.0.0] — 2025-03

### 新增
- 群发消息功能
- 多模板随机选择
- 7种消息随机化策略
- 账号安全级别控制（新账号/稳定/老账号）
- 人类行为模拟（打字、鼠标、滚动）
- 浏览器指纹伪装（10项反检测）
- 每日发送配额限制
- 联系人管理与CSV导出

### 修复
- 频率限制过严导致新账号无法发送

---

## [1.0.0] — 2025-01

### 初始版本
- 基于 whatsapp-web.js 的 WhatsApp Web 自动化
- 扫码登录
- 基础消息收发
- Express API 服务