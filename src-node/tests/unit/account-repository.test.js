const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert');
const { setupTestDb } = require('../helpers/test-db');

const repoPath = '../../db/repositories/account-repository';

describe('Account Repository', function () {
    let repo;

    beforeEach(function () {
        setupTestDb();
        delete require.cache[require.resolve(repoPath)];
        repo = require(repoPath);
    });

    describe('create()', function () {
        it('should create an account with default values', function () {
            const row = repo.create('acc_1', 'Test Account');
            assert.strictEqual(row.id, 'acc_1');
            assert.strictEqual(row.name, 'Test Account');
            assert.strictEqual(row.level, 'NEW_ACCOUNT');
            assert.strictEqual(row.status, 'offline');
            assert.strictEqual(row.daily_sent, 0);
            assert.ok(row.daily_limit >= 30);
        });

        it('should create an account with phone and level', function () {
            const row = repo.create('acc_2', 'Phone Account', 'MATURE_ACCOUNT', '8613800000000');
            assert.strictEqual(row.phone, '8613800000000');
            assert.strictEqual(row.level, 'MATURE_ACCOUNT');
            assert.ok(row.daily_limit >= 150);
        });

        it('should replace existing account with same id', function () {
            repo.create('acc_3', 'Original');
            const row = repo.create('acc_3', 'Replaced');
            assert.strictEqual(row.name, 'Replaced');
        });
    });

    describe('findById()', function () {
        it('should find an existing account', function () {
            repo.create('acc_find', 'Find Me');
            const row = repo.findById('acc_find');
            assert.ok(row);
            assert.strictEqual(row.name, 'Find Me');
        });

        it('should return undefined for non-existent account', function () {
            const row = repo.findById('acc_nonexistent');
            assert.strictEqual(row, undefined);
        });
    });

    describe('findByPhone()', function () {
        it('should find account by phone number', function () {
            repo.create('acc_phone', 'Phone User', 'NEW_ACCOUNT', '8613911111111');
            const row = repo.findByPhone('8613911111111');
            assert.ok(row);
            assert.strictEqual(row.id, 'acc_phone');
        });

        it('should return undefined for non-existent phone', function () {
            const row = repo.findByPhone('00000000000');
            assert.strictEqual(row, undefined);
        });
    });

    describe('findAll()', function () {
        it('should return all accounts ordered by updated_at DESC', function () {
            repo.create('acc_a', 'Account A');
            repo.create('acc_b', 'Account B');
            const rows = repo.findAll();
            assert.strictEqual(rows.length, 2);
        });

        it('should return empty array when no accounts', function () {
            const rows = repo.findAll();
            assert.deepStrictEqual(rows, []);
        });
    });

    describe('update()', function () {
        it('should update account fields', function () {
            repo.create('acc_up', 'Original');
            const updated = repo.update('acc_up', { name: 'Updated', phone: '8613322222222' });
            assert.strictEqual(updated.name, 'Updated');
            assert.strictEqual(updated.phone, '8613322222222');
        });

        it('should return original when no fields provided', function () {
            repo.create('acc_up_empty', 'No Change');
            const updated = repo.update('acc_up_empty', {});
            assert.strictEqual(updated.name, 'No Change');
        });

        it('should return undefined for non-existent account', function () {
            const updated = repo.update('acc_nonexistent', { name: 'Ghost' });
            assert.strictEqual(updated, undefined);
        });
    });

    describe('updateStatus()', function () {
        it('should update status and last_active', function () {
            repo.create('acc_st', 'Status Test');
            repo.updateStatus('acc_st', 'online');
            const row = repo.findById('acc_st');
            assert.strictEqual(row.status, 'online');
            assert.ok(row.last_active);
        });
    });

    describe('remove()', function () {
        it('should delete an account', function () {
            repo.create('acc_rm', 'To Remove');
            repo.remove('acc_rm');
            const row = repo.findById('acc_rm');
            assert.strictEqual(row, undefined);
        });
    });

    describe('incrementSentCount()', function () {
        it('should increment sent count on success', function () {
            repo.create('acc_sent', 'Sent Test');
            repo.incrementSentCount('acc_sent', true);
            const row = repo.findById('acc_sent');
            assert.strictEqual(row.daily_sent, 1);
            assert.strictEqual(row.total_sent, 1);
        });

        it('should increment failed count on failure', function () {
            repo.create('acc_fail', 'Fail Test');
            repo.incrementSentCount('acc_fail', false);
            const row = repo.findById('acc_fail');
            assert.strictEqual(row.daily_sent, 0);
            assert.strictEqual(row.total_failed, 1);
        });

        it('should reset daily count on new day', function () {
            const db = require('../../db/connection').getDb();
            repo.create('acc_newday', 'New Day');
            db.prepare("UPDATE accounts SET daily_sent = 5, daily_date = date('now', '-1 day') WHERE id = ?").run('acc_newday');
            repo.incrementSentCount('acc_newday', true);
            const row = repo.findById('acc_newday');
            assert.strictEqual(row.daily_sent, 1);
            assert.strictEqual(row.total_sent, 1);
        });

        it('should do nothing for non-existent account', function () {
            assert.doesNotThrow(() => repo.incrementSentCount('acc_ghost', true));
        });
    });

    describe('getDailyStats()', function () {
        it('should return daily stats for existing account', function () {
            repo.create('acc_ds', 'Daily Stats');
            repo.incrementSentCount('acc_ds', true);
            const stats = repo.getDailyStats('acc_ds');
            assert.strictEqual(stats.accountId, 'acc_ds');
            assert.strictEqual(stats.dailySent, 1);
            assert.ok(stats.remaining >= 0);
        });

        it('should reset dailySent to 0 for old date', function () {
            const db = require('../../db/connection').getDb();
            repo.create('acc_old', 'Old Date');
            db.prepare("UPDATE accounts SET daily_sent = 10, daily_date = date('now', '-2 day') WHERE id = ?").run('acc_old');
            const stats = repo.getDailyStats('acc_old');
            assert.strictEqual(stats.dailySent, 0);
            assert.strictEqual(stats.remaining, stats.dailyLimit);
        });

        it('should return null for non-existent account', function () {
            const stats = repo.getDailyStats('acc_ghost');
            assert.strictEqual(stats, null);
        });
    });

    describe('setLevel()', function () {
        it('should update level and daily_limit', function () {
            repo.create('acc_lvl', 'Level Test');
            const updated = repo.setLevel('acc_lvl', 'MATURE_ACCOUNT');
            assert.strictEqual(updated.level, 'MATURE_ACCOUNT');
            assert.ok(updated.daily_limit >= 150);
        });

        it('should default to NEW_ACCOUNT limit for invalid level', function () {
            repo.create('acc_lvl_bad', 'Bad Level');
            const updated = repo.setLevel('acc_lvl_bad', 'UNKNOWN');
            assert.strictEqual(updated.level, 'UNKNOWN');
            assert.strictEqual(updated.daily_limit, 30);
        });
    });

    describe('addLoginHistory() & getLoginHistory()', function () {
        it('should record and retrieve login history', function () {
            repo.create('acc_hist', 'History Test');
            repo.addLoginHistory('acc_hist', 'login', '测试登录');
            const history = repo.getLoginHistory('acc_hist', 10);
            assert.strictEqual(history.length, 1);
            assert.strictEqual(history[0].action, 'login');
            assert.strictEqual(history[0].detail, '测试登录');
        });

        it('should respect limit parameter', function () {
            repo.create('acc_lim', 'Limit Test');
            repo.addLoginHistory('acc_lim', 'login', '1');
            repo.addLoginHistory('acc_lim', 'login', '2');
            repo.addLoginHistory('acc_lim', 'login', '3');
            const history = repo.getLoginHistory('acc_lim', 2);
            assert.strictEqual(history.length, 2);
        });
    });

    describe('searchAccounts()', function () {
        it('should search by name', function () {
            repo.create('acc_s1', 'Alice');
            repo.create('acc_s2', 'Bob');
            const results = repo.searchAccounts('Ali');
            assert.strictEqual(results.length, 1);
            assert.strictEqual(results[0].name, 'Alice');
        });

        it('should search by phone', function () {
            repo.create('acc_s3', 'Charlie', 'NEW_ACCOUNT', '86123456789');
            const results = repo.searchAccounts('12345');
            assert.strictEqual(results.length, 1);
        });

        it('should search by id', function () {
            repo.create('acc_special', 'Special');
            const results = repo.searchAccounts('special');
            assert.ok(results.length >= 1);
        });
    });

    describe('batchDelete()', function () {
        it('should delete multiple accounts', function () {
            repo.create('acc_b1', 'Batch 1');
            repo.create('acc_b2', 'Batch 2');
            const count = repo.batchDelete(['acc_b1', 'acc_b2']);
            assert.strictEqual(count, 2);
            assert.strictEqual(repo.findById('acc_b1'), undefined);
            assert.strictEqual(repo.findById('acc_b2'), undefined);
        });
    });

    describe('resetDailyCounts()', function () {
        it('should reset daily_sent for old dates', function () {
            const db = require('../../db/connection').getDb();
            repo.create('acc_rst', 'Reset Test');
            db.prepare("UPDATE accounts SET daily_sent = 99, daily_date = date('now', '-1 day') WHERE id = ?").run('acc_rst');
            repo.resetDailyCounts();
            const row = repo.findById('acc_rst');
            assert.strictEqual(row.daily_sent, 0);
            assert.strictEqual(row.daily_date, new Date().toISOString().split('T')[0]);
        });
    });
});
