const https = require('https');
const { getDb } = require('../db/connection');
const logger = require('../utils/logger');

class CloudSyncService {
    constructor() {
        this.gistId = null;
        this.githubToken = null;
        this.syncEnabled = false;
        this.lastSyncAt = null;
        this.syncInProgress = false;
        this.loadConfig();
    }

    loadConfig() {
        try {
            const db = getDb();
            const stmt = db.prepare("SELECT key, value FROM settings WHERE key IN ('github_token', 'gist_id', 'sync_enabled')");
            const rows = stmt.all();
            rows.forEach(row => {
                if (row.key === 'github_token') this.githubToken = row.value;
                if (row.key === 'gist_id') this.gistId = row.value;
                if (row.key === 'sync_enabled') this.syncEnabled = row.value === 'true';
            });
        } catch (e) {
            logger.error('Cloud sync load config error:', e.message);
        }
    }

    saveConfig(token, gistId, enabled) {
        const db = getDb();
        const stmt = db.prepare(`
            INSERT INTO settings (key, value) VALUES (?, ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value
        `);
        stmt.run('github_token', token || '');
        stmt.run('gist_id', gistId || '');
        stmt.run('sync_enabled', enabled ? 'true' : 'false');
        this.githubToken = token;
        this.gistId = gistId;
        this.syncEnabled = enabled;
    }

    async githubRequest(path, method = 'GET', data = null) {
        return new Promise((resolve, reject) => {
            if (!this.githubToken) {
                reject(new Error('GitHub token not configured'));
                return;
            }

            const options = {
                hostname: 'api.github.com',
                port: 443,
                path,
                method,
                headers: {
                    'Authorization': `Bearer ${this.githubToken}`,
                    'User-Agent': 'WhatsApp-Bot-Cloud-Sync',
                    'Accept': 'application/vnd.github.v3+json',
                    'Content-Type': 'application/json',
                },
            };

            if (data) {
                const postData = JSON.stringify(data);
                options.headers['Content-Length'] = Buffer.byteLength(postData);
            }

            const req = https.request(options, (res) => {
                let body = '';
                res.on('data', chunk => body += chunk);
                res.on('end', () => {
                    try {
                        const json = JSON.parse(body);
                        if (res.statusCode >= 200 && res.statusCode < 300) {
                            resolve(json);
                        } else {
                            reject(new Error(json.message || `HTTP ${res.statusCode}`));
                        }
                    } catch (e) {
                        console.error('[CloudSync] Invalid JSON response:', {
                            statusCode: res.statusCode,
                            statusMessage: res.statusMessage,
                            path: options.path,
                            bodyPreview: body.substring(0, 200),
                        });
                        reject(new Error(`Invalid JSON response from GitHub API. Status: ${res.statusCode} ${res.statusMessage}. Path: ${options.path}`));
                    }
                });
            });

            req.on('error', reject);

            if (data) {
                req.write(JSON.stringify(data));
            }
            req.end();
        });
    }

    async createGist(filename, content) {
        const data = {
            description: 'WhatsApp Bot - Sent Contacts Sync',
            public: false,
            files: {
                [filename]: {
                    content: JSON.stringify(content, null, 2),
                },
            },
        };
        const result = await this.githubRequest('/gists', 'POST', data);
        this.gistId = result.id;
        const db = getDb();
        const stmt = db.prepare(`
            INSERT INTO settings (key, value) VALUES ('gist_id', ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value
        `);
        stmt.run(result.id);
        return result;
    }

    async updateGist(filename, content) {
        if (!this.gistId) {
            return this.createGist(filename, content);
        }
        const data = {
            description: 'WhatsApp Bot - Sent Contacts Sync',
            files: {
                [filename]: {
                    content: JSON.stringify(content, null, 2),
                },
            },
        };
        return this.githubRequest(`/gists/${this.gistId}`, 'PATCH', data);
    }

    async getGist() {
        if (!this.gistId) return null;
        return this.githubRequest(`/gists/${this.gistId}`);
    }

    getLocalData() {
        const db = getDb();
        const stmt = db.prepare(`
            SELECT id, phone, wa_id, send_count, last_sent_at, last_broadcast_id, last_account_id, created_at, updated_at
            FROM recipient_history
            ORDER BY last_sent_at DESC
        `);
        return stmt.all();
    }

