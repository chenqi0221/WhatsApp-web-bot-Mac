const { getDb } = require('../connection');

class BroadcastDetailRepository {
    create(detail) {
        const db = getDb();
        const {
            broadcast_id,
            account_id,
            recipient_phone,
            recipient_wa_id,
            recipient_name,
            status,
            skip_reason,
            message_preview,
            sent_at,
            error_message,
        } = detail;

        const stmt = db.prepare(`
            INSERT INTO broadcast_details 
            (broadcast_id, account_id, recipient_phone, recipient_wa_id, recipient_name, status, skip_reason, message_preview, sent_at, error_message)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);

        const result = stmt.run(
            broadcast_id,
            account_id,
            recipient_phone,
            recipient_wa_id || null,
            recipient_name || null,
            status,
            skip_reason || null,
            message_preview || null,
            sent_at || null,
            error_message || null,
        );

        return { id: result.lastInsertRowid, ...detail };
    }

    findByBroadcastId(broadcastId) {
        const db = getDb();
        const stmt = db.prepare('SELECT * FROM broadcast_details WHERE broadcast_id = ? ORDER BY created_at');
        return stmt.all(broadcastId);
    }

    findByRecipient(phone, waId) {
        const db = getDb();
        let query = 'SELECT * FROM broadcast_details WHERE recipient_phone = ?';
        let params = [phone];

        if (waId) {
            query += ' OR recipient_wa_id = ?';
            params.push(waId);
        }

        query += ' ORDER BY created_at DESC';

        const stmt = db.prepare(query);
        return stmt.all(...params);
    }

    getStatistics(broadcastId) {
        const db = getDb();
        const stmt = db.prepare(`
            SELECT 
                COUNT(*) as total,
                SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as success_count,
                SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed_count,
                SUM(CASE WHEN status = 'skipped' THEN 1 ELSE 0 END) as skipped_count
            FROM broadcast_details 
            WHERE broadcast_id = ?
        `);
        return stmt.get(broadcastId);
    }

    getRecentByRecipient(phone, waId, limit = 10) {
        const db = getDb();
        let query = 'SELECT * FROM broadcast_details WHERE recipient_phone = ?';
        let params = [phone];

        if (waId) {
            query += ' OR recipient_wa_id = ?';
            params.push(waId);
        }

        query += ' ORDER BY created_at DESC LIMIT ?';
        params.push(limit);

        const stmt = db.prepare(query);
        return stmt.all(...params);
    }
}

module.exports = new BroadcastDetailRepository();
