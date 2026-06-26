const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const { setupTestDb } = require('../helpers/test-db');

const storePath = '../../services/account-store';

describe('Account Store', function () {
    let store;

    beforeEach(function () {
        setupTestDb();
        delete require.cache[require.resolve(storePath)];
        store = require(storePath);
    });

    describe('createAccount()', function () {
        it('should create account with name', function () {
            const acc = store.createAccount('Test Account');
            assert.ok(acc.id.startsWith('acc_'));
            assert.strictEqual(acc.name, 'Test Account');
            assert.strictEqual(acc.level, 'NEW_ACCOUNT');
            assert.strictEqual(acc.status, 'offline');
            assert.strictEqual(acc.phone, '');
        });

        it('should create account with phone', function () {
            const acc = store.createAccount('Phone User', '8613800000000');
            assert.strictEqual(acc.phone, '8613800000000');
        });

        it('should default name when empty', function () {
            const acc = store.createAccount('');
            assert.strictEqual(acc.name, '未命名账号');
        });
    });

    describe('getAccount()', function () {
        it('should retrieve created account', function () {
            const created = store.createAccount('Get Test');
            const found = store.getAccount(created.id);
            assert.ok(found);
            assert.strictEqual(found.name, 'Get Test');
        });

        it('should return null for non-existent account', function () {
            const found = store.getAccount('acc_nonexistent');
            assert.strictEqual(found, null);
        });
    });

    describe('getAccountByPhone()', function () {
        it('should find account by phone', function () {
            store.createAccount('Phone Finder', '8613911111111');
            const found = store.getAccountByPhone('8613911111111');
            assert.ok(found);
            assert.strictEqual(found.name, 'Phone Finder');
        });

        it('should return null for unmatched phone', function () {
            const found = store.getAccountByPhone('00000000000');
            assert.strictEqual(found, null);
        });
    });

    describe('listAccounts()', function () {
        it('should list all accounts', function () {
            store.createAccount('A');
            store.createAccount('B');
            const list = store.listAccounts();
            assert.ok(list.length >= 2);
        });
    });

    describe('searchAccounts()', function () {
        it('should search accounts by query', function () {
            store.createAccount('Searchable');
            const results = store.searchAccounts('Search');
            assert.ok(results.length >= 1);
        });
    });

    describe('renameAccount()', function () {
        it('should rename an account', function () {
            const acc = store.createAccount('Old Name');
            const ok = store.renameAccount(acc.id, 'New Name');
            assert.strictEqual(ok, true);
            const updated = store.getAccount(acc.id);
            assert.strictEqual(updated.name, 'New Name');
        });

        it('should reject empty name', function () {
            const acc = store.createAccount('Named');
            const ok = store.renameAccount(acc.id, '');
            assert.strictEqual(ok, false);
        });
    });

    describe('updatePhone()', function () {
        it('should update phone number', function () {
            const acc = store.createAccount('No Phone');
            store.updatePhone(acc.id, '8613322222222');
            const updated = store.getAccount(acc.id);
            assert.strictEqual(updated.phone, '8613322222222');
        });
    });

    describe('updateAccountStatus()', function () {
        it('should update status', function () {
            const acc = store.createAccount('Status');
            store.updateAccountStatus(acc.id, 'online');
            const updated = store.getAccount(acc.id);
            assert.strictEqual(updated.status, 'online');
        });
    });

    describe('setAccountLevel()', function () {
        it('should set valid levels', function () {
            const acc = store.createAccount('Level Test');
            assert.strictEqual(store.setAccountLevel(acc.id, 'ESTABLISHED_ACCOUNT'), true);
            let updated = store.getAccount(acc.id);
            assert.strictEqual(updated.level, 'ESTABLISHED_ACCOUNT');

            assert.strictEqual(store.setAccountLevel(acc.id, 'MATURE_ACCOUNT'), true);
            updated = store.getAccount(acc.id);
            assert.strictEqual(updated.level, 'MATURE_ACCOUNT');
        });

        it('should reject invalid level', function () {
            const acc = store.createAccount('Invalid');
            assert.strictEqual(store.setAccountLevel(acc.id, 'HACKER'), false);
        });
    });

    describe('getAccountDailyStats()', function () {
        it('should return daily stats', function () {
            const acc = store.createAccount('Daily');
            const stats = store.getAccountDailyStats(acc.id);
            assert.ok(stats);
            assert.strictEqual(stats.accountId, acc.id);
            assert.strictEqual(stats.dailySent, 0);
        });

        it('should return null for non-existent account', function () {
            const stats = store.getAccountDailyStats('acc_ghost');
            assert.strictEqual(stats, null);
        });
    });

    describe('deleteAccount()', function () {
        it('should delete an account', function () {
            const acc = store.createAccount('To Delete');
            store.deleteAccount(acc.id);
            const found = store.getAccount(acc.id);
            assert.strictEqual(found, null);
        });
    });

    describe('batchDeleteAccounts()', function () {
        it('should delete multiple accounts', function () {
            const a = store.createAccount('A');
            const b = store.createAccount('B');
            const count = store.batchDeleteAccounts([a.id, b.id]);
            assert.strictEqual(count, 2);
            assert.strictEqual(store.getAccount(a.id), null);
            assert.strictEqual(store.getAccount(b.id), null);
        });
    });

    describe('resetAllDailyCounts()', function () {
        it('should reset daily counts for old dates', function () {
            const acc = store.createAccount('Reset');
            const db = require('../../db/connection').getDb();
            db.prepare("UPDATE accounts SET daily_sent = 5, daily_date = date('now', '-1 day') WHERE id = ?").run(acc.id);
            store.resetAllDailyCounts();
            const stats = store.getAccountDailyStats(acc.id);
            assert.strictEqual(stats.dailySent, 0);
        });
    });

    describe('formatAccount()', function () {
        it('should ensure dailyLimit >= dailySent', function () {
            const acc = store.createAccount('Limit Test');
            const repo = require('../../db/repositories/account-repository');
            for (let i = 0; i < 35; i++) repo.incrementSentCount(acc.id, true);
            const updated = store.getAccount(acc.id);
            assert.ok(updated.dailyLimit >= updated.dailySent);
        });
    });

    describe('getSessionDirName()', function () {
        it('should return session directory name', function () {
            assert.strictEqual(store.getSessionDirName('acc_123'), 'session-acc_123');
        });
    });

    describe('login history', function () {
        it('should add and retrieve login records', function () {
            const acc = store.createAccount('History');
            store.addLoginRecord(acc.id, 'login', 'test');
            const history = store.getAccountLoginHistory(acc.id, 10);
            assert.ok(history.length >= 1);
            assert.strictEqual(history[0].action, 'login');
        });
    });
});
