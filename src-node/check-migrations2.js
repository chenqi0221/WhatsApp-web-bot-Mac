const Database = require('better-sqlite3');
const db = new Database('data/bot.db');
const cols = db.prepare('PRAGMA table_info(_migrations)').all();
console.log('_migrations columns:', cols.map(c => c.name).join(', '));
const migrations = db.prepare('SELECT * FROM _migrations ORDER BY id').all();
console.log('Applied migrations:', migrations.length);
migrations.forEach(m => {
  console.log('  row:', JSON.stringify(m));
});
db.close();
