# 部署指南

## 环境要求

| 依赖 | 版本要求 |
|------|---------|
| Node.js | >= 18 LTS |
| Chromium | Puppeteer 自动下载 |
| 操作系统 | Windows / macOS / Linux |

## 本地部署

### 1. 安装依赖

```bash
npm run install:all
```

### 2. 启动服务

```bash
# 生产模式：只启动后端
NODE_ENV=production node src-node/index.js

# 开发模式：前后端分离
npm run dev:backend   # 终端1
npm run dev           # 终端2
```

### 3. 验证

```bash
# 健康检查
curl http://localhost:3003/api/health

# 数据库状态
curl http://localhost:3003/api/health/db
```

## Docker 部署

### 构建与启动

```bash
# 构建镜像
docker compose build

# 启动服务
docker compose up -d

# 查看日志
docker compose logs -f

# 停止
docker compose down
```

### 环境变量覆盖

```bash
NODE_PORT=3004 docker compose up -d
```

## Tauri 桌面版打包

### 开发模式

```bash
npm run tauri:dev
```

### 构建安装包

```bash
npm run tauri:build
```

产物在 `src-tauri/target/release/bundle/` 目录。

## 生产环境配置

### 推荐设置

```env
NODE_ENV=production
NODE_PORT=3003
LOG_LEVEL=warn
WA_HEADLESS=true
DB_PATH=./data/bot.db
LOG_FILE_PATH=./logs/prod.log
```

### 进程守护（Windows）

使用 NSSM 注册为 Windows 服务：
```bash
nssm install WhatsAppBot
nssm set WhatsAppBot Application "C:\path\to\node.exe"
nssm set WhatsAppBot AppParameters "index.js"
nssm set WhatsAppBot AppDirectory "C:\path\to\WhatsApp-web-bot\src-node"
nssm start WhatsAppBot
```

### 进程守护（Linux）

使用 systemd：
```ini
[Unit]
Description=WhatsApp Bot Service
After=network.target

[Service]
Type=simple
User=bot
WorkingDirectory=/opt/whatsapp-bot/src-node
ExecStart=/usr/bin/node index.js
Restart=on-failure
RestartSec=5

[Install]
WantedBy=multi-user.target
```

### 进程守护（macOS）

使用 launchd：
```xml
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "...">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.whatsapp.bot</string>
    <key>ProgramArguments</key>
    <array>
        <string>/usr/local/bin/node</string>
        <string>/opt/whatsapp-bot/src-node/index.js</string>
    </array>
    <key>WorkingDirectory</key>
    <string>/opt/whatsapp-bot/src-node</string>
    <key>KeepAlive</key>
    <true/>
</dict>
</plist>
```

## 数据备份

```bash
# 备份数据库
cp data/bot.db "backups/bot_$(date +%Y%m%d_%H%M%S).db"

# 备份认证数据
cp -r .wwebjs_auth_v2 "backups/auth_$(date +%Y%m%d)"

# 备份日志
cp -r logs "backups/logs_$(date +%Y%m%d)"
```

建议每日自动备份，保留最近 7 天的备份。

## 监控

### 健康检查端点
- `GET /api/health` — 服务状态 + 内存使用
- `GET /api/health/db` — 数据库连接检查
- `GET /api/metrics` — 请求统计

### 日志位置
- 文件日志：`logs/app.log`
- 控制台日志：标准输出
- 格式：`[时间] [级别] [模块] 消息`

## 常见问题

| 问题 | 解决方案 |
|------|---------|
| Puppeteer 找不到 Chrome | 设置 `PUPPETEER_EXECUTABLE_PATH` 环境变量 |
| 端口被占用 | 修改 `NODE_PORT` 环境变量 |
| 数据库锁定 | 检查是否有其他进程使用 `data/bot.db` |
| 内存占用高 | 减少同时在线账号数 |
| QR 码扫描失败 | 删除 `.wwebjs_auth_v2/` 重新登录 |