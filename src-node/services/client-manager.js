const { Client, LocalAuth } = require('whatsapp-web.js');
const config = require('../config/default');
const { injectAntiDetectionScripts } = require('./anti-detection');
const { clearSession } = require('./session-manager');
const { getAccount } = require('./account-store');
const { restoreDayStats, setAccountLevel } = require('./rate-limiter');
const puppeteer = require('puppeteer');
const path = require('path');
const logger = require('../utils/logger');

const MAX_RETRY = 3;

const clients = new Map();

let io = null;

function setIo(socketIo) {
    io = socketIo;
}

function getOrCreateEntry(clientId) {
    if (!clients.has(clientId)) {
        clients.set(clientId, {
            client: null,
            browser: null,
            state: { status: 'disconnected', qr: null, connectedAt: null, pushname: null, phone: null },
            initRetryCount: 0,
        });
    }
    return clients.get(clientId);
}

function getClientEntry(clientId) {
    return clients.get(clientId) || null;
}

function getClient(clientId) {
    const entry = clients.get(clientId);
    return entry ? entry.client : null;
}

function getClientState(clientId) {
    let entry = clients.get(clientId);
    if (!entry) {
        entry = clients.get(`${clientId}_default`);
    }
    return entry ? entry.state : { status: 'disconnected', qr: null, connectedAt: null };
}

function getPrimaryClientId() {
    if (clients.size === 0) return 'default';
    for (const [id] of clients) {
        return id;
    }
    return 'default';
}

function resolveClient(clientId) {
    if (!clientId) {
        const primaryId = getPrimaryClientId();
        const entry = getClientEntry(primaryId);
        if (!entry || !entry.client) return null;
        return { client: entry.client, state: entry.state, clientId: primaryId };
    }

    let id = clientId;
    let entry = getClientEntry(clientId);

    if (!entry || !entry.client) {
        const fallbackId = `${clientId}_default`;
        const fallbackEntry = getClientEntry(fallbackId);
        if (fallbackEntry && fallbackEntry.client) {
            id = fallbackId;
            entry = fallbackEntry;
        } else {
            return null;
        }
    }

    return { client: entry.client, state: entry.state, clientId: id };
}

function getAllClients() {
    const result = [];
    for (const [clientId, entry] of clients) {
        const displayId = clientId.replace(/_default$/, '');
        const account = getAccount(displayId);
        result.push({
            clientId: displayId,
            internalId: clientId,
            status: entry.state.status,
            connectedAt: entry.state.connectedAt,
            hasQr: !!entry.state.qr,
            pushname: entry.state.pushname || (account ? account.name : null),
            phone: entry.state.phone || (account ? account.phone : null),
            level: account ? account.level : 'NEW_ACCOUNT',
        });
    }
    return result;
}

function buildPuppeteerOpts(userDataDir) {
    const args = [...(config.whatsapp.puppeteerArgs || [])];
    args.push('--disable-blink-features=AutomationControlled');
    return {
        headless: config.whatsapp.headless,
        args,
        timeout: config.whatsapp.timeout,
        userDataDir,
    };
}

function clearBrowserLock(userDataDir) {
    try {
        const fs = require('fs');
        const lockFile = path.join(userDataDir, 'SingletonLock');
        if (fs.existsSync(lockFile)) {
            fs.unlinkSync(lockFile);
            logger.info('Removed stale SingletonLock for:', { data: userDataDir });
        }
    } catch (e) {
        logger.error('Error clearing browser lock:', { data: e.message });
    }
}

async function closeBrowserForClient(clientId) {
    const entry = clients.get(clientId);
    if (entry && entry.browser) {
        try {
            await entry.browser.close();
            logger.info('Browser closed for account:', { data: clientId });
        } catch (e) {
            logger.error('Error closing browser:', { data: e.message });
        }
        entry.browser = null;
    }
}

async function destroyClientForEntry(entry) {
    if (entry.client) {
        try {
            entry.client.removeAllListeners();
            await entry.client.destroy(true);
            logger.info('Client destroyed');
        } catch (e) {
            logger.error('Error destroying client:', { data: e.message });
        }
        entry.client = null;
    }
}

