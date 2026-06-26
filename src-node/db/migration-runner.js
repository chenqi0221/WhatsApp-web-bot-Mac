const path = require('path');
const fs = require('fs');
const logger = require('../utils/logger');

function ensureMigrationsTable(db) {
    db.exec(`
        CREATE TABLE IF NOT EXISTS _migrations (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            executed_at TEXT DEFAULT (datetime('now'))
        )
    `);
}

function getExecutedMigrations(db) {
    const rows = db.prepare('SELECT name FROM _migrations ORDER BY id').all();
    return new Set(rows.map(r => r.name));
}

function parseSqlFile(filePath) {
    const content = fs.readFileSync(filePath, 'utf-8');
    const upMatch = content.match(/-- UP\s*\n([\s\S]*?)(?:-- DOWN|$)/);
    const downMatch = content.match(/-- DOWN\s*\n([\s\S]*?)$/);

    return {
        up: upMatch ? upMatch[1].trim() : content.trim(),
        down: downMatch ? downMatch[1].trim() : ''
    };
}

function runMigrations(dbDir) {
    const db = require('./connection').getDb();

    ensureMigrationsTable(db);
    const executed = getExecutedMigrations(db);

    const files = fs.readdirSync(dbDir)
        .filter(f => f.match(/^\d{3}_.*\.sql$/))
        .sort();

    let applied = 0;
    for (const file of files) {
        if (executed.has(file)) continue;

        const filePath = path.join(dbDir, file);
        const { up } = parseSqlFile(filePath);

        if (!up) {
            logger.warn(`Migration ${file} has no UP section, skipping`);
            continue;
        }

        logger.info(`Applying migration: ${file}`);
        db.exec(up);
        db.prepare('INSERT INTO _migrations (name) VALUES (?)').run(file);
        applied++;
    }

    if (applied > 0) {
        logger.info(`Applied ${applied} migration(s)`);
    } else {
        logger.info('Database is up to date');
    }
}

module.exports = { runMigrations };