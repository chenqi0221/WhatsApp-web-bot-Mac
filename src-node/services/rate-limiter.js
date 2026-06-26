const { SAFE_LIMITS } = require('../config/rate-limits');
const { findById, incrementSentCount } = require('../db/repositories/account-repository');

const accountStats = new Map();
const accountLevels = new Map();

function syncAccountLevelFromDb(accountId) {
    const id = accountId || 'default';
    if (accountLevels.has(id)) return;
    const account = findById(id);
    if (account && account.level) {
        accountLevels.set(id, normalizeLevel(account.level));
    }
}

function getEffectiveDailyMax(accountId) {
    const id = accountId || 'default';
    syncAccountLevelFromDb(id);
    const level = accountLevels.get(id) || 'NEW_ACCOUNT';
    const limit = getLevelLimit(level);
    const account = findById(id);
    return (account && account.daily_limit) ? account.daily_limit : limit.dailyMax;
}

function normalizeLevel(level) {
    if (!level) return 'NEW_ACCOUNT';
    const upperLevel = String(level).toUpperCase();
    if (upperLevel === 'NEW' || upperLevel === 'NEW_ACCOUNT') return 'NEW_ACCOUNT';
    if (upperLevel === 'ESTABLISHED' || upperLevel === 'ESTABLISHED_ACCOUNT') return 'ESTABLISHED_ACCOUNT';
    if (upperLevel === 'MATURE' || upperLevel === 'MATURE_ACCOUNT') return 'MATURE_ACCOUNT';
    return 'NEW_ACCOUNT';
}

function getLevelLimit(level) {
    const normalized = normalizeLevel(level);
    return SAFE_LIMITS[normalized] || SAFE_LIMITS.NEW_ACCOUNT;
}

function getOrCreateStats(accountId) {
    const id = accountId || 'default';
    if (!accountStats.has(id)) {
        accountStats.set(id, {
            date: new Date().toDateString(),
            sent: 0,
            failed: 0,
            paused: 0,
        });
    }
    return accountStats.get(id);
}

function resetDailyStatsIfNewDay(stats) {
    const today = new Date().toDateString();
    if (stats.date !== today) {
        stats.date = today;
        stats.sent = 0;
        stats.failed = 0;
        stats.paused = 0;
    }
}

function canSend(accountId) {
    const id = accountId || 'default';
    const stats = getOrCreateStats(id);
    resetDailyStatsIfNewDay(stats);
    const dailyMax = getEffectiveDailyMax(id);

    if (stats.sent >= dailyMax) {
        return { allowed: false, reason: 'daily_limit', remaining: 0, dailyMax, sent: stats.sent };
    }

    const remaining = dailyMax - stats.sent;
    return {
        allowed: true,
        remaining,
        dailyMax,
        sent: stats.sent,
    };
}

function recordSend(accountId, success) {
    const id = accountId || 'default';
    const stats = getOrCreateStats(id);
    resetDailyStatsIfNewDay(stats);
    if (success) {
        stats.sent++;
        incrementSentCount(id, true);
    } else {
        stats.failed++;
        incrementSentCount(id, false);
    }
}

function getDailyStats(accountId) {
    const id = accountId || 'default';
    const stats = getOrCreateStats(id);
    resetDailyStatsIfNewDay(stats);
    const dailyMax = getEffectiveDailyMax(id);
    return { date: stats.date, sent: stats.sent, failed: stats.failed, paused: stats.paused, dailyMax };
}

function setAccountLevel(accountId, level) {
    const id = accountId || 'default';
    const normalized = normalizeLevel(level);
    accountLevels.set(id, normalized);
}

function getCurrentLimit(accountId) {
    const id = accountId || 'default';
    const dailyMax = getEffectiveDailyMax(id);
    const level = accountLevels.get(id) || 'NEW_ACCOUNT';
    const limit = getLevelLimit(level);
    return { ...limit, dailyMax };
}

function restoreDayStats(accountId, dailySent, dailyDate) {
    const id = accountId || 'default';
    const today = new Date().toDateString();
    const stats = getOrCreateStats(id);
    if (dailyDate === today && dailySent > 0) {
        stats.sent = dailySent;
        stats.date = today;
    }
}

function getAllStats() {
    const result = {};
    for (const [id, stats] of accountStats) {
        resetDailyStatsIfNewDay(stats);
        const dailyMax = getEffectiveDailyMax(id);
        const level = accountLevels.get(id) || 'NEW_ACCOUNT';
        result[id] = { ...stats, dailyMax, level };
    }
    return result;
}

module.exports = {
    canSend,
    recordSend,
    getDailyStats,
    setAccountLevel,
    getCurrentLimit,
    restoreDayStats,
    getAllStats,
};