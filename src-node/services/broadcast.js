const { canSend, recordSend, getCurrentLimit } = require('./rate-limiter');
const dedupService = require('./dedup-service');
const blockedContactService = require('./blocked-contact-service');
const logger = require('../utils/logger');
const MessageService = require('./message-service');
const ProgressService = require('./progress-service');
const ScheduleService = require('./schedule-service');
const RotationService = require('./rotation-service');

let _runIdCounter = 0;

const sessionSentContacts = new Set();

const messageService = new MessageService();
const scheduleService = new ScheduleService();
const rotationService = new RotationService();

let progressService = new ProgressService(null);

function getProgressService(io) {
    if (io && !progressService.io) {
        progressService.io = io;
    }
    return progressService;
}

function markContactSent(number) {
    if (number) sessionSentContacts.add(number.replace(/[^0-9]/g, ''));
}

function isContactSent(number) {
    return sessionSentContacts.has(number.replace(/[^0-9]/g, ''));
}

function getSessionSentContacts() {
    return new Set(sessionSentContacts);
}

function clearSessionSentContacts() {
    sessionSentContacts.clear();
}

function getBroadcastProgress(clientId = 'default') {
    return progressService.getProgress(clientId);
}

function stopBroadcast(clientId = 'default') {
    progressService.stopBroadcast(clientId);
}

function calculateInterval(baseInterval, randomInterval, limit) {
    return scheduleService.calculateInterval(baseInterval, randomInterval, limit);
}

class BroadcastService {
    constructor(io) {
        this.io = io;
        this.progressService = getProgressService(io);
    }

