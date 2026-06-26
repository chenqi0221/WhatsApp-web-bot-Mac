# WhatsApp Bot — Tauri 桌面版

基于 **whatsapp-web.js** + **Puppeteer** + **Tauri v2** 的 WhatsApp 自动化桌面应用，支持多账号管理、智能群发、自动回复、反检测、人类行为模拟。

## 技术栈

| 层 | 技术 |
|---|------|
| 桌面壳 | Tauri v2 (Rust) |
| 前端 | Vue 3 + Element Plus + Pinia + TypeScript + Vite |
| 后端 | Node.js + Express 5 + Socket.io |
| 浏览器 | Puppeteer + whatsapp-web.js |
| 数据库 | SQLite (better-sqlite3) |
| 日志 | Winston |

## 架构概览

```mermaid
graph TD
    subgraph Desktop["Tauri v2 桌面壳"]
        FE["Vue 3 前端 :1420"]
        RS["Rust 命令层"]
    end
    subgraph Backend["Node.js 后端 :3003"]
        API["Express API"]
        WS["Socket.io"]
        MW["中间件"]
        DB["SQLite"]
    end
    subgraph Browser["Puppeteer 浏览器"]
        WA["WhatsApp Web"]
    end
    FE -->|fetch| API
    FE <-->|WebSocket| WS
    RS -->|reqwest 代理| API
    API -->|Puppeteer| WA
    API --> DB
```

## 快速开始

### 安装依赖

```bash
npm run install:all
```

### 开发模式

```bash
# 终端1：启动后端
npm run dev:backend

# 终端2：启动前端
npm run dev

# 或者用 Tauri 桌面模式
npm run tauri:dev
```

访问 `http://localhost:1420`，扫码登录即可使用。

### 环境变量

| 变量 | 默认值 | 说明 |
|------|--------|------|
| `NODE_PORT` | `3003` | 后端端口 |
| `NODE_ENV` | `development` | 运行环境 |
| `DB_PATH` | `./data/bot.db` | 数据库路径 |
| `LOG_LEVEL` | `info` | 日志级别 |
| `WA_HEADLESS` | `true` | 无头模式 |

## 主要功能

- **多账号管理** — 多 WhatsApp 账号同时在线，独立状态管理
- **智能群发** — 多模板随机选择、7种消息随机化策略、模拟人类作息发送
- **自动回复** — 关键词匹配、正则匹配、时间段控制
- **安全级别** — 新账号/稳定/老账号三级控制，每日配额限制
- **反检测** — 10项浏览器指纹伪装、打字/鼠标/滚动行为模拟
- **联系人管理** — 多账号通讯录、CSV导入导出、分组管理
- **定时任务** — Cron 表达式定时群发、自动回复

## 项目结构

```
WhatsApp-web-bot/
├── src/                        # Vue 3 前端 (Tauri 桌面界面)
│   ├── views/                  # 页面组件
│   ├── components/             # 通用组件
│   ├── stores/                 # Pinia 状态管理
│   └── router/                 # 路由配置
├── src-node/                   # Node.js 后端
│   ├── api-server.js           # Express 服务入口
│   ├── index.js                # 启动入口
│   ├── routes/                 # API 路由 (12个)
│   │   ├── accounts.js         # 账号管理
│   │   ├── broadcast.js        # 群发消息
│   │   ├── autoreply.js        # 自动回复
│   │   ├── contacts.js         # 联系人
│   │   ├── schedule.js         # 定时任务
│   │   ├── groups.js           # 群组管理
│   │   ├── chatmanage.js       # 聊天管理
│   │   ├── media.js            # 媒体文件
│   │   ├── extras.js           # 扩展功能
│   │   ├── imported-contacts.js# 导入联系人
│   │   ├── status.js           # 连接状态
│   │   └── health.js           # 健康检查
│   ├── services/               # 业务逻辑层
│   │   ├── client-manager.js   # WhatsApp 客户端管理
│   │   ├── rate-limiter.js     # 频率限制
│   │   ├── message-randomizer.js# 消息随机化
│   │   └── anti-detection.js   # 反检测
│   ├── simulators/             # 行为模拟
│   │   ├── typing.js           # 打字模拟
│   │   ├── mouse.js            # 鼠标模拟
│   │   ├── scroll.js           # 滚动模拟
│   │   └── behavior.js         # 行为链
│   ├── middleware/              # 中间件
│   │   ├── error-handler.js    # 统一错误处理
│   │   ├── validator.js        # 请求验证
│   │   └── metrics.js          # 监控指标
│   ├── db/                     # 数据库
│   │   ├── connection.js       # 连接 + 迁移
│   │   └── migration-runner.js # 迁移引擎
│   ├── migrations/             # SQL迁移文件
│   ├── config/                 # 配置
│   │   ├── default.js          # 默认配置
│   │   └── environments.json   # 环境分层
│   └── utils/                  # 工具
│       ├── logger.js           # Winston 日志
│       └── container.js        # DI 容器
├── src-tauri/                  # Tauri Rust 代码
├── tests/                      # E2E 测试 (Playwright)
│   └── e2e/                    # 冒烟测试
├── docs/                       # 文档
│   ├── adr/                    # 架构决策记录
│   ├── openapi.json            # API 文档
│   ├── types.json              # 共享类型定义
│   └── typescript-migration.md # TS 迁移指南
├── .github/workflows/          # CI/CD
└── package.json                # 前端依赖
```

## 测试

```bash
# Node.js 集成测试
cd src-node && npm test

# 前端构建
npm run build

# Tauri 构建
npm run tauri:build
```

## 文档

- [架构设计](docs/ARCHITECTURE.md) — 系统架构 + Mermaid 图
- [数据模型](docs/DATA_MODEL.md) — 数据库表结构 + ER 图
- [API 文档](docs/openapi.json) — OpenAPI 3.0.3 规范
- [架构决策记录](docs/adr/) — 关键技术决策及理由
- [测试策略](docs/TESTING.md) — 测试分层与方法
- [错误码对照](docs/ERROR_CODES.md) — 全部错误码说明
- [代码风格](docs/CODE_STYLE.md) — 编码规范
- [Git 工作流](docs/GIT_WORKFLOW.md) — 分支与提交规范
- [Code Review](docs/CODE_REVIEW.md) — Review 检查清单
- [部署指南](docs/DEPLOYMENT.md) — 环境配置与部署
- [WebSocket 事件](docs/WEBSOCKET_EVENTS.md) — 实时通信事件
- [贡献指南](CONTRIBUTING.md) — 如何参与开发
- [变更日志](CHANGELOG.md) — 版本变更记录

## 许可证

[MIT](LICENSE)