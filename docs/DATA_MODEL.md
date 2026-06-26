# 数据模型

## ER 实体关系图

```mermaid
erDiagram
    accounts ||--o{ login_history : "有"
    accounts ||--o{ contacts_cache : "同步"
    accounts ||--o{ broadcast_records : "发起"

    accounts {
        TEXT id PK "账号ID"
        TEXT name "账号名称"
        TEXT phone "手机号"
        TEXT level "NEW_ACCOUNT | STABLE | MATURE"
        TEXT status "online | offline | loading"
        INTEGER daily_sent "今日已发"
        TEXT daily_date "配额日期"
        INTEGER daily_limit "日限额"
        INTEGER total_sent "累计发送"
        INTEGER total_failed "累计失败"
        TEXT last_active "最后活跃时间"
        TEXT created_at "创建时间"
        TEXT updated_at "更新时间"
    }

    login_history {
        INTEGER id PK "自增ID"
        TEXT account_id FK "关联账号"
        TEXT action "login | logout | reconnect"
        TEXT detail "详情JSON"
        TEXT created_at "记录时间"
    }

    contacts_cache {
        TEXT id PK "联系人/群组ID"
        TEXT account_id PK_FK "关联账号"
        TEXT name "名称"
        TEXT number "手机号"
        INTEGER is_group "0=个人 1=群组"
        TEXT data "扩展数据JSON"
        TEXT updated_at "更新时间"
    }

    broadcast_records {
        INTEGER id PK "自增ID"
        TEXT account_id FK "关联账号"
        INTEGER target_count "目标数量"
        INTEGER sent_count "成功数量"
        INTEGER failed_count "失败数量"
        TEXT status "pending | running | completed | failed"
        TEXT message_preview "消息预览"
        TEXT started_at "开始时间"
        TEXT completed_at "完成时间"
        TEXT created_at "创建时间"
    }
```

## 账号安全级别

| 级别 | 标识 | 日限额 | 最小发送间隔 | 批量暂停 |
|------|------|--------|-------------|---------|
| 新账号 | `NEW_ACCOUNT` | 30条/天 | 8秒 | 60秒/20条 |
| 稳定账号 | `STABLE` | 80条/天 | 5秒 | 45秒/25条 |
| 老账号 | `MATURE` | 150条/天 | 3秒 | 30秒/30条 |

## 数据库迁移

迁移文件位于 `src-node/migrations/`，命名格式 `NNN_description.sql`：

```sql
-- UP
CREATE TABLE ...;
-- DOWN
DROP TABLE ...;
```

迁移在 `getDb()` 首次调用时自动执行，通过 `_migrations` 表跟踪已执行的迁移，保证幂等安全。

## 关键约束

- `accounts.id` 为 WhatsApp 客户端 ID，全局唯一
- `contacts_cache` 使用 `(id, account_id)` 联合主键
- 所有外键启用 `ON DELETE CASCADE`
- 数据库启用 WAL 模式和 `foreign_keys = ON`