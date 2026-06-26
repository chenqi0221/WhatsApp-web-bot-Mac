-- WhatsApp Bot Database Schema
CREATE TABLE IF NOT EXISTS accounts (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT,
    level TEXT DEFAULT 'NEW_ACCOUNT',
    status TEXT DEFAULT 'offline',
    daily_sent INTEGER DEFAULT 0,
    daily_date TEXT,
    daily_limit INTEGER DEFAULT 30,
    total_sent INTEGER DEFAULT 0,
    total_failed INTEGER DEFAULT 0,
    last_active TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS login_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id TEXT NOT NULL,
    action TEXT NOT NULL,
    detail TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS contacts_cache (
    id TEXT NOT NULL,
    account_id TEXT NOT NULL,
    name TEXT,
    number TEXT,
    is_group INTEGER DEFAULT 0,
    data TEXT,
    updated_at TEXT DEFAULT (datetime('now')),
    PRIMARY KEY (id, account_id),
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS broadcast_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    account_id TEXT NOT NULL,
    target_count INTEGER DEFAULT 0,
    sent_count INTEGER DEFAULT 0,
    failed_count INTEGER DEFAULT 0,
    status TEXT DEFAULT 'pending',
    message_preview TEXT,
    started_at TEXT,
    completed_at TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);

-- 群发发送明细表
CREATE TABLE IF NOT EXISTS broadcast_details (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    broadcast_id INTEGER NOT NULL,
    account_id TEXT NOT NULL,
    recipient_phone TEXT NOT NULL,
    recipient_wa_id TEXT,
    recipient_name TEXT,
    status TEXT NOT NULL,
    skip_reason TEXT,
    message_preview TEXT,
    sent_at TEXT,
    error_message TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (broadcast_id) REFERENCES broadcast_records(id) ON DELETE CASCADE,
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);

-- 接收人全局去重表
CREATE TABLE IF NOT EXISTS recipient_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phone TEXT,
    wa_id TEXT,
    last_sent_at TEXT,
    last_broadcast_id INTEGER,
    last_account_id TEXT,
    send_count INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(phone, wa_id)
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_contacts_account ON contacts_cache(account_id);
CREATE INDEX IF NOT EXISTS idx_broadcast_account ON broadcast_records(account_id);
CREATE INDEX IF NOT EXISTS idx_login_history_account ON login_history(account_id);
CREATE INDEX IF NOT EXISTS idx_details_broadcast ON broadcast_details(broadcast_id);
CREATE INDEX IF NOT EXISTS idx_details_recipient ON broadcast_details(recipient_phone, recipient_wa_id);
CREATE INDEX IF NOT EXISTS idx_details_status ON broadcast_details(status);
CREATE INDEX IF NOT EXISTS idx_recipient_phone ON recipient_history(phone);
CREATE INDEX IF NOT EXISTS idx_recipient_wa_id ON recipient_history(wa_id);
CREATE INDEX IF NOT EXISTS idx_recipient_last_sent ON recipient_history(last_sent_at);

-- 系统设置表
CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT,
    updated_at TEXT DEFAULT (datetime('now'))
);