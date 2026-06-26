const path = require('path');
const fs = require('fs');
const config = require('../config/default');
const logger = require('../utils/logger');

let db = null;

function getDb() {
    if (db) return db;

    const dbPath = path.resolve(config.database.path);
    const dir = path.dirname(dbPath);

    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }

    const Database = require('better-sqlite3');
    db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');

    logger.info(`Database connected: ${dbPath}`);

    const { runMigrations } = require('./migration-runner');
    const migrationsDir = path.join(__dirname, '..', 'migrations');
    if (fs.existsSync(migrationsDir)) {
        runMigrations(migrationsDir);
    }

    return db;
}

function closeDb() {
    if (db) {
        db.close();
        db = null;
        logger.info('Database connection closed');
    }
}

module.exports = { getDb, closeDb };
