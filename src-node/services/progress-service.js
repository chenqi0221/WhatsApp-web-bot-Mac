const logger = require('../utils/logger');

const PROGRESS_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

class ProgressService {
    constructor(io) {
        this.io = io;
        this.progressMap = new Map();
        this._startCleanupTask();
    }

    /**
     * 获取或创建进度对象
     */
    getProgress(clientId = 'default') {
        if (!this.progressMap.has(clientId)) {
            this.progressMap.set(clientId, this._createDefaultProgress());
        }
        return this.progressMap.get(clientId);
    }

    /**
     * 创建默认进度对象
     */
    _createDefaultProgress() {
        return {
            running: false,
            current: 0,
            total: 0,
            results: [],
            message: null,
            currentTarget: null,
            interval: 10000,
            dailySent: 0,
            dailyLimit: 0,
            remaining: 0,
            rotationMode: false,
            currentRotationAccount: null,
            rotationQueue: [],
            dailyLimitReached: false,
        };
    }

    /**
     * 初始化广播进度
     */
    initProgress(clientId, options) {
        const progress = this.getProgress(clientId);

        progress.running = true;
        progress.current = 0;
        progress.total = options.total;
        progress.results = [];
        progress.message = options.message;
        progress.currentTarget = null;
        progress.interval = options.interval;
        progress.rotationMode = options.rotationMode || false;
        progress.rotationQueue = options.rotationQueue || [];
        progress.dailySent = options.dailySent || 0;
        progress.dailyLimit = options.dailyLimit || 0;
        progress.remaining = options.remaining || 0;
        progress.dailyLimitReached = false;
        progress.blockedCount = options.blockedCount || 0;
        progress._lastStoppedAt = null;

        this.emitProgress(clientId);
        return progress;
    }

    /**
     * 更新当前发送目标
     */
    updateCurrentTarget(clientId, target) {
        const progress = this.getProgress(clientId);
        progress.currentTarget = target;
        this.emitCurrent(clientId, target);
    }

    /**
     * 记录发送结果
     */
    recordResult(clientId, result) {
        const progress = this.getProgress(clientId);
        progress.results.push(result);
        progress.current++;

        if (progress.currentTarget) {
            progress.currentTarget.status = result.status;
            if (result.message) {
                progress.currentTarget.message = result.message;
            }
            if (result.error) {
                progress.currentTarget.error = result.error;
            }
        }

        this.emitCurrent(clientId, progress.currentTarget);
        this.emitProgress(clientId);
    }

    /**
     * 更新当前消息
     */
    updateMessage(clientId, message) {
        const progress = this.getProgress(clientId);
        progress.message = message;
    }

    /**
     * 更新配额信息
     */
    updateQuota(clientId, stats) {
        const progress = this.getProgress(clientId);
        progress.dailySent = stats.sent;
        progress.dailyLimit = stats.dailyMax;
        progress.remaining = stats.remaining;
    }

    /**
     * 更新当前轮换账号
     */
    updateRotationAccount(clientId, account) {
        const progress = this.getProgress(clientId);
        progress.currentRotationAccount = { id: account.id, name: account.name };
    }

    /**
     * 标记每日限额已达
     */
    markDailyLimitReached(clientId) {
        const progress = this.getProgress(clientId);
        progress.dailyLimitReached = true;
    }

    /**
     * 增加已完成计数（用于兼容旧逻辑）
     */
    incrementCurrent(clientId) {
        const progress = this.getProgress(clientId);
        progress.current++;
        this.emitProgress(clientId);
    }

    /**
     * 停止广播
     */
    stopBroadcast(clientId = 'default') {
        const progress = this.getProgress(clientId);
        progress.running = false;
        progress.message = null;
        progress.currentTarget = null;
        progress._lastStoppedAt = Date.now();
        this.emitProgress(clientId);
    }

    /**
     * 完成广播
     */
    finishBroadcast(clientId) {
        const progress = this.getProgress(clientId);
        progress.running = false;
        this.emitProgress(clientId);
    }

    /**
     * 发送进度事件
     */
    emitProgress(clientId) {
        if (this.io) {
            const progress = this.getProgress(clientId);
            this.io.emit('broadcast-progress', progress);
        }
    }

    /**
     * 发送当前目标事件
     */
    emitCurrent(clientId, target) {
        if (this.io && target) {
            this.io.emit('broadcast-current', target);
        }
    }

    /**
     * 发送状态事件
     */
    emitStatus(clientId, status) {
        if (this.io) {
            this.io.emit('broadcast-status', status);
        }
    }

    /**
     * 发送跳过联系人事件
     */
    emitSkipped(skippedItems) {
        if (!this.io || !skippedItems || skippedItems.length === 0) return;

        skippedItems.forEach((item) => {
            this.io.emit('broadcast-skipped', {
                name: item.name,
                number: item.number,
                reason: item.skipReason || 'already_sent',
                lastSentAt: item.lastSentAt,
                blockReason: item.blockReason,
            });
        });
    }

    /**
     * 发送轮换切换事件
     */
    emitRotationSwitch(clientId, account, previousAccountId = null, reason = null) {
        if (!this.io || !account) return;

        const payload = {
            accountId: account.id,
            accountName: account.name,
            remaining: account.lastCheck ? account.lastCheck.remaining : account.remaining,
            dailyMax: account.dailyMax,
        };

        if (previousAccountId) {
            payload.previousAccountId = previousAccountId;
        }
        if (reason) {
            payload.reason = reason;
        }

        this.io.emit('broadcast-rotation-switch', payload);
    }

    /**
     * 定期清理过期进度
     */
    _startCleanupTask() {
        const interval = setInterval(() => {
            const now = Date.now();
            for (const [clientId, progress] of this.progressMap.entries()) {
                if (!progress.running &&
                    progress._lastStoppedAt &&
                    (now - progress._lastStoppedAt > PROGRESS_MAX_AGE_MS)) {
                    this.progressMap.delete(clientId);
                    logger.info(`Cleaned up expired progress for ${clientId}`);
                }
            }
        }, CLEANUP_INTERVAL_MS);
        if (interval.unref) interval.unref();
    }
}

module.exports = ProgressService;
