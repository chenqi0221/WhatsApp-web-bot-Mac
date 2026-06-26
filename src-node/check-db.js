const Database = require('better-sqlite3');
const db = new Database('data/bot.db');
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
console.log('Tables:', tables.map(t => t.name).join(', '));
console.log('recipient_history:', tables.some(t => t.name === 'recipient_history'));
console.log('broadcast_details:', tables.some(t => t.name === 'broadcast_details'));
const cols = db.prepare('PRAGMA table_info(broadcast_records)').all();
console.log('broadcast_records cols:', cols.map(c => c.name).join(', '));
db.close();
