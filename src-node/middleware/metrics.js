const logger = require('../utils/logger');

let metrics = {
    requests: { total: 0, byRoute: {}, byMethod: {} },
    responses: { '2xx': 0, '4xx': 0, '5xx': 0 },
    latencies: [],
    startTime: Date.now()
};

function metricsMiddleware(req, res, next) {
    const start = Date.now();
    const route = req.route ? req.route.path : req.path;

    metrics.requests.total++;
    metrics.requests.byRoute[route] = (metrics.requests.byRoute[route] || 0) + 1;
    metrics.requests.byMethod[req.method] = (metrics.requests.byMethod[req.method] || 0) + 1;

    res.on('finish', () => {
        const duration = Date.now() - start;
        const statusClass = `${Math.floor(res.statusCode / 100)}xx`;
        metrics.responses[statusClass] = (metrics.responses[statusClass] || 0) + 1;

        metrics.latencies.push(duration);
        if (metrics.latencies.length > 1000) metrics.latencies.shift();
    });

    next();
}

function getMetrics() {
    const latencies = [...metrics.latencies].sort((a, b) => a - b);
    const p50 = latencies[Math.floor(latencies.length * 0.5)] || 0;
    const p95 = latencies[Math.floor(latencies.length * 0.95)] || 0;
    const uptime = Math.floor((Date.now() - metrics.startTime) / 1000);

    return {
        uptime,
        requests: {
            total: metrics.requests.total,
            byRoute: metrics.requests.byRoute,
            byMethod: metrics.requests.byMethod
        },
        responses: metrics.responses,
        latency: { p50, p95, count: latencies.length }
    };
}

module.exports = { metricsMiddleware, getMetrics };