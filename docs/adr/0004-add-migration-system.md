# ADR-0004: 引入数据库迁移系统

## 状态
已采纳 (2026-05)

## 背景
当前 `db/connection.js` 用 `try/catch ALTER TABLE` 处理 schema 变更，这种方式：
- 无法追踪变更历史
- 无法回滚
- 多环境难以同步
- 新增开发者无法重现数据库状态

## 决策
引入轻量级 SQL 迁移系统：按时间戳命名的 SQL 文件 + 迁移记录表。

## 方案

```
migrations/
├── 001_initial_schema.sql
├── 002_add_account_extras.sql
└── _migration_runner.js    ← 执行引擎
```

迁移引擎：
- 在数据库中维护 `_migrations` 表记录已执行的迁移
- 启动时自动检测并执行未应用的迁移
- 迁移文件名格式: `{序号}_{描述}.sql`
- 每个迁移包含 `-- UP` 和 `-- DOWN` 注释块

## 理由
- 不引入额外 npm 依赖（knex 等对 SQLite 桌面场景过度）
- 文件名序号天然排序，简单可靠
- 迁移是纯 SQL，任何开发者都能理解和调试
- 几百行代码即可实现

## 代价
- 需改造 `db/connection.js` 的初始化流程
- 现有数据库需首次迁移标记

## 关联
- 替代 db/connection.js 中的 try/catch ALTER TABLE 逻辑
- schema.sql 文件转为迁移 001