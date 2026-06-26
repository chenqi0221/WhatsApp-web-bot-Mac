const { getDb } = require('../db/connection');
const logger = require('../utils/logger');

function createSettingsRoutes(app) {
    app.get('/api/settings/:key', (req, res) => {
        try {
            const { key } = req.params;
            const db = getDb();
            const row = db.prepare('SELECT key, value, updated_at FROM settings WHERE key = ?').get(key);

            if (!row) {
                return res.status(404).json({
                    success: false,
                    error: { code: 'NOT_FOUND', message: '设置项不存在' },
                });
            }

            res.json({
                success: true,
                data: row,
            });
        } catch (err) {
            logger.error('Get setting failed:', err.message);
            res.status(500).json({
                success: false,
                error: { code: 'INTERNAL_ERROR', message: '获取设置失败' },
            });
        }
    });

    app.put('/api/settings/:key', (req, res) => {
        try {
            const { key } = req.params;
            const { value } = req.body;

            if (value === undefined || value === null) {
                return res.status(400).json({
                    success: false,
                    error: { code: 'INVALID_VALUE', message: '值不能为空' },
                });
            }

            const db = getDb();
            db.prepare(`
                INSERT INTO settings (key, value, updated_at)
                VALUES (?, ?, datetime('now'))
                ON CONFLICT(key) DO UPDATE SET
                    value = excluded.value,
                    updated_at = datetime('now')
            `).run(key, String(value));

            res.json({
                success: true,
                data: { key, value: String(value) },
            });
        } catch (err) {
            logger.error('Set setting failed:', err.message);
            res.status(500).json({
                success: false,
                error: { code: 'INTERNAL_ERROR', message: '保存设置失败' },
            });
        }
    });

    app.get('/api/settings', (_req, res) => {
        try {
            const db = getDb();
            const rows = db.prepare('SELECT key, value, updated_at FROM settings').all();

            res.json({
                success: true,
                data: rows,
            });
        } catch (err) {
            logger.error('List settings failed:', err.message);
            res.status(500).json({
                success: false,
                error: { code: 'INTERNAL_ERROR', message: '获取设置列表失败' },
            });
        }
    });
}

module.exports = { createSettingsRoutes };
