const Database = require('better-sqlite3');
const db = new Database('data/bot.db');
const migrations = db.prepare('SELECT * FROM _migrations ORDER BY id').all();
console.log('Applied migrations:', migrations.length);
migrations.forEach(m => {
  console.log(`  ${m.id}: ${m.filename} at ${m.applied_at}`);
});
db.close();
