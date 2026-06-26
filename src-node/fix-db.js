const Database = require('better-sqlite3');
const db = new Database('data/bot.db');

// Create recipient_history table
db.exec(`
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
`);
console.log('recipient_history table created');

// Create broadcast_details table
db.exec(`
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
`);
console.log('broadcast_details table created');

// Verify
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
console.log('Tables after fix:', tables.map(t => t.name).join(', '));
console.log('recipient_history exists:', tables.some(t => t.name === 'recipient_history'));
console.log('broadcast_details exists:', tables.some(t => t.name === 'broadcast_details'));

db.close();
console.log('Done');
