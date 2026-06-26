const { getDb } = require('../db/connection');
const logger = require('../utils/logger');

function createSentContactsRoutes(app) {
    // Get all sent contacts (from recipient_history table)
    app.get('/api/sent-contacts', (req, res) => {
        try {
            const db = getDb();
            const stmt = db.prepare(`
                SELECT id, phone, wa_id, send_count, last_sent_at, last_broadcast_id, last_account_id
                FROM recipient_history
                ORDER BY last_sent_at DESC
            `);
            const contacts = stmt.all();
            res.json({ success: true, contacts });
        } catch (e) {
            logger.error('Get sent contacts error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });

    // Delete a sent contact record
    app.delete('/api/sent-contacts/:id', (req, res) => {
        try {
            const db = getDb();
            const stmt = db.prepare('DELETE FROM recipient_history WHERE id = ?');
            stmt.run(req.params.id);
            res.json({ success: true });
        } catch (e) {
            logger.error('Delete sent contact error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });
}

module.exports = { createSentContactsRoutes };
