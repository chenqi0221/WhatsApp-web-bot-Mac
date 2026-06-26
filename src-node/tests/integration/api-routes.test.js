const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const http = require('http');
const express = require('express');
const { setupTestDb } = require('../helpers/test-db');

// Mock logger to suppress output during tests
const loggerPath = require.resolve('../../utils/logger');
require.cache[loggerPath] = {
    id: loggerPath,
    filename: loggerPath,
    loaded: true,
    exports: {
        info: () => {},
        error: () => {},
        warn: () => {},
    }
};

// Mock client-manager
const clientManagerPath = require.resolve('../../services/client-manager');
require.cache[clientManagerPath] = {
    id: clientManagerPath,
    filename: clientManagerPath,
    loaded: true,
    exports: {
        resolveClient: () => ({ client: null, clientId: null, state: { status: 'disconnected', qr: null, connectedAt: null } }),
        getAllClients: () => [],
        getClientState: () => ({ status: 'disconnected', qr: null }),
        logout: async () => {},
        initClient: async () => {},
        setIo: () => {},
        batchInitClients: async () => {},
    }
};

function request(app, method, path, body = null) {
    return new Promise((resolve, reject) => {
        const req = http.request({
            hostname: '127.0.0.1',
            port: app.__testPort,
            path,
            method,
            headers: { 'Content-Type': 'application/json' },
        }, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                try {
                    resolve({ status: res.statusCode, body: JSON.parse(data) });
                } catch {
                    resolve({ status: res.statusCode, body: data });
                }
            });
        });
        req.on('error', reject);
        if (body) req.write(JSON.stringify(body));
        req.end();
    });
}

function createTestApp() {
    const app = express();
    app.use(express.json());

    app.use('/api', (req, _res, next) => {
        req.clientRef = { client: null, currentClientId: null };
        req.clientState = { status: 'disconnected', qr: null, connectedAt: null };
        next();
    });

    const { createAccountRoutes } = require('../../routes/accounts');
    createAccountRoutes(app);

    const healthRouter = require('../../routes/health');
    app.use('/api', healthRouter);

    app.use((_req, res) => {
        res.status(404).json({ success: false, error: { code: 'NOT_FOUND' } });
    });

    return app;
}