    async runBroadcast(client, options) {
        const {
            targetItems,
            interval = 10000,
            randomInterval = true,
            randomizeMsg = true,
            lengthRandomize = true,
            simulateTyping = false,
            simulateMouse = false,
            respectHours = true,
            randomPause = true,
            personalize = false,
            clientId = 'default',
            skippedItems = [],
            broadcastId = null,
            accountId = null,
            rotationQueue = null,
        } = options;
        let { messages } = options;

        logger.info(`[BroadcastService] Starting for client=${clientId}, targets=${(targetItems || []).length}, msgs=${(messages || []).length}`);

        const runId = ++_runIdCounter;
        const progress = this.progressService.getProgress(clientId);
        progress._runId = runId;

        if (progress.running) {
            throw new Error('Broadcast already running');
        }

        messages = (messages || []).filter(m => typeof m === 'string' && m.trim());
        if (messages.length === 0) {
            progress.running = false;
            throw new Error('没有有效的消息内容');
        }

        const useRotation = !!(rotationQueue && rotationQueue.length > 0);
        const rotationState = useRotation ? rotationService.initialize(rotationQueue) : null;

        let defaultLimit;
        if (!useRotation) {
            defaultLimit = getCurrentLimit(accountId || clientId);
        }

        const { toSend: afterBlockFilter, blocked } = blockedContactService.filterBlocked(targetItems, accountId || clientId);

        this.progressService.initProgress(clientId, {
            total: afterBlockFilter.length,
            message: messages[0],
            interval,
            rotationMode: useRotation,
            rotationQueue: rotationQueue || [],
            dailySent: 0,
            dailyLimit: useRotation ? 0 : (defaultLimit ? defaultLimit.dailyMax : 0),
            remaining: useRotation ? 0 : (defaultLimit ? defaultLimit.dailyMax : 0),
            blockedCount: blocked.length,
        });

        logger.info(`Broadcast started: client=${clientId}, total=${afterBlockFilter.length}, blocked=${blocked.length}, rotation=${useRotation}`);

        this._recordSkippedContacts(broadcastId, accountId, blocked, skippedItems);

        let currentClient = client;
        let currentClientId = clientId;
        let currentAccountId = accountId || clientId;
        let messageCount = 0;
        let batchCount = 0;

        if (useRotation) {
            const firstAccount = rotationService.getNextAccount(rotationState);
            if (!firstAccount) {
                this.progressService.finishBroadcast(clientId);
                return { success: false, reason: 'no_rotation_accounts_available' };
            }
            currentClient = firstAccount.client;
            currentClientId = firstAccount.id;
            currentAccountId = firstAccount.id;
            this.progressService.updateRotationAccount(clientId, firstAccount);
            this.progressService.emitRotationSwitch(clientId, firstAccount);
        }

        for (const item of afterBlockFilter) {
            if (!this._ensureRunning(clientId, runId)) break;

            this.progressService.updateCurrentTarget(clientId, {
                name: item.name,
                number: item.number,
                index: this.progressService.getProgress(clientId).current + 1,
                total: afterBlockFilter.length,
                status: 'sending',
                currentAccountId,
            });

            const quotaResult = await this._checkQuota(useRotation, rotationState, currentAccountId, clientId);
            if (!quotaResult.allowed) {
                this._handleQuotaExceeded(quotaResult, clientId);
                break;
            }

            if (quotaResult.newAccount) {
                currentClient = quotaResult.newAccount.client;
                currentClientId = quotaResult.newAccount.id;
                currentAccountId = quotaResult.newAccount.id;
                this.progressService.updateRotationAccount(clientId, quotaResult.newAccount);
                this.progressService.emitRotationSwitch(clientId, quotaResult.newAccount, quotaResult.previousAccountId);
            }

            if (respectHours) {
                await this._waitForAllowedTime(clientId);
            }

            const limit = getCurrentLimit(currentAccountId);

            if (randomPause && messageCount > 0 && messageCount % limit.batchSize === 0) {
                batchCount++;
                await this._batchPause(clientId, batchCount, limit);
            }

            try {
                const result = await messageService.sendMessage(currentClient, item, messages, {
                    randomizeMsg,
                    lengthRandomize,
                    simulateTyping,
                    simulateMouse,
                    personalize,
                });

                if (result && result.finalMessage) {
                    this.progressService.updateMessage(clientId, result.finalMessage);
                }

                recordSend(currentAccountId, true);
                messageCount++;
                markContactSent(item.number);

                if (broadcastId && currentAccountId) {
                    dedupService.recordSent(broadcastId, currentAccountId, item);
                }

                this.progressService.recordResult(clientId, {
                    name: item.name,
                    number: item.number,
                    accountId: currentAccountId,
                    status: 'success',
                    message: result.finalMessage,
                });

                const stats = canSend(currentAccountId);
                this.progressService.updateQuota(clientId, stats);
            } catch (e) {
                logger.error(`[BroadcastService] Failed to send: ${e.message}`);
                recordSend(currentAccountId, false);

                if (broadcastId && currentAccountId) {
                    dedupService.recordFailed(broadcastId, currentAccountId, item, e.message);
                }

                this.progressService.recordResult(clientId, {
                    name: item.name,
                    number: item.number,
                    accountId: currentAccountId,
                    status: 'failed',
                    error: e.message,
                });

                const recoveryResult = await this._handleFailureQuota(useRotation, rotationState, currentAccountId, clientId);
                if (!recoveryResult.allowed) {
                    this._handleQuotaExceeded(recoveryResult, clientId);
                    break;
                }
                if (recoveryResult.newAccount) {
                    currentClient = recoveryResult.newAccount.client;
                    currentClientId = recoveryResult.newAccount.id;
                    currentAccountId = recoveryResult.newAccount.id;
                    this.progressService.updateRotationAccount(clientId, recoveryResult.newAccount);
                    this.progressService.emitRotationSwitch(clientId, recoveryResult.newAccount, recoveryResult.previousAccountId, 'after_failure');
                }
            }

            if (!this._ensureRunning(clientId, runId)) break;

            const { interval: actualInterval, breakTime } = scheduleService.calculateInterval(
                interval,
                randomInterval,
                limit,
            );
            this.progressService.getProgress(clientId).effectiveInterval = actualInterval;

            if (breakTime > 0) {
                await new Promise((r) => setTimeout(r, breakTime));
            }
            await new Promise((r) => setTimeout(r, Math.floor(actualInterval)));
        }

        if (!this._ensureRunning(clientId, runId)) {
            logger.warn(`[BroadcastService] runId mismatch, new broadcast already started`);
            return { success: false, reason: 'superseded', progress: this.progressService.getProgress(clientId) };
        }

        this.progressService.finishBroadcast(clientId);
        logger.info(`Broadcast finished for client ${clientId}: success=${messageCount}/${this.progressService.getProgress(clientId).total}`);

        this._autoSyncToCloud();

        return {
            success: true,
            progress: this.progressService.getProgress(clientId),
            dailyStats: { sent: messageCount },
            blockedCount: this.progressService.getProgress(clientId).blockedCount || 0,
            rotationExhausted: useRotation ? rotationState.exhaustedIds.size >= (rotationQueue?.length || 0) : false,
            exhaustedAccounts: useRotation ? Array.from(rotationState.exhaustedIds) : [],
        };
    }

    _recordSkippedContacts(broadcastId, accountId, blocked, skippedItems) {
        if (!broadcastId || !accountId) return;

        if (blocked.length > 0) {
            dedupService.recordSkippedBatch(broadcastId, accountId, blocked);
            this.progressService.emitSkipped(blocked);
        }

        if (skippedItems.length > 0) {
            dedupService.recordSkippedBatch(broadcastId, accountId, skippedItems);
            this.progressService.emitSkipped(skippedItems);
        }
    }

    _ensureRunning(clientId, runId) {
        const progress = this.progressService.getProgress(clientId);
        return progress.running && progress._runId === runId;
    }

