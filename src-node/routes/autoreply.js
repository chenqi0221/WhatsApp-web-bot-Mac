const { resolveClient } = require('../services/client-manager');
const logger = require('../utils/logger');

function createAutoReplyRoutes(app) {
    const autoReplies = new Map();
    let autoReplyEnabled = false;
    let replyHandler = null;

    app.get('/api/auto-reply', (req, res) => {
        const rules = Array.from(autoReplies.entries()).map(([id, rule]) => ({
            id,
            ...rule
        }));
        res.json({ rules, enabled: autoReplyEnabled });
    });

    app.post('/api/auto-reply', (req, res) => {
        const { keyword, reply, matchType = 'keyword' } = req.body;

        if (!keyword || !reply) {
            return res.json({ success: false, error: '关键词和回复内容不能为空' });
        }

        const id = Date.now().toString();
        autoReplies.set(id, { keyword, reply, matchType });

        res.json({ success: true, id });
    });

    app.put('/api/auto-reply/:id', (req, res) => {
        const { id } = req.params;
        const { keyword, reply, matchType } = req.body;

        if (!autoReplies.has(id)) {
            return res.json({ success: false, error: '规则不存在' });
        }

        autoReplies.set(id, {
            ...autoReplies.get(id),
            ...(keyword && { keyword }),
            ...(reply && { reply }),
            ...(matchType && { matchType })
        });

        res.json({ success: true });
    });

    app.delete('/api/auto-reply/:id', (req, res) => {
        const { id } = req.params;
        autoReplies.delete(id);
        res.json({ success: true });
    });

    app.post('/api/auto-reply/toggle', (req, res) => {
        const { enabled } = req.body;
        autoReplyEnabled = enabled;

        if (enabled) {
            setupAutoReply(req);
        } else {
            removeAutoReply(req);
        }

        res.json({ success: true, enabled: autoReplyEnabled });
    });

    function setupAutoReply(req) {
        const client = req.clientRef.client;
        if (replyHandler || !client) return;

        replyHandler = async (msg) => {
            if (!autoReplyEnabled || msg.fromMe) return;

            const text = msg.body?.toLowerCase() || '';

            for (const [id, rule] of autoReplies) {
                let matched = false;
                const keyword = rule.keyword.toLowerCase();

                switch (rule.matchType) {
                    case 'exact':
                        matched = text === keyword;
                        break;
                    case 'regex':
                        try {
                            const regex = new RegExp(keyword, 'i');
                            matched = regex.test(msg.body || '');
                        } catch (e) {
                            logger.error('Invalid regex:', { error: e.message });
                        }
                        break;
                    case 'keyword':
                    default:
                        matched = text.includes(keyword);
                        break;
                }

                if (matched) {
                    try {
                        await msg.reply(rule.reply);
                    } catch (e) {
                        logger.error('Auto reply error:', { error: e.message, stack: e.stack });
                    }
                    break;
                }
            }
        };

        client.on('message_create', replyHandler);
    }

    function removeAutoReply(req) {
        const client = req.clientRef.client;
        if (replyHandler && client) {
            client.off('message_create', replyHandler);
            replyHandler = null;
        }
    }
}

module.exports = { createAutoReplyRoutes };