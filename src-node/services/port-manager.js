const net = require('net');
const logger = require('../utils/logger');

const DEFAULT_BACKEND_PORT = 3003;
const DEFAULT_FRONTEND_PORT = 5173;
const PORT_RANGE_START = 3000;
const PORT_RANGE_END = 3100;

function checkPort(port, host = '127.0.0.1') {
    return new Promise((resolve) => {
        const server = net.createServer();

        server.once('error', (err) => {
            if (err.code === 'EADDRINUSE') {
                resolve({ port, available: false, error: 'Port is in use' });
            } else {
                resolve({ port, available: false, error: err.message });
            }
        });

        server.once('listening', () => {
            server.close(() => {
                resolve({ port, available: true });
            });
        });

        server.listen(port, host);
    });
}

async function getPortStatus(port, host = '127.0.0.1') {
    const result = await checkPort(port, host);
    return {
        port,
        status: result.available ? 'available' : 'occupied',
        error: result.error || null,
    };
}

async function scanAvailablePorts(start = PORT_RANGE_START, end = PORT_RANGE_END, host = '127.0.0.1') {
    const availablePorts = [];
    const occupiedPorts = [];

    const checkPromises = [];
    for (let port = start; port <= end; port++) {
        checkPromises.push(
            checkPort(port, host).then(result => {
                if (result.available) {
                    availablePorts.push(port);
                } else {
                    occupiedPorts.push({ port, error: result.error });
                }
            })
        );
    }

    await Promise.all(checkPromises);

    return {
        available: availablePorts.sort((a, b) => a - b),
        occupied: occupiedPorts.sort((a, b) => a.port - b.port),
        range: { start, end },
    };
}

function getCurrentPorts() {
    const backendPort = process.env.BACKEND_PORT || DEFAULT_BACKEND_PORT;
    const frontendPort = process.env.FRONTEND_PORT || DEFAULT_FRONTEND_PORT;

    return {
        backend: parseInt(backendPort, 10),
        frontend: parseInt(frontendPort, 10),
    };
}

async function getAllPortsStatus() {
    const currentPorts = getCurrentPorts();

    const [backendStatus, frontendStatus] = await Promise.all([
        getPortStatus(currentPorts.backend),
        getPortStatus(currentPorts.frontend),
    ]);

    return {
        current: {
            backend: backendStatus,
            frontend: frontendStatus,
        },
        defaults: {
            backend: DEFAULT_BACKEND_PORT,
            frontend: DEFAULT_FRONTEND_PORT,
        },
    };
}

async function findAvailablePort(preferredStart = PORT_RANGE_START, count = 5, host = '127.0.0.1') {
    const available = [];
    let port = preferredStart;

    while (available.length < count && port <= 65535) {
        const result = await checkPort(port, host);
        if (result.available) {
            available.push(port);
        }
        port++;
    }

    return available;
}

module.exports = {
    checkPort,
    getPortStatus,
    scanAvailablePorts,
    getCurrentPorts,
    getAllPortsStatus,
    findAvailablePort,
    DEFAULT_BACKEND_PORT,
    DEFAULT_FRONTEND_PORT,
};