    async pushToCloud() {
        if (this.syncInProgress) return { success: false, error: 'Sync already in progress' };
        if (!this.syncEnabled) return { success: false, error: 'Sync not enabled' };
        if (!this.githubToken) return { success: false, error: 'GitHub token not configured' };

        this.syncInProgress = true;
        try {
            const localData = this.getLocalData();
            const syncData = {
                version: 1,
                synced_at: new Date().toISOString(),
                device_id: this.getDeviceId(),
                contacts: localData,
            };
            await this.updateGist('sent-contacts.json', syncData);
            this.lastSyncAt = new Date().toISOString();
            logger.info(`Cloud sync: pushed ${localData.length} contacts to gist ${this.gistId}`);
            return { success: true, count: localData.length };
        } catch (e) {
            logger.error('Cloud sync push error:', e.message);
            return { success: false, error: e.message };
        } finally {
            this.syncInProgress = false;
        }
    }

    async pullFromCloud() {
        if (this.syncInProgress) return { success: false, error: 'Sync already in progress' };
        if (!this.syncEnabled) return { success: false, error: 'Sync not enabled' };
        if (!this.githubToken) return { success: false, error: 'GitHub token not configured' };

        this.syncInProgress = true;
        try {
            const gist = await this.getGist();
            if (!gist || !gist.files || !gist.files['sent-contacts.json']) {
                return { success: false, error: 'No sync data found in gist' };
            }

            const content = gist.files['sent-contacts.json'].content;
            const syncData = JSON.parse(content);

            if (!syncData.contacts || !Array.isArray(syncData.contacts)) {
                return { success: false, error: 'Invalid sync data format' };
            }

            const db = getDb();
            const insertStmt = db.prepare(`
                INSERT INTO recipient_history (phone, wa_id, send_count, last_sent_at, last_broadcast_id, last_account_id, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `);
            const updateStmt = db.prepare(`
                UPDATE recipient_history SET
                    wa_id = COALESCE(?, wa_id),
                    send_count = MAX(send_count, ?),
                    last_sent_at = MAX(last_sent_at, ?),
                    last_broadcast_id = COALESCE(?, last_broadcast_id),
                    last_account_id = COALESCE(?, last_account_id),
                    updated_at = datetime('now')
                WHERE phone = ?
            `);

            let merged = 0;
            let added = 0;
            for (const contact of syncData.contacts) {
                const existing = db.prepare('SELECT id FROM recipient_history WHERE phone = ?').get(contact.phone);
                if (existing) {
                    updateStmt.run(
                        contact.wa_id || null,
                        contact.send_count || 1,
                        contact.last_sent_at || new Date().toISOString(),
                        contact.last_broadcast_id || null,
                        contact.last_account_id || null,
                        contact.phone,
                    );
                    merged++;
                } else {
                    insertStmt.run(
                        contact.phone,
                        contact.wa_id || null,
                        contact.send_count || 1,
                        contact.last_sent_at || new Date().toISOString(),
                        contact.last_broadcast_id || null,
                        contact.last_account_id || null,
                        contact.created_at || new Date().toISOString(),
                        contact.updated_at || new Date().toISOString(),
                    );
                    added++;
                }
            }

            this.lastSyncAt = new Date().toISOString();
            logger.info(`Cloud sync: pulled ${syncData.contacts.length} contacts, ${added} new, ${merged} merged`);
            return { success: true, count: syncData.contacts.length, added, merged };
        } catch (e) {
            logger.error('Cloud sync pull error:', e.message);
            return { success: false, error: e.message };
        } finally {
            this.syncInProgress = false;
        }
    }

    async sync() {
        const pullResult = await this.pullFromCloud();
        if (!pullResult.success && pullResult.error !== 'No sync data found in gist') {
            return pullResult;
        }
        return this.pushToCloud();
    }

    getDeviceId() {
        try {
            const db = getDb();
            let deviceId = db.prepare("SELECT value FROM settings WHERE key = 'device_id'").get()?.value;
            if (!deviceId) {
                deviceId = `device_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
                db.prepare("INSERT INTO settings (key, value) VALUES ('device_id', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(deviceId);
            }
            return deviceId;
        } catch (e) {
            return 'unknown';
        }
    }

    getStatus() {
        return {
            enabled: this.syncEnabled,
            gistId: this.gistId,
            token: this.githubToken,
            lastSyncAt: this.lastSyncAt,
            syncInProgress: this.syncInProgress,
            configured: !!this.githubToken,
        };
    }
}

module.exports = new CloudSyncService();
