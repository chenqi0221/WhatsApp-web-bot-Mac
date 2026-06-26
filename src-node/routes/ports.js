const { getAllPortsStatus, getPortStatus, scanAvailablePorts, findAvailablePort } = require('../services/port-manager');
const logger = require('../utils/logger');

function createPortRoutes(app) {
    app.get('/api/ports', async (req, res) => {
        try {
            const data = await getAllPortsStatus();
            res.json({
                success: true,
                data,
            });
        } catch (e) {
            logger.error('Get ports status error:', { error: e.message });
            res.status(500).json({
                success: false,
                error: e.message,
            });
        }
    });

    app.get('/api/ports/check/:port', async (req, res) => {
        try {
            const port = parseInt(req.params.port, 10);
            if (isNaN(port) || port < 1 || port > 65535) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid port number. Must be between 1 and 65535.',
                });
            }

            const data = await getPortStatus(port);
            res.json({
                success: true,
                data,
            });
        } catch (e) {
            logger.error('Check port error:', { error: e.message });
            res.status(500).json({
                success: false,
                error: e.message,
            });
        }
    });

    app.get('/api/ports/scan', async (req, res) => {
        try {
            const start = parseInt(req.query.start, 10) || 3000;
            const end = parseInt(req.query.end, 10) || 3100;

            if (start < 1 || end > 65535 || start > end) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid port range.',
                });
            }

            const data = await scanAvailablePorts(start, end);
            res.json({
                success: true,
                data,
            });
        } catch (e) {
            logger.error('Scan ports error:', { error: e.message });
            res.status(500).json({
                success: false,
                error: e.message,
            });
        }
    });

    app.get('/api/ports/recommend', async (req, res) => {
        try {
            const start = parseInt(req.query.start, 10) || 3000;
            const count = parseInt(req.query.count, 10) || 5;

            const data = await findAvailablePort(start, count);
            res.json({
                success: true,
                data: {
                    recommended: data,
                    start,
                    count,
                },
            });
        } catch (e) {
            logger.error('Recommend ports error:', { error: e.message });
            res.status(500).json({
                success: false,
                error: e.message,
            });
        }
    });
}

module.exports = { createPortRoutes };
