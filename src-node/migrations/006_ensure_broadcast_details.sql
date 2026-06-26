-- UP: Ensure broadcast_details table exists (for existing databases that missed migration 003)
CREATE TABLE IF NOT EXISTS broadcast_details (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    broadcast_id INTEGER NOT NULL,
    account_id TEXT NOT NULL,
    recipient_phone TEXT,
    recipient_wa_id TEXT,
    recipient_name TEXT,
    status TEXT,
    skip_reason TEXT,
    message_preview TEXT,
    sent_at TEXT,
    error_message TEXT,
    created_at TEXT DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_broadcast_detail_broadcast ON broadcast_details(broadcast_id);
CREATE INDEX IF NOT EXISTS idx_broadcast_detail_recipient ON broadcast_details(recipient_phone);
CREATE INDEX IF NOT EXISTS idx_broadcast_detail_status ON broadcast_details(status);

-- DOWN
DROP TABLE IF EXISTS broadcast_details;
