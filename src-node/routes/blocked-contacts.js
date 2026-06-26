const blockedContactService = require('../services/blocked-contact-service');
const logger = require('../utils/logger');

function createBlockedContactRoutes(app) {
    // 获取封锁联系人列表
    app.get('/api/blocked-contacts', (req, res) => {
        try {
            const accountId = (req.clientRef?.currentClientId || 'default').replace(/_default$/, '');
            const { limit = 100, offset = 0 } = req.query;
            const list = blockedContactService.getBlockedList(accountId, { limit: parseInt(limit), offset: parseInt(offset) });
            const count = blockedContactService.getBlockedList(accountId, { limit: 999999 }).length;
            res.json({ success: true, list, total: count });
        } catch (e) {
            logger.error('Get blocked contacts error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });

    // 添加封锁联系人
    app.post('/api/blocked-contacts', (req, res) => {
        try {
            const accountId = (req.clientRef?.currentClientId || 'default').replace(/_default$/, '');
            const { phone, wa_id, name, reason = 'user_blocked', source = 'manual' } = req.body;

            if (!phone && !wa_id) {
                return res.json({ success: false, error: 'phone 或 wa_id 至少提供一个' });
            }

            blockedContactService.addBlocked({
                phone,
                wa_id,
                name,
                reason,
                source,
                account_id: accountId,
            });

            res.json({ success: true, message: '已添加到封锁列表' });
        } catch (e) {
            logger.error('Add blocked contact error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });

    // 批量添加封锁联系人
    app.post('/api/blocked-contacts/batch', (req, res) => {
        try {
            const accountId = (req.clientRef?.currentClientId || 'default').replace(/_default$/, '');
            const { contacts, reason = 'user_blocked', source = 'manual' } = req.body;

            if (!Array.isArray(contacts) || contacts.length === 0) {
                return res.json({ success: false, error: 'contacts 必须是数组且不为空' });
            }

            let added = 0;
            for (const c of contacts) {
                if (!c.phone && !c.wa_id) continue;
                blockedContactService.addBlocked({
                    phone: c.phone,
                    wa_id: c.wa_id,
                    name: c.name,
                    reason,
                    source,
                    account_id: accountId,
                });
                added++;
            }

            res.json({ success: true, message: `已添加 ${added} 位封锁联系人`, added });
        } catch (e) {
            logger.error('Batch add blocked contacts error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });

    // 删除封锁联系人
    app.delete('/api/blocked-contacts/:id', (req, res) => {
        try {
            const { id } = req.params;
            blockedContactService.removeBlocked(parseInt(id));
            res.json({ success: true, message: '已从封锁列表移除' });
        } catch (e) {
            logger.error('Remove blocked contact error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });

    // 检查联系人是否被封锁
    app.post('/api/blocked-contacts/check', (req, res) => {
        try {
            const accountId = (req.clientRef?.currentClientId || 'default').replace(/_default$/, '');
            const { phone, wa_id } = req.body;
            const isBlocked = blockedContactService.isBlocked(phone, wa_id, accountId);
            res.json({ success: true, isBlocked });
        } catch (e) {
            logger.error('Check blocked contact error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });
}

module.exports = { createBlockedContactRoutes };
