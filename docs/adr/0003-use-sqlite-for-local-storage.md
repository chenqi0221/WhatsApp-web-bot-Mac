# ADR-0003: 使用 SQLite 作为本地存储

## 状态
已采纳 (2025-Q3)

## 背景
桌面应用需要本地持久化：账号信息、登录历史、联系人缓存、广播记录。不需要服务端数据库。

## 决策
使用 SQLite (better-sqlite3) 作为本地数据库。

## 备选方案

| 方案 | 优点 | 缺点 |
|------|------|------|
| **SQLite (better-sqlite3)** (选定) | 零配置、单文件、同步 API 性能好 | 并发写入受限 |
| LowDB / NeDB | 纯 JS、轻量 | 大数据量性能差、查询能力弱 |
| PostgreSQL | 功能完整 | 需安装服务、桌面应用过度 |
| IndexedDB (浏览器) | 无依赖 | 数据不跨 session、Tauri 环境不稳定 |

## 理由
- 桌面单用户场景，SQLite 的并发限制不是问题
- better-sqlite3 提供同步 API，代码简单
- WAL 模式提供可接受的读写并发
- 单文件备份/迁移方便

## 代价
- 需要原生编译 (better-sqlite3 的 C++ 绑定)
- 缺少 Schema 迁移工具（当前用 try/catch ALTER TABLE 兜底）
- 需人工管理 schema 变更

## 关联
- Schema: db/schema.sql
- 连接管理: db/connection.js (单例模式)
- 迁移: migrations/ (ADR-0004)