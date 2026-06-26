const logger = require('../utils/logger');

function createExtrasRoutes(app) {
    app.get('/api/search', async (req, res) => {
        const { query, chatId } = req.query;

        if (!query) {
            return res.json({ messages: [] });
        }

        if (!req.clientRef.client || req.clientState.status !== 'ready') {
            return res.json({ messages: [] });
        }

        try {
            let results = [];

            if (chatId) {
                const chat = await req.clientRef.client.getChatById(chatId);
                const messages = await chat.fetchMessages({ limit: 100 });
                results = messages.filter(msg =>
                    msg.body && msg.body.toLowerCase().includes(query.toLowerCase())
                );
            } else {
                const chats = await req.clientRef.client.getChats();
                for (const chat of chats.slice(0, 20)) {
                    try {
                        const messages = await chat.fetchMessages({ limit: 50 });
                        const matched = messages.filter(msg =>
                            msg.body && msg.body.toLowerCase().includes(query.toLowerCase())
                        );
                        results.push(...matched);
                    } catch (e) {
                        logger.info('Search error in chat:', { error: e.message });
                    }
                }
            }

            const messageList = results.slice(0, 50).map(msg => ({
                id: msg.id._serialized,
                body: msg.body,
                from: msg.from,
                to: msg.to,
                timestamp: msg.timestamp,
                fromMe: msg.fromMe,
                chatName: msg._data?.notifyName || msg.from
            }));

            res.json({ messages: messageList });
        } catch (e) {
            res.json({ messages: [], error: e.message });
        }
    });

    app.get('/api/channel/list', async (req, res) => {
        if (!req.clientRef.client || req.clientState.status !== 'ready') {
            return res.json({ channels: [] });
        }

        try {
            res.json({ channels: [] });
        } catch (e) {
            res.json({ channels: [], error: e.message });
        }
    });

    app.post('/api/channel/create', async (req, res) => {
        const { name, description } = req.body;

        if (!name) {
            return res.json({ success: false, error: '频道名称不能为空' });
        }

        res.json({ success: false, error: '频道功能暂不支持' });
    });

    app.get('/api/labels', async (req, res) => {
        if (!req.clientRef.client || req.clientState.status !== 'ready') {
            return res.json({ labels: [] });
        }

        try {
            const labels = await req.clientRef.client.getLabels();
            const labelList = labels.map(label => ({
                id: label.id,
                name: label.name,
                color: label.color,
                count: label.count
            }));
            res.json({ labels: labelList });
        } catch (e) {
            res.json({ labels: [], error: e.message });
        }
    });

    app.post('/api/chat/:id/label', async (req, res) => {
        const { id } = req.params;
        const { labelId } = req.body;

        if (!labelId) {
            return res.json({ success: false, error: '标签ID不能为空' });
        }

        if (!req.clientRef.client || req.clientState.status !== 'ready') {
            return res.json({ success: false, error: 'Client not ready' });
        }

        try {
            const chat = await req.clientRef.client.getChatById(id);
            await chat.addLabels([labelId]);
            res.json({ success: true });
        } catch (e) {
            res.json({ success: false, error: e.message });
        }
    });

    app.delete('/api/chat/:id/label', async (req, res) => {
        const { id } = req.params;
        const { labelId } = req.body;

        if (!labelId) {
            return res.json({ success: false, error: '标签ID不能为空' });
        }

        if (!req.clientRef.client || req.clientState.status !== 'ready') {
            return res.json({ success: false, error: 'Client not ready' });
        }

        try {
            const chat = await req.clientRef.client.getChatById(id);
            await chat.removeLabels([labelId]);
            res.json({ success: true });
        } catch (e) {
            res.json({ success: false, error: e.message });
        }
    });

    app.post('/api/profile/update-name', async (req, res) => {
        const { name } = req.body;

        if (!name) {
            return res.json({ success: false, error: '名称不能为空' });
        }

        if (!req.clientRef.client || req.clientState.status !== 'ready') {
            return res.json({ success: false, error: 'Client not ready' });
        }

        try {
            await req.clientRef.client.setDisplayName(name);
            res.json({ success: true });
        } catch (e) {
            res.json({ success: false, error: e.message });
        }
    });

    app.post('/api/profile/update-status', async (req, res) => {
        const { status } = req.body;

        if (!status) {
            return res.json({ success: false, error: '状态不能为空' });
        }

        if (!req.clientRef.client || req.clientState.status !== 'ready') {
            return res.json({ success: false, error: 'Client not ready' });
        }

        try {
            await req.clientRef.client.setStatus(status);
            res.json({ success: true });
        } catch (e) {
            res.json({ success: false, error: e.message });
        }
    });

    app.get('/api/contact/:id', async (req, res) => {
        const { id } = req.params;

        if (!req.clientRef.client || req.clientState.status !== 'ready') {
            return res.json({ success: false, error: 'Client not ready' });
        }

        try {
            const contact = await req.clientRef.client.getContactById(id);
            res.json({
                success: true,
                contact: {
                    id: contact.id._serialized,
                    name: contact.name,
                    pushname: contact.pushname,
                    number: contact.number,
                    isBusiness: contact.isBusiness,
                    isEnterprise: contact.isEnterprise,
                    isMe: contact.isMe
                }
            });
        } catch (e) {
            res.json({ success: false, error: e.message });
        }
    });

    app.get('/api/contact/:id/profile-pic', async (req, res) => {
        const { id } = req.params;

        if (!req.clientRef.client || req.clientState.status !== 'ready') {
            return res.json({ success: false, error: 'Client not ready' });
        }

        try {
            const url = await req.clientRef.client.getProfilePicUrl(id);
            res.json({ success: true, url });
        } catch (e) {
            res.json({ success: false, error: e.message });
        }
    });

    app.get('/api/stats', async (req, res) => {
        const { getDb } = require('../db/connection');
        const db = getDb();
        let stats = {};

        // Get broadcast stats from database
        try {
            const broadcastCount = db.prepare('SELECT COUNT(*) as c FROM broadcast_records').get();
            const sentCount = db.prepare('SELECT COUNT(*) as c FROM recipient_history').get();
            const totalSentMessages = db.prepare('SELECT SUM(send_count) as c FROM recipient_history').get();
            
            stats = {
                ...stats,
                totalBroadcasts: broadcastCount?.c || 0,
                totalSentContacts: sentCount?.c || 0,
                totalSentMessages: totalSentMessages?.c || 0,
            };
        } catch (dbErr) {
            logger.error('Stats DB error:', dbErr.message);
        }

        // Get WhatsApp client stats if connected
        if (req.clientRef.client && req.clientState.status === 'ready') {
            try {
                const chats = await req.clientRef.client.getChats();
                const contacts = await req.clientRef.client.getContacts();
                const totalMessages = chats.reduce((sum, chat) => sum + (chat.unreadCount || 0), 0);
                const groups = chats.filter(c => c.isGroup).length;
                const privateChats = chats.filter(c => !c.isGroup).length;

                stats = {
                    ...stats,
                    totalChats: chats.length,
                    totalContacts: contacts.length,
                    totalGroups: groups,
                    totalPrivateChats: privateChats,
                    totalUnreadMessages: totalMessages
                };
            } catch (e) {
                logger.error('Stats client error:', e.message);
            }
        }

        res.json({ stats });
    });
}

module.exports = { createExtrasRoutes };