async function getOrCreateBrowser(clientId) {
    const entry = getOrCreateEntry(clientId);
    const userDataDir = path.join(config.whatsapp.authPath, `session-${clientId}`);

    if (entry.browser) {
        try {
            const isConnected = entry.browser.isConnected?.();
            if (isConnected) {
                logger.info('Reusing existing browser for account:', { data: clientId });
                return { browser: entry.browser, userDataDir, wsEndpoint: entry.browser.wsEndpoint(), entry };
            }
        } catch (e) {
            logger.info('Existing browser disconnected for account:', { data: clientId });
        }
        entry.browser = null;
    }

    clearBrowserLock(userDataDir);

    const puppeteerOpts = buildPuppeteerOpts(userDataDir);

    entry.browser = await puppeteer.launch(puppeteerOpts);
    logger.info('New browser launched for account:', { data: clientId });

    entry.browser.on('disconnected', () => {
        logger.info('Browser disconnected for account:', { data: clientId });
        entry.browser = null;
    });

    return { browser: entry.browser, userDataDir, wsEndpoint: entry.browser.wsEndpoint(), entry };
}

async function initClient(socketIo, clientId = null, forceNew = false, instanceId = null) {
    if (socketIo) io = socketIo;

    const targetClientId = clientId || 'default';
    const targetInstanceId = instanceId || 'default';
    const internalId = `${targetClientId}_${targetInstanceId}`;

    const entry = getOrCreateEntry(internalId);

    if (entry.browser) {
        try {
            const isConnected = entry.browser.isConnected?.();
            if (!isConnected) {
                logger.info('Browser was disconnected, resetting state for:', { data: targetClientId, instance: targetInstanceId });
                entry.browser = null;
                entry.state.status = 'disconnected';
                entry.state.qr = null;
            }
        } catch (e) {
            entry.browser = null;
            entry.state.status = 'disconnected';
            entry.state.qr = null;
        }
    }

    if (entry.state.status === 'ready' && !forceNew) {
        logger.info('Client already ready for account:', { data: targetClientId, instance: targetInstanceId });
        if (io) io.emit('status', { clientId: targetClientId, status: 'ready', qr: null, pushname: entry.state.pushname, phone: entry.state.phone });
        return;
    }

    if (forceNew && targetClientId) {
        clearSession(`session-${targetClientId}`);
    }

    const userDataDir = path.join(config.whatsapp.authPath, `session-${internalId}`);

    if (forceNew) {
        try {
            const fs = require('fs');
            const sessionPath = path.join(userDataDir, 'Default');
            if (fs.existsSync(sessionPath)) {
                fs.rmSync(sessionPath, { recursive: true, force: true });
                logger.info('Cleared session data for account:', { data: targetClientId, instance: targetInstanceId });
            }
        } catch (e) {
            logger.error('Error clearing session data:', { data: e.message });
        }
    }

    await destroyClientForEntry(entry);
    await closeBrowserForClient(internalId);

    entry.initRetryCount = 0;

    const { browser, wsEndpoint } = await getOrCreateBrowser(internalId);

    const authStrategy = new LocalAuth({
        dataPath: config.whatsapp.authPath,
        clientId: internalId,
    });

    authStrategy.userDataDir = userDataDir;

    const currentClientConfig = {
        authStrategy,
        puppeteer: {
            headless: config.whatsapp.headless,
            args: config.whatsapp.puppeteerArgs,
            timeout: config.whatsapp.timeout,
            browserWSEndpoint: wsEndpoint,
        },
    };

    entry.client = new Client(currentClientConfig);

    bindClientEvents(entry, targetClientId);
    initializeWithRetry(entry, internalId);
}

function bindClientEvents(entry, clientId) {
    const client = entry.client;
    const state = entry.state;

    client.on('qr', (qr) => {
        state.qr = qr;
        state.status = 'qr';
        entry.initRetryCount = 0;
        logger.info('QR code received for:', { data: clientId });
        if (io) io.emit('status', { clientId, status: 'qr', qr: state.qr });
    });

    client.on('authenticated', () => {
        try {
            state.status = 'authenticated';
            entry.initRetryCount = 0;
            logger.info('Authenticated:', { data: clientId });

            const account = getAccount(clientId);
            if (!account && clientId !== 'default') {
                if (io) {
                    io.emit('new_account_detected', {
                        clientId,
                        message: '检测到新登录的账号，请为此账号命名以便保存',
                    });
                }
            }

            if (io) io.emit('status', { clientId, status: 'authenticated', qr: null });
        } catch (e) {
            logger.error('Error in authenticated handler:', { data: { clientId, error: e.message, stack: e.stack } });
        }
    });

    client.on('ready', async () => {
        try {
            state.status = 'ready';
            state.qr = null;
            state.connectedAt = Date.now();
            entry.initRetryCount = 0;
            logger.info('WhatsApp Ready for:', { data: clientId });
            injectAntiDetectionScripts(client);

            let infoRetries = 0;
            while (!client.info && infoRetries < 10) {
                await new Promise(r => setTimeout(r, 500));
                infoRetries++;
            }
            if (client.info) {
                state.pushname = client.info.pushname || null;
                state.phone = client.info.wid?.user || null;
                logger.info('Client info loaded:', { data: { clientId, name: state.pushname, wid: state.phone } });
            }

            const account = getAccount(clientId);
            if (account) {
                setAccountLevel(clientId, account.level);
                if (account.dailySent > 0 && account.dailyDate) {
                    restoreDayStats(clientId, account.dailySent, account.dailyDate);
                }
            }

            if (io) io.emit('status', { clientId, status: 'ready', qr: null, pushname: state.pushname, phone: state.phone });
        } catch (e) {
            logger.error('Error in ready handler:', { data: { clientId, error: e.message, stack: e.stack } });
        }
    });

    client.on('auth_failure', (msg) => {
        state.status = 'auth_failure';
        logger.info('Auth failure for:', { data: { clientId, msg } });
        if (io) io.emit('status', { clientId, status: 'auth_failure', qr: null, error: msg });
    });

    client.on('disconnected', (reason) => {
        state.status = 'disconnected';
        state.connectedAt = null;
        logger.info('Disconnected:', { data: { clientId, reason } });
        if (io) io.emit('status', { clientId, status: 'disconnected', qr: null });
    });
}

async function initializeWithRetry(entry, clientId) {
    try {
        logger.info(`Initializing client ${clientId} (attempt ${entry.initRetryCount + 1}/${MAX_RETRY})...`);
        await entry.client.initialize();
        logger.info('Client initialization completed:', { data: clientId });
        entry.initRetryCount = 0;
    } catch (error) {
        logger.error('Error initializing client:', { data: { clientId, error: error.message } });

        if (entry.initRetryCount < MAX_RETRY) {
            entry.initRetryCount++;
            const delay = entry.initRetryCount * 3000;
            logger.info(`Retrying ${clientId} in ${delay}ms...`);

            entry.state.status = 'retrying';
            if (io) {
                io.emit('status', {
                    clientId,
                    status: 'retrying',
                    qr: null,
                    message: `初始化失败，${delay / 1000}秒后重试 (${entry.initRetryCount}/${MAX_RETRY})...`,
                });
            }

            setTimeout(() => {
                if (entry.client) {
                    initializeWithRetry(entry, clientId);
                }
            }, delay);
        } else {
            logger.error('Max retries reached for:', { data: clientId });
            entry.state.status = 'auth_failure';
            if (io) {
                io.emit('status', {
                    clientId,
                    status: 'auth_failure',
                    qr: null,
                    error: '初始化失败次数过多，请检查网络连接或重试',
                });
            }
        }
    }
}

async function logout(clientId) {
    if (!clientId) {
        return logoutAll();
    }

    let entry = clients.get(clientId);
    if (!entry) {
        const fallbackId = `${clientId}_default`;
        entry = clients.get(fallbackId);
    }
    if (!entry) return;

    const internalId = entry === clients.get(clientId) ? clientId : `${clientId}_default`;

    await destroyClientForEntry(entry);
    await closeBrowserForClient(internalId);

    entry.state.status = 'disconnected';
    entry.state.qr = null;
    entry.initRetryCount = 0;
    entry.state.pushname = null;
    entry.state.phone = null;

    if (io) io.emit('status', { clientId, status: 'disconnected', qr: null });

    clients.delete(internalId);
    logger.info('Logged out:', { data: clientId });
}

async function logoutAll() {
    const allIds = [...clients.keys()];
    for (const clientId of allIds) {
        await logout(clientId);
    }
}

function getClientRef() {
    const primaryId = getPrimaryClientId();
    const entry = clients.get(primaryId);
    return entry ? { client: entry.client, currentClientId: primaryId } : { client: null, currentClientId: null };
}

function getClientStateCompat() {
    const primaryId = getPrimaryClientId();
    const entry = clients.get(primaryId);
    return entry ? entry.state : { status: 'disconnected', qr: null, connectedAt: null };
}

async function batchInitClients(clientIds) {
    const results = [];
    for (const clientId of clientIds) {
        try {
            await initClient(io, clientId, false, null);
            results.push({ clientId, status: 'init_started' });
        } catch (e) {
            results.push({ clientId, status: 'error', error: e.message });
        }
    }
    return results;
}

module.exports = {
    initClient,
    logout,
    logoutAll,
    getClient,
    getClientState,
    getClientEntry,
    getOrCreateEntry,
    resolveClient,
    getAllClients,
    getPrimaryClientId,
    getClientRef,
    getClientStateCompat,
    batchInitClients,
    setIo,
};