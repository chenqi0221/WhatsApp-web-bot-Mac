const path = require('path');
const http = require('http');

const BASE_URL = process.env.TEST_API_URL || 'http://127.0.0.1:3001';
const TEST_TIMEOUT = 10000;

let passed = 0;
let failed = 0;
const results = [];

function request(method, urlPath, body = null) {
    return new Promise((resolve, reject) => {
        const url = new URL(urlPath, BASE_URL);
        const options = {
            method,
            hostname: url.hostname,
            port: url.port,
            path: url.pathname + url.search,
            headers: { 'Content-Type': 'application/json' },
            timeout: TEST_TIMEOUT
        };

        const req = http.request(options, (res) => {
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
        req.on('timeout', () => { req.destroy(); reject(new Error('Request timeout')); });

        if (body) req.write(JSON.stringify(body));
        req.end();
    });
}

async function test(name, fn) {
    try {
        await fn();
        passed++;
        results.push({ name, status: 'PASS' });
        console.log(`  ✓ ${name}`);
    } catch (err) {
        failed++;
        results.push({ name, status: 'FAIL', error: err.message });
        console.log(`  ✗ ${name} — ${err.message}`);
    }
}

function assert(condition, message) {
    if (!condition) throw new Error(message || 'Assertion failed');
}

async function run() {
    console.log(`\n🧪 Integration Tests — ${BASE_URL}\n`);

    // Health checks
    await test('GET /health returns ok', async () => {
        const { status, body } = await request('GET', '/health');
        assert(status === 200, `Expected 200, got ${status}`);
        assert(body.success === true, 'Expected success=true');
        assert(body.data.status === 'ok', 'Expected status=ok');
    });

    // Error handling
    await test('404 on unknown route', async () => {
        const { status, body } = await request('GET', '/api/nonexistent');
        assert(status === 404, `Expected 404, got ${status}`);
        assert(body.success === false);
        assert(body.error.code === 'NOT_FOUND');
    });

    await test('Unified error response format', async () => {
        const { status, body } = await request('GET', '/api/nonexistent2');
        assert(status === 404);
        assert(body.success === false);
        assert(body.error && body.error.code && body.error.message);
    });

    // Status endpoints
    await test('GET /api/status returns valid response', async () => {
        const { status, body } = await request('GET', '/api/status');
        assert(status === 200);
        assert(typeof body.status === 'string');
    });

    // Rate limiting (local IP should be skipped)
    await test('Rate limit skips local requests', async () => {
        const { status } = await request('GET', '/api/status');
        assert(status !== 429, 'Local requests should not be rate limited');
    });

    // Print summary
    console.log(`\n${'─'.repeat(40)}`);
    console.log(`Results: ${passed} passed, ${failed} failed, ${passed + failed} total`);
    console.log(`${'─'.repeat(40)}\n`);

    // Exit code
    process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => {
    console.error(`Test runner failed: ${err.message}`);
    process.exit(1);
});