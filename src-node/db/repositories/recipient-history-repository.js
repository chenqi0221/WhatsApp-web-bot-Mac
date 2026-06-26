const { getDb } = require('../connection');

class RecipientHistoryRepository {
    findByPhoneOrWaId(phone, waId) {
        const db = getDb();
        let query = 'SELECT * FROM recipient_history WHERE phone = ?';
        let params = [phone];

        if (waId) {
            query += ' OR wa_id = ?';
            params.push(waId);
        }

        query += ' LIMIT 1';

        const stmt = db.prepare(query);
        return stmt.get(...params);
    }

    upsert(data) {
        const db = getDb();
        const {
            phone,
            wa_id,
            last_sent_at,
            last_broadcast_id,
            last_account_id,
        } = data;

        const existing = this.findByPhoneOrWaId(phone, wa_id);

        if (existing) {
            const stmt = db.prepare(`
                UPDATE recipient_history 
                SET last_sent_at = ?, last_broadcast_id = ?, last_account_id = ?, send_count = send_count + 1, updated_at = datetime('now')
                WHERE id = ?
            `);
            stmt.run(last_sent_at, last_broadcast_id, last_account_id, existing.id);
            return { ...existing, ...data, send_count: existing.send_count + 1 };
        } else {
            const stmt = db.prepare(`
                INSERT INTO recipient_history (phone, wa_id, last_sent_at, last_broadcast_id, last_account_id, send_count)
                VALUES (?, ?, ?, ?, ?, 1)
            `);
            const result = stmt.run(phone, wa_id || null, last_sent_at, last_broadcast_id, last_account_id);
            return { id: result.lastInsertRowid, ...data, send_count: 1 };
        }
    }

    batchCheck(items) {
        const results = {
            sent: [],
            notSent: [],
        };

        for (const item of items) {
            const phone = item.number || item.phone;
            const waId = item.id || item.wa_id;

            const history = this.findByPhoneOrWaId(phone, waId);

            if (history) {
                results.sent.push({ ...item, history });
            } else {
                results.notSent.push(item);
            }
        }

        return results;
    }

    getStats() {
        const db = getDb();
        const stmt = db.prepare(`
            SELECT 
                COUNT(*) as total_recipients,
                SUM(send_count) as total_sends,
                AVG(send_count) as avg_sends_per_recipient
            FROM recipient_history
        `);
        return stmt.get();
    }

    getRecent(limit = 100) {
        const db = getDb();
        const stmt = db.prepare('SELECT * FROM recipient_history ORDER BY last_sent_at DESC LIMIT ?');
        return stmt.all(limit);
    }
}

module.exports = new RecipientHistoryRepository();
