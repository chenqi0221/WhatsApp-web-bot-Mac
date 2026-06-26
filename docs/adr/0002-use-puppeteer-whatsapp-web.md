# ADR-0002: 使用 Puppeteer + whatsapp-web.js 实现 WhatsApp 自动化

## 状态
已采纳 (2025-Q3)

## 背景
需要通过程序化方式发送 WhatsApp 消息、管理联系人、执行群发任务。WhatsApp 没有官方 Business API 可用于批量私信场景。

## 决策
使用 whatsapp-web.js (基于 Puppeteer) 实现 WhatsApp Web 自动化。

## 备选方案

| 方案 | 优点 | 缺点 |
|------|------|------|
| **Puppeteer + whatsapp-web.js** (选定) | Node.js 生态、社区活跃、文档完整 | 依赖 Chrome/Chromium (350MB)、检测风险 |
| WhatsApp Business API | 官方支持、稳定 | 需企业认证、仅支持模板消息、成本高 |
| Playwright + 自研 | 跨浏览器支持 | 缺少 WhatsApp 协议封装 |
| Selenium | 成熟 | 性能差、WhatsApp 专项支持弱 |

## 理由
- whatsapp-web.js 封装了 WhatsApp Web 的完整协议（QR 登录、消息、联系人、群组）
- Node.js 生态下 Puppeteer 是最成熟的浏览器自动化方案
- 开源社区活跃，有持续的反检测更新

## 代价
- 需携带 Chromium (~350MB) 作为 portable 依赖
- WhatsApp Web 检测机制升级时可能短暂不可用
- 二维码登录需要物理手机扫码

## 关联
- 防检测: 模拟打字 (typing.js)、模拟鼠标 (mouse.js)、人性化间隔
- 速率限制: rate-limits.js 按账号安全级别控制