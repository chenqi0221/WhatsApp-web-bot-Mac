const { getDb } = require('../connection');

class BlockedContactRepository {
    create(data) {
        const db = getDb();
        const stmt = db.prepare(`
            INSERT INTO blocked_contacts (phone, wa_id, name, reason, source, account_id)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(phone, wa_id, account_id) DO UPDATE SET
                name = excluded.name,
                reason = excluded.reason,
                updated_at = datetime('now')
        `);
        return stmt.run(
            data.phone || null,
            data.wa_id || null,
            data.name || null,
            data.reason || 'user_blocked',
            data.source || 'manual',
            data.account_id || null,
        );
    }

    deleteById(id) {
        const db = getDb();
        const stmt = db.prepare('DELETE FROM blocked_contacts WHERE id = ?');
        return stmt.run(id);
    }

    deleteByPhone(phone, accountId) {
        const db = getDb();
        const stmt = db.prepare('DELETE FROM blocked_contacts WHERE phone = ? AND (account_id = ? OR account_id IS NULL)');
        return stmt.run(phone, accountId);
    }

    findByPhoneOrWaId(phone, waId, accountId) {
        const db = getDb();
        const params = [];
        const conditions = [];

        if (phone) {
            conditions.push('phone = ?');
            params.push(phone);
        }
        if (waId) {
            conditions.push('wa_id = ?');
            params.push(waId);
        }
        if (conditions.length === 0) return null;

        let query = 'SELECT * FROM blocked_contacts WHERE ';
        if (conditions.length > 1) {
            query += '(' + conditions.join(' OR ') + ')';
        } else {
            query += conditions[0];
        }

        query += ' AND (account_id = ? OR account_id IS NULL)';
        params.push(accountId || '');

        query += ' LIMIT 1';

        const stmt = db.prepare(query);
        return stmt.get(...params) || null;
    }

    findAll(accountId, options = {}) {
        const db = getDb();
        const { limit = 100, offset = 0 } = options;
        const stmt = db.prepare(`
            SELECT * FROM blocked_contacts
            WHERE account_id = ? OR account_id IS NULL
            ORDER BY created_at DESC
            LIMIT ? OFFSET ?
        `);
        return stmt.all(accountId || '', limit, offset);
    }

    count(accountId) {
        const db = getDb();
        const stmt = db.prepare(`
            SELECT COUNT(*) as count FROM blocked_contacts
            WHERE account_id = ? OR account_id IS NULL
        `);
        return stmt.get(accountId || '').count;
    }

    exists(phone, waId, accountId) {
        return !!this.findByPhoneOrWaId(phone, waId, accountId);
    }
}

module.exports = new BlockedContactRepository();
