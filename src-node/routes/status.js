const {
    getDailyStats,
    setAccountLevel,
    getCurrentLimit,
} = require('../services/rate-limiter');
const {
    createAccount,
    listAccounts,
    updateAccountLastUsed,
    renameAccount,
    deleteAccount,
    getAccount,
} = require('../services/account-store');
const { getClientState } = require('../services/client-manager');
const { resolveClient, getAllClients, logoutAll } = require('../services/client-manager');
const { clearAllSessions } = require('../services/session-manager');
const logger = require('../utils/logger');

function createStatusRoutes(app, io, logout, initClient) {
    app.get('/api/status', (req, res) => {
        res.json({ status: req.clientState.status, qr: req.clientState.qr, clientId: req.clientRef.currentClientId });
    });

    app.get('/api/profile', async (req, res) => {
        const currentClientId = req.clientRef.currentClientId;
        const account = currentClientId ? getAccount(currentClientId) : null;

        const profile = {
            status: req.clientState.status,
            connectedAt: req.clientState.connectedAt,
            name: null,
            number: null,
            avatarUrl: null,
            accountLevel: account ? account.level : null,
            dailyStats: currentClientId ? getDailyStats(currentClientId) : getDailyStats(),
        };

        if (req.clientRef.client && req.clientState.status === 'ready') {
            let infoRetries = 0;
            while (!req.clientRef.client.info && infoRetries < 5) {
                await new Promise(r => setTimeout(r, 300));
                infoRetries++;
            }

            if (req.clientRef.client.info) {
                const info = req.clientRef.client.info;
                profile.name = info.pushname || null;
                if (info.wid) {
                    profile.number = info.wid.user || null;
                }

                try {
                    profile.avatarUrl = await req.clientRef.client.getProfilePicUrl(
                        info.wid?._serialized || req.clientRef.client.info.me?._serialized
                    );
                } catch (e) {
                    logger.info('Failed to get profile pic:', { data: e.message });
                }
            }
        }

        res.json(profile);
    });

    app.get('/api/sessions', (req, res) => {
        const sessions = listAccounts();
        res.json({ sessions });
    });

    app.post('/api/connect', async (req, res) => {
        try {
            const { forceNew, clientId, accountName, instanceId } = req.body || {};

            let targetClientId = clientId;
            if (forceNew && !targetClientId) {
                const newAccount = createAccount(accountName || '新账号');
                targetClientId = newAccount.id;
            }

            if (targetClientId && !forceNew) {
                updateAccountLastUsed(targetClientId);
            }

            // 同步账号级别到 rate-limiter
            if (targetClientId) {
                const account = getAccount(targetClientId);
                if (account && account.level) {
                    setAccountLevel(targetClientId, account.level);
                }
            }

            const resolved = resolveClient(targetClientId);

            if (resolved && resolved.state && resolved.state.status === 'ready' && !forceNew) {
                if (io) {
                    io.emit('status', {
                        clientId: targetClientId,
                        status: 'ready',
                        qr: null,
                        pushname: resolved.state.pushname,
                        phone: resolved.state.phone,
                    });
                }
                return res.json({
                    success: true,
                    message: '已连接',
                    clientId: targetClientId,
                });
            }

            if (resolved && resolved.state) {
                resolved.state.status = 'disconnected';
                resolved.state.qr = null;
            }

            if (initClient && io) {
                initClient(io, targetClientId, forceNew === true, instanceId || null);
                res.json({
                    success: true,
                    message: 'Reinitializing client, please wait for QR code',
                    clientId: targetClientId,
                });
            } else {
                res.json({
                    success: false,
                    error: 'Init function not available',
                });
            }
        } catch (e) {
            logger.error('Connect error:', { error: e.message, stack: e.stack });
            res.json({ success: false, error: e.message });
        }
    });

    app.post('/api/logout', async (req, res) => {
        try {
            const clientId = req.body?.clientId || req.clientRef.currentClientId || null;
            await logout(clientId);
            res.json({ success: true, message: 'Logged out successfully' });
        } catch (e) {
            res.json({ success: false, error: e.message });
        }
    });

    app.post('/api/account/rename', (req, res) => {
        const { id, name } = req.body || {};
        if (!id || !name) {
            return res.json({ success: false, error: 'Missing id or name' });
        }
        const success = renameAccount(id, name);
        res.json({ success, sessions: listAccounts() });
    });

    app.post('/api/account/delete', async (req, res) => {
        const { id } = req.body || {};
        if (!id) {
            return res.json({ success: false, error: 'Missing id' });
        }
        if (
            req.clientRef.currentClientId === id &&
            req.clientState.status === 'ready'
        ) {
            if (logout) await logout(id);
        }
        const success = deleteAccount(id);
        res.json({ success, sessions: listAccounts() });
    });

    app.post('/api/account/save', (req, res) => {
        const { clientId, name } = req.body || {};
        if (!clientId || !name) {
            return res.json({
                success: false,
                error: 'Missing clientId or name',
            });
        }

        const existing = getAccount(clientId);
        if (existing) {
            renameAccount(clientId, name);
            return res.json({
                success: true,
                message: 'Account renamed',
                sessions: listAccounts(),
            });
        }

        const account = createAccount(name);
        res.json({ success: true, account, sessions: listAccounts() });
    });

    app.get('/api/daily-stats', (req, res) => {
        res.json(getDailyStats());
    });

    app.get('/api/clients', (req, res) => {
        const { getAllClients } = require('../services/client-manager');
        res.json({ clients: getAllClients() });
    });

    app.post('/api/reset-browser', async (req, res) => {
        try {
            logger.info('Resetting browser environment...');

            // 1. 断开所有客户端连接
            await logoutAll();
            logger.info('All clients logged out');

            // 2. 清理所有会话数据（删除 session-* 目录）
            clearAllSessions();
            logger.info('All session data cleared');

            res.json({
                success: true,
                message: '浏览器环境已重置。请重新扫码登录。',
            });
        } catch (e) {
            logger.error('Error resetting browser:', { error: e.message, stack: e.stack });
            res.json({ success: false, error: e.message });
        }
    });

    if (io) {
        io.on('connection', (socket) => {
            const clientId = socket.handshake.query.clientId || null;
            const resolved = resolveClient(clientId);
            socket.emit('status', {
                clientId: resolved?.clientId || clientId,
                status: resolved?.state?.status || 'disconnected',
                qr: resolved?.state?.qr || null,
            });
        });
    }
}

module.exports = { createStatusRoutes };