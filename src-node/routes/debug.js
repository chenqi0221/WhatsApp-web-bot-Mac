const express = require('express');
const router = express.Router();
const { getDb } = require('../db/connection');
const logger = require('../utils/logger');

router.get('/stats', (req, res) => {
    try {
        const db = getDb();
        const accountsRow = db.prepare('SELECT COUNT(*) as total FROM accounts').get();
        const onlineRow = db.prepare("SELECT COUNT(*) as online FROM accounts WHERE status = 'online'").get();

        res.json({
            success: true,
            data: {
                memory: process.memoryUsage(),
                uptime: process.uptime(),
                nodeVersion: process.version,
                pid: process.pid,
                accounts: {
                    total: accountsRow.total,
                    online: onlineRow.online,
                },
            }
        });
    } catch (err) {
        logger.error('Debug stats error:', err.message);
        res.status(500).json({ success: false, error: { code: 'DEBUG_STATS_ERROR', message: err.message } });
    }
});

module.exports = router;