describe('API Routes Integration', function () {
    let server;
    let app;
    let port;

    beforeEach(function () {
        setupTestDb();
        app = createTestApp();
        return new Promise((resolve) => {
            server = app.listen(0, '127.0.0.1', () => {
                port = server.address().port;
                app.__testPort = port;
                resolve();
            });
        });
    });

    afterEach(function () {
        return new Promise((resolve) => {
            if (server) server.close(resolve);
            else resolve();
        });
    });

    describe('Health Endpoints', function () {
        it('GET /api/health returns ok', async function () {
            const res = await request(app, 'GET', '/api/health');
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.body.success, true);
            assert.ok(res.body.data);
        });

        it('GET /api/health/db returns db status', async function () {
            const res = await request(app, 'GET', '/api/health/db');
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.body.success, true);
            assert.ok(res.body.data.status);
        });
    });

    describe('Account Endpoints', function () {
        it('POST /api/accounts creates an account', async function () {
            const res = await request(app, 'POST', '/api/accounts', { name: 'Integration Test', phone: '8613800000000' });
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.body.success, true);
            assert.ok(res.body.account);
            assert.strictEqual(res.body.account.name, 'Integration Test');
            assert.ok(Array.isArray(res.body.accounts));
        });

        it('POST /api/accounts rejects missing name', async function () {
            const res = await request(app, 'POST', '/api/accounts', {});
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.body.success, false);
            assert.ok(res.body.error);
        });

        it('GET /api/accounts lists accounts', async function () {
            await request(app, 'POST', '/api/accounts', { name: 'List Test' });
            const res = await request(app, 'GET', '/api/accounts');
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.body.success, true);
            assert.ok(Array.isArray(res.body.accounts));
            assert.ok(res.body.total >= 1);
        });

        it('GET /api/accounts/:id returns account details', async function () {
            const createRes = await request(app, 'POST', '/api/accounts', { name: 'Detail Test' });
            const id = createRes.body.account.id;
            const res = await request(app, 'GET', `/api/accounts/${id}`);
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.body.success, true);
            assert.ok(res.body.account);
            assert.ok(res.body.stats);
            assert.ok(Array.isArray(res.body.loginHistory));
        });

        it('GET /api/accounts/:id returns 404 for missing account', async function () {
            const res = await request(app, 'GET', '/api/accounts/acc_nonexistent');
            assert.strictEqual(res.status, 404);
            assert.strictEqual(res.body.success, false);
        });

        it('PUT /api/accounts/:id updates account', async function () {
            const createRes = await request(app, 'POST', '/api/accounts', { name: 'Update Me' });
            const id = createRes.body.account.id;
            const res = await request(app, 'PUT', `/api/accounts/${id}`, { name: 'Updated', level: 'MATURE_ACCOUNT' });
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.body.success, true);
            assert.strictEqual(res.body.account.name, 'Updated');
            assert.strictEqual(res.body.account.level, 'MATURE_ACCOUNT');
        });

        it('PUT /api/accounts/:id/level sets level', async function () {
            const createRes = await request(app, 'POST', '/api/accounts', { name: 'Level Me' });
            const id = createRes.body.account.id;
            const res = await request(app, 'PUT', `/api/accounts/${id}/level`, { level: 'ESTABLISHED_ACCOUNT' });
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.body.success, true);
            assert.strictEqual(res.body.account.level, 'ESTABLISHED_ACCOUNT');
        });

        it('PUT /api/accounts/:id/level rejects invalid level', async function () {
            const createRes = await request(app, 'POST', '/api/accounts', { name: 'Bad Level' });
            const id = createRes.body.account.id;
            const res = await request(app, 'PUT', `/api/accounts/${id}/level`, { level: 'INVALID' });
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.body.success, false);
            assert.ok(res.body.error);
        });

        it('PUT /api/accounts/:id/status updates status', async function () {
            const createRes = await request(app, 'POST', '/api/accounts', { name: 'Status Me' });
            const id = createRes.body.account.id;
            const res = await request(app, 'PUT', `/api/accounts/${id}/status`, { status: 'online' });
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.body.success, true);
            assert.strictEqual(res.body.status, 'online');
        });

        it('GET /api/accounts/:id/stats returns stats', async function () {
            const createRes = await request(app, 'POST', '/api/accounts', { name: 'Stats Me' });
            const id = createRes.body.account.id;
            const res = await request(app, 'GET', `/api/accounts/${id}/stats`);
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.body.success, true);
            assert.ok(res.body.stats);
            assert.strictEqual(res.body.stats.dailySent, 0);
        });

        it('GET /api/accounts/:id/stats returns 404 for missing', async function () {
            const res = await request(app, 'GET', '/api/accounts/acc_ghost/stats');
            assert.strictEqual(res.status, 404);
            assert.strictEqual(res.body.success, false);
        });

        it('DELETE /api/accounts/:id removes account', async function () {
            const createRes = await request(app, 'POST', '/api/accounts', { name: 'Delete Me' });
            const id = createRes.body.account.id;
            const res = await request(app, 'DELETE', `/api/accounts/${id}`);
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.body.success, true);
            const getRes = await request(app, 'GET', `/api/accounts/${id}`);
            assert.strictEqual(getRes.status, 404);
        });

        it('POST /api/accounts/batch-delete removes multiple accounts', async function () {
            const a = await request(app, 'POST', '/api/accounts', { name: 'Batch A' });
            const b = await request(app, 'POST', '/api/accounts', { name: 'Batch B' });
            const res = await request(app, 'POST', '/api/accounts/batch-delete', { ids: [a.body.account.id, b.body.account.id] });
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.body.success, true);
            assert.strictEqual(res.body.deleted, 2);
        });

        it('POST /api/accounts/batch-delete rejects missing ids', async function () {
            const res = await request(app, 'POST', '/api/accounts/batch-delete', {});
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.body.success, false);
            assert.ok(res.body.error);
        });

        it('GET /api/accounts/search finds accounts', async function () {
            await request(app, 'POST', '/api/accounts', { name: 'SearchTarget' });
            const res = await request(app, 'GET', '/api/accounts/search?q=Search');
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.body.success, true);
            assert.ok(res.body.accounts.length >= 1);
        });

        it('GET /api/accounts/search rejects empty query', async function () {
            const res = await request(app, 'GET', '/api/accounts/search');
            assert.strictEqual(res.status, 200);
            assert.strictEqual(res.body.success, false);
        });
    });

    describe('Error Handling', function () {
        it('returns 404 for unknown route', async function () {
            const res = await request(app, 'GET', '/api/nonexistent');
            assert.strictEqual(res.status, 404);
            assert.strictEqual(res.body.success, false);
        });
    });
});
