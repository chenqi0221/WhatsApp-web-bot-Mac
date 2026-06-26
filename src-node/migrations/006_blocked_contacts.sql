-- 封锁联系人表
CREATE TABLE IF NOT EXISTS blocked_contacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phone TEXT,
    wa_id TEXT,
    name TEXT,
    reason TEXT DEFAULT 'user_blocked',
    source TEXT DEFAULT 'manual',
    account_id TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(phone, wa_id, account_id)
);

CREATE INDEX IF NOT EXISTS idx_blocked_phone ON blocked_contacts(phone);
CREATE INDEX IF NOT EXISTS idx_blocked_wa_id ON blocked_contacts(wa_id);
CREATE INDEX IF NOT EXISTS idx_blocked_account ON blocked_contacts(account_id);
