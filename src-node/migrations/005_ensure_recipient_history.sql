-- UP: Ensure recipient_history table exists (for existing databases that missed migration 002)
CREATE TABLE IF NOT EXISTS recipient_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phone TEXT,
    wa_id TEXT,
    last_sent_at TEXT,
    last_broadcast_id INTEGER,
    last_account_id TEXT,
    send_count INTEGER DEFAULT 1,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_recipient_phone ON recipient_history(phone);
CREATE INDEX IF NOT EXISTS idx_recipient_wa_id ON recipient_history(wa_id);
CREATE INDEX IF NOT EXISTS idx_recipient_last_sent ON recipient_history(last_sent_at);

-- DOWN
DROP TABLE IF EXISTS recipient_history;
