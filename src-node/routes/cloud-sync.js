const cloudSyncService = require('../services/cloud-sync-service');
const logger = require('../utils/logger');

function createCloudSyncRoutes(app) {
    // 获取同步状态
    app.get('/api/cloud-sync/status', (req, res) => {
        try {
            const status = cloudSyncService.getStatus();
            res.json({ success: true, ...status });
        } catch (e) {
            logger.error('Get cloud sync status error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });

    // 保存配置
    app.post('/api/cloud-sync/config', (req, res) => {
        try {
            const { token, gistId, enabled } = req.body;
            cloudSyncService.saveConfig(token, gistId, enabled);
            res.json({ success: true, message: '配置已保存' });
        } catch (e) {
            logger.error('Save cloud sync config error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });

    // 推送到云端
    app.post('/api/cloud-sync/push', async (req, res) => {
        try {
            const result = await cloudSyncService.pushToCloud();
            res.json(result);
        } catch (e) {
            logger.error('Cloud sync push error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });

    // 从云端拉取
    app.post('/api/cloud-sync/pull', async (req, res) => {
        try {
            const result = await cloudSyncService.pullFromCloud();
            res.json(result);
        } catch (e) {
            logger.error('Cloud sync pull error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });

    // 双向同步
    app.post('/api/cloud-sync/sync', async (req, res) => {
        try {
            const result = await cloudSyncService.sync();
            res.json(result);
        } catch (e) {
            logger.error('Cloud sync error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });

    // 测试连接
    app.post('/api/cloud-sync/test', async (req, res) => {
        try {
            const { token } = req.body;
            if (!token) {
                return res.json({ success: false, error: 'Token is required' });
            }
            const oldToken = cloudSyncService.githubToken;
            cloudSyncService.githubToken = token;
            const user = await cloudSyncService.githubRequest('/user');
            cloudSyncService.githubToken = oldToken;
            res.json({ success: true, user: { login: user.login, id: user.id } });
        } catch (e) {
            logger.error('Cloud sync test error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });
}

module.exports = { createCloudSyncRoutes };
