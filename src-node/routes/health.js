const express = require('express');
const router = express.Router();
const { getDb } = require('../db/connection');
const logger = require('../utils/logger');

router.get('/health', (req, res) => {
    res.json({
        success: true,
        data: {
            status: 'ok',
            uptime: process.uptime(),
            timestamp: new Date().toISOString(),
            memory: process.memoryUsage(),
            nodeVersion: process.version
        }
    });
});

router.get('/health/db', (req, res) => {
    try {
        const db = getDb();
        const row = db.prepare('SELECT 1 AS ok').get();
        res.json({
            success: true,
            data: {
                status: row.ok === 1 ? 'connected' : 'error',
                dbPath: db.name
            }
        });
    } catch (err) {
        logger.error('Database health check failed:', err.message);
        res.status(503).json({
            success: false,
            error: { code: 'DB_UNAVAILABLE', message: '数据库连接失败' }
        });
    }
});

module.exports = router;