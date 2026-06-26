# 架构设计

## 系统架构总览 (C4 Level 1 — 系统上下文)

```mermaid
C4Context
    title WhatsApp Bot — 系统上下文图

    Person(user, "用户", "通过 Tauri 桌面应用操作")
    System(bot, "WhatsApp Bot", "WhatsApp 自动化桌面应用")
    System_Ext(wa, "WhatsApp Web", "Meta WhatsApp 网页版")

    Rel(user, bot, "操作界面", "Vue 3 + Element Plus")
    Rel(bot, wa, "自动化控制", "Puppeteer + whatsapp-web.js")
```

## 容器图 (C4 Level 2)

```mermaid
graph TD
    subgraph "Tauri Desktop App"
        subgraph "前端层 (Vue 3)"
            VUE["Vue 3 SPA<br/>Element Plus + Pinia<br/>:1420"]
        end
        subgraph "Rust 桥接层"
            RUST["Tauri Commands<br/>reqwest 代理<br/>进程管理"]
        end
        subgraph "Node.js 后端 :3003"
            EXPRESS["Express 5 API"]
            SOCKET["Socket.io"]
            MW["中间件链<br/>ErrorHandler | Validator | Metrics"]
            ROUTES["12个路由模块"]
            SERVICES["业务服务层<br/>ClientManager | RateLimiter | MessageRandomizer"]
            SIM["模拟器<br/>Typing | Mouse | Scroll | Behavior"]
            DB["SQLite<br/>better-sqlite3"]
        end
        subgraph "浏览器层"
            PUPPET["Puppeteer"]
            WA["WhatsApp Web"]
        end
    end

    VUE -->|HTTP REST| EXPRESS
    VUE <-->|WebSocket| SOCKET
    RUST -->|reqwest| EXPRESS
    EXPRESS --> MW
    MW --> ROUTES
    ROUTES --> SERVICES
    SERVICES --> DB
    SERVICES --> PUPPET
    PUPPET --> WA
    ROUTES --> SIM
    SIM --> PUPPET
```

## 组件图 (C4 Level 3 — API 层)

```mermaid
graph TD
    subgraph "中间件链 (按执行顺序)"
        CORS["CORS 中间件"]
        LIMIT["Rate Limiter<br/>60s/1000req<br/>本地IP跳过"]
        JSON["JSON Parser<br/>10MB limit"]
        METRICS["Metrics 中间件<br/>请求计数/延迟/状态码"]
    end

    subgraph "路由模块"
        H["/api/health<br/>健康检查"]
        HDB["/api/health/db<br/>数据库连接"]
        STA["/api/status<br/>连接状态"]
        ACC["/api/accounts<br/>账号管理"]
        BC["/api/broadcast<br/>群发消息"]
        AR["/api/autoreply<br/>自动回复"]
        CON["/api/contacts<br/>联系人"]
        SCH["/api/schedule<br/>定时任务"]
        GRP["/api/groups<br/>群组管理"]
        CHAT["/api/chat<br/>聊天管理"]
        MEDIA["/api/media<br/>媒体文件"]
        EXTRA["/api/extras<br/>扩展功能"]
        IMP["/api/imported-contacts<br/>导入联系人"]
        MTR["/api/metrics<br/>监控指标"]
    end

    subgraph "错误处理尾端"
        NF["Not Found Handler<br/>404 → AppError"]
        EH["Global Error Handler<br/>统一错误格式"]
    end

    CORS --> LIMIT --> JSON --> METRICS
    METRICS --> H & HDB & STA & ACC & BC & AR & CON & SCH & GRP & CHAT & MEDIA & EXTRA & IMP & MTR
    H & HDB & STA & ACC & BC & AR & CON & SCH & GRP & CHAT & MEDIA & EXTRA & IMP & MTR --> NF
    NF --> EH
```

## 通信模式

```mermaid
sequenceDiagram
    participant User as 用户 (Vue 前端)
    participant API as Express API
    participant CM as Client Manager
    participant PP as Puppeteer
    participant WA as WhatsApp Web
    participant DB as SQLite

    User->>API: POST /api/accounts/login
    API->>CM: initClient(accountId)
    CM->>PP: launch browser
    PP->>WA: navigate & inject
    WA-->>PP: QR code
    PP-->>CM: QR event
    CM-->>API: qr_code event
    API-->>User: { qrCode: "data:image..." }

    User->>API: QR scanned
    WA-->>PP: authenticated
    PP-->>CM: ready event
    CM->>DB: UPDATE accounts SET status='online'
    CM-->>API: ready
    API-->>User: { status: "connected" }
```

## 技术决策摘要

| 决策 | 选择 | 理由 | ADR |
|------|------|------|-----|
| 桌面框架 | Tauri v2 | 体积小、性能好、Rust 安全 | [0001](adr/0001-use-tauri-v2-for-desktop.md) |
| 浏览器自动化 | Puppeteer + whatsapp-web.js | 成熟生态、完整 API | [0002](adr/0002-use-puppeteer-whatsapp-web.md) |
| 本地存储 | SQLite | 零配置、嵌入式、适合桌面应用 | [0003](adr/0003-use-sqlite-for-local-storage.md) |
| 数据库迁移 | 自建迁移系统 | 轻量、可回滚、无额外依赖 | [0004](adr/0004-add-migration-system.md) |
| 错误处理 | 统一 AppError 中间件 | 分类清晰、开发/生产区分 | [0005](adr/0005-unified-error-handling.md) |

## 安全架构

```
┌─────────────────────────────────────────────┐
│                    安全层                      │
├─────────────┬───────────────┬─────────────────┤
│ 浏览器指纹伪装 │  频率限制      │  请求验证         │
│ 10项反检测    │ Rate Limiter  │ Validator       │
│ UA/WebGL/    │ 60s/1000req   │ schema 校验      │
│ Canvas/Audio │ 本地IP跳过     │                  │
├─────────────┼───────────────┼─────────────────┤
│ 行为模拟      │  配额控制      │  错误不泄露       │
│ 打字/鼠标/   │ 每日发送上限   │ 生产环境隐藏      │
│ 滚动随机延迟  │ 安全级别联动   │ stack trace      │
└─────────────┴───────────────┴─────────────────┘
```