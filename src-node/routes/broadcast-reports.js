const broadcastReportService = require('../services/broadcast-report-service');
const dedupService = require('../services/dedup-service');
const logger = require('../utils/logger');

function createBroadcastReportRoutes(app) {
    // 获取群发报告列表
    app.get('/api/broadcast-reports', (req, res) => {
        try {
            const { startDate, endDate, accountId, status } = req.query;
            const filters = {};

            if (startDate) filters.startDate = startDate;
            if (endDate) filters.endDate = endDate;
            if (accountId) filters.accountId = accountId;
            if (status) filters.status = status;

            const reports = broadcastReportService.getReports(filters);

            res.json({
                success: true,
                reports,
                total: reports.length,
            });
        } catch (e) {
            logger.error('Get broadcast reports error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });

    // 获取单次群发报告详情
    app.get('/api/broadcast-reports/:id', (req, res) => {
        try {
            const broadcastId = parseInt(req.params.id);
            if (isNaN(broadcastId)) {
                return res.json({ success: false, error: '无效的群发ID' });
            }

            const report = broadcastReportService.getReportDetails(broadcastId);

            if (!report) {
                return res.json({ success: false, error: '未找到该群发报告' });
            }

            res.json({
                success: true,
                report,
            });
        } catch (e) {
            logger.error('Get broadcast report details error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });

    // 导出报告
    app.get('/api/broadcast-reports/:id/export', (req, res) => {
        try {
            const broadcastId = parseInt(req.params.id);
            const format = req.query.format || 'json';

            if (isNaN(broadcastId)) {
                return res.json({ success: false, error: '无效的群发ID' });
            }

            const result = broadcastReportService.exportReport(broadcastId, format);

            if (!result) {
                return res.json({ success: false, error: '未找到该群发报告' });
            }

            if (format === 'csv') {
                res.setHeader('Content-Type', 'text/csv; charset=utf-8');
                res.setHeader('Content-Disposition', `attachment; filename="broadcast-report-${broadcastId}.csv"`);
                return res.send('\uFEFF' + result.data); // BOM for Excel
            }

            res.json({
                success: true,
                data: result.data,
            });
        } catch (e) {
            logger.error('Export broadcast report error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });

    // 获取发送统计概览
    app.get('/api/broadcast-overview', (req, res) => {
        try {
            const overview = broadcastReportService.getOverview();

            res.json({
                success: true,
                overview,
            });
        } catch (e) {
            logger.error('Get broadcast overview error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });

    // 获取去重统计
    app.get('/api/dedup-stats', (req, res) => {
        try {
            const stats = dedupService.getStats();

            res.json({
                success: true,
                stats,
            });
        } catch (e) {
            logger.error('Get dedup stats error:', e.message);
            res.json({ success: false, error: e.message });
        }
    });
}

module.exports = { createBroadcastReportRoutes };