    async _checkQuota(useRotation, rotationState, currentAccountId, clientId) {
        if (useRotation) {
            const check = rotationService.canSendCurrent(rotationState, currentAccountId);
            if (!check.allowed) {
                rotationService.markExhausted(rotationState, currentAccountId);
                const previousAccountId = currentAccountId;
                const nextAccount = rotationService.getNextAccount(rotationState);
                if (!nextAccount) {
                    return { allowed: false, reason: 'rotation_exhausted' };
                }
                return { allowed: true, newAccount: nextAccount, previousAccountId };
            }
            return { allowed: true };
        }

        const sendCheck = canSend(currentAccountId);
        if (!sendCheck.allowed) {
            this.progressService.markDailyLimitReached(clientId);
            return { allowed: false, reason: 'daily_limit_reached', dailyMax: sendCheck.dailyMax };
        }

        this.progressService.updateQuota(clientId, sendCheck);

        if (sendCheck.remaining <= 5 && sendCheck.remaining > 0) {
            this.progressService.emitStatus(clientId, {
                type: 'approaching_limit',
                message: `警告：仅剩 ${sendCheck.remaining} 条配额，即将达到每日上限`,
                remaining: sendCheck.remaining,
                dailyMax: sendCheck.dailyMax,
            });
        }

        return { allowed: true };
    }

    async _handleFailureQuota(useRotation, rotationState, currentAccountId, clientId) {
        const postFailureCheck = canSend(currentAccountId);
        if (postFailureCheck.allowed) {
            return { allowed: true };
        }

        if (useRotation) {
            rotationService.markExhausted(rotationState, currentAccountId);
            const previousAccountId = currentAccountId;
            const nextAccount = rotationService.getNextAccount(rotationState);
            if (!nextAccount) {
                return { allowed: false, reason: 'rotation_exhausted' };
            }
            return { allowed: true, newAccount: nextAccount, previousAccountId };
        }

        this.progressService.markDailyLimitReached(clientId);
        return { allowed: false, reason: 'daily_limit_reached', dailyMax: postFailureCheck.dailyMax };
    }

    _handleQuotaExceeded(result, clientId) {
        if (result.reason === 'rotation_exhausted') {
            logger.info('Broadcast: all rotation accounts exhausted');
            this.progressService.emitStatus(clientId, {
                type: 'rotation_exhausted',
                message: '所有轮动账号的配额都已用完',
            });
        } else {
            logger.info(`Broadcast daily limit reached`);
            this.progressService.emitStatus(clientId, {
                type: 'daily_limit_reached',
                message: `今日发送已达上限(${result.dailyMax}条)`,
            });
        }
    }

    async _waitForAllowedTime(clientId) {
        if (scheduleService.isAllowedTime()) return;

        const waitTime = scheduleService.calculateWaitTime();
        const resumeTime = scheduleService.getResumeTime();

        this.progressService.emitStatus(clientId, {
            type: 'outside_hours',
            message: `当前不在发送时段（9:00-22:00），将在 ${resumeTime.toLocaleTimeString('zh-CN')} 自动恢复`,
            resumeTime: resumeTime.toISOString(),
            waitMinutes: Math.round(waitTime / 60000),
        });

        await new Promise((r) => setTimeout(r, waitTime));
    }

    async _batchPause(clientId, batchCount, limit) {
        const batchPauseTime = scheduleService.calculateBatchPause(limit);
        this.progressService.emitStatus(clientId, {
            type: 'batch_pause',
            batchCount,
            pauseSeconds: Math.round(batchPauseTime / 1000),
        });
        await new Promise((r) => setTimeout(r, batchPauseTime));
    }

    _autoSyncToCloud() {
        try {
            const cloudSyncService = require('./cloud-sync-service');
            if (cloudSyncService.syncEnabled && !cloudSyncService.syncInProgress) {
                cloudSyncService.pushToCloud().then(result => {
                    if (result.success) {
                        logger.info(`Auto cloud sync: pushed ${result.count} contacts`);
                        if (this.io) {
                            this.io.emit('cloud-sync-status', {
                                type: 'auto_synced',
                                message: `已自动同步 ${result.count} 位联系人到云端`,
                                count: result.count,
                            });
                        }
                    }
                }).catch(e => {
                    logger.error('Auto cloud sync error:', e.message);
                });
            }
        } catch (e) {
            logger.error('Auto cloud sync init error:', e.message);
        }
    }
}

async function runBroadcast(client, options, io) {
    const service = new BroadcastService(io);
    return service.runBroadcast(client, options);
}

module.exports = {
    getBroadcastProgress,
    stopBroadcast,
    runBroadcast,
    calculateInterval,
    getSessionSentContacts,
    clearSessionSentContacts,
    isContactSent,
};
