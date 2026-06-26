# ADR-0001: 选择 Tauri v2 作为桌面壳

## 状态
已采纳 (2025-Q4)

## 背景
需要将 WhatsApp-web-bot 从纯 Web 版迁移到桌面应用，以便管理本地进程（Node.js 后端 + Puppeteer）并能打包分发。

## 决策
选择 Tauri v2 而非 Electron。

## 备选方案

| 方案 | 优点 | 缺点 |
|------|------|------|
| **Tauri v2** (选定) | 体积小 (~10MB)、内存低、用系统 WebView | Rust 学习成本、社区较新 |
| Electron | 生态成熟、文档丰富 | 体积大 (150MB+)、内存占用高 |
| NW.js | 简单直接 | 已过时、社区萎缩 |

## 理由
- 本应用的核心价值在于后端自动化（Puppeteer），前端只是控制面板
- Tauri 的轻量特点更适合这种"壳+后端"架构
- Rust 侧仅用于进程管理、IPC 和系统交互，逻辑简单
- v2 相比 v1 改进了 capabilities 系统和移动端支持

## 代价
- 需要理解 Tauri v2 的 capabilities 权限机制
- WebView2 会拦截 localhost 请求，需通过 Rust invoke + reqwest 代理
- 打包时需额外处理 portable Node.js 和 Chromium

## 关联
- 项目规则: Tauri v2 custom commands 必须在 capabilities 文件中显式列出
- 检测: 用多层检测 (window.__TAURI_INTERNALS__, window.__TAURI__, userAgent)