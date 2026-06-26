const { runBroadcast, getBroadcastProgress, stopBroadcast } = require('./broadcast');
const { canSend } = require('./rate-limiter');
const { resolveClient } = require('./client-manager');
const dedupService = require('./dedup-service');
const blockedContactService = require('./blocked-contact-service');
const logger = require('../utils/logger');
const { getDb } = require('../db/connection');

let _concurrentTaskIdCounter = 0;

const concurrentTaskMap = new Map();

const TASK_MAX_AGE_MS = 24 * 60 * 60 * 1000;

setInterval(() => {
    const now = Date.now();
    for (const [taskId, task] of concurrentTaskMap.entries()) {
        if (!task.running && task.completedAt && (now - task.completedAt > TASK_MAX_AGE_MS)) {
            concurrentTaskMap.delete(taskId);
        }
    }
}, 60 * 60 * 1000);

function generateTaskId() {
    return `cb_${Date.now().toString(36)}_${++_concurrentTaskIdCounter}`;
}

function createTask(taskId) {
    return {
        taskId,
        running: false,
        startedAt: null,
        completedAt: null,
        totalTargets: 0,
        totalSent: 0,
        totalFailed: 0,
        totalSkipped: 0,
        totalBlocked: 0,
        subTasks: [],
        message: '',
        options: null,
        results: [],
        errors: [],
    };
}

function getTask(taskId) {
    return concurrentTaskMap.get(taskId) || null;
}

function getAllTasks() {
    return Array.from(concurrentTaskMap.values());
}

function getRunningTasks() {
    return Array.from(concurrentTaskMap.values()).filter(t => t.running);
}

function distributeContacts(contacts, accountIds) {
    const distribution = {};
    for (const id of accountIds) {
        distribution[id] = [];
    }

    for (let i = 0; i < contacts.length; i++) {
        const accountIndex = i % accountIds.length;
        const accountId = accountIds[accountIndex];
        distribution[accountId].push(contacts[i]);
    }

    return distribution;
}

function buildAccountQueue(accountIds) {
    const queue = [];
    for (const id of accountIds) {
        const resolved = resolveClient(id);
        if (!resolved || !resolved.client || !resolved.state || resolved.state.status !== 'ready') {
            logger.warn(`[ConcurrentBroadcast] Account ${id} not ready, skipping`);
            continue;
        }
        const check = canSend(id);
        queue.push({
            id,
            client: resolved.client,
            remaining: check.remaining,
            dailyMax: check.dailyMax,
            sent: check.sent,
            allowed: check.allowed,
        });
    }
    return queue;
}

async function runSubTask(task, account, contacts, messages, options, io) {
    const subTaskId = `${task.taskId}_${account.id}`;
    const subTask = {
        accountId: account.id,
        subTaskId,
        running: true,
        total: contacts.length,
        sent: 0,
        failed: 0,
        skipped: 0,
        blocked: 0,
        results: [],
        startTime: Date.now(),
        endTime: null,
    };
    task.subTasks.push(subTask);

    if (io) {
        io.emit('concurrent-subtask-start', {
            taskId: task.taskId,
            accountId: account.id,
            total: contacts.length,
        });
    }

    // 启动实时进度轮询
    const progressInterval = setInterval(() => {
        if (!subTask.running) {
            clearInterval(progressInterval);
            return;
        }
        const progress = getBroadcastProgress(subTaskId);
        if (progress && progress.results) {
            subTask.sent = progress.results.filter(r => r.status === 'success').length;
            subTask.failed = progress.results.filter(r => r.status === 'failed').length;
            subTask.skipped = (progress.blockedCount || 0);
            subTask.blocked = (progress.blockedCount || 0);
        }
        updateTaskProgress(task, io);
    }, 1000);

    try {
        const result = await runBroadcast(
            account.client,
            {
                targetItems: contacts,
                messages,
                interval: options.interval,
                randomInterval: options.randomInterval,
                randomizeMsg: options.randomizeMsg,
                lengthRandomize: options.lengthRandomize,
                simulateTyping: options.simulateTyping,
                simulateMouse: options.simulateMouse,
                respectHours: options.respectHours,
                randomPause: options.randomPause,
                personalize: options.personalize,
                clientId: subTaskId,
                skippedItems: [],
                broadcastId: options.broadcastId,
                accountId: account.id,
                rotationQueue: null,
            },
            io,
        );

        subTask.running = false;
        subTask.endTime = Date.now();
        clearInterval(progressInterval);

        const progress = getBroadcastProgress(subTaskId);
        if (progress && progress.results) {
            subTask.results = progress.results;
            subTask.sent = progress.results.filter(r => r.status === 'success').length;
            subTask.failed = progress.results.filter(r => r.status === 'failed').length;
            subTask.skipped = (progress.blockedCount || 0);
            subTask.blocked = (progress.blockedCount || 0);
        }

        if (io) {
            io.emit('concurrent-subtask-end', {
                taskId: task.taskId,
                accountId: account.id,
                success: result.success,
                sent: subTask.sent,
                failed: subTask.failed,
                duration: subTask.endTime - subTask.startTime,
            });
        }

        return { success: true, subTask };
    } catch (e) {
        logger.error(`[ConcurrentBroadcast] SubTask ${subTaskId} error: ${e.message}`);
        subTask.running = false;
        subTask.endTime = Date.now();
        subTask.error = e.message;
        clearInterval(progressInterval);

        if (io) {
            io.emit('concurrent-subtask-error', {
                taskId: task.taskId,
                accountId: account.id,
                error: e.message,
            });
        }

        return { success: false, error: e.message, subTask };
    }
}

async function runConcurrentBroadcast(options, io) {
    const {
        targetItems,
        messages,
        accountIds,
        interval = 10000,
        randomInterval = true,
        randomizeMsg = true,
        lengthRandomize = true,
        simulateTyping = false,
        simulateMouse = false,
        respectHours = true,
        randomPause = true,
        personalize = false,
        broadcastId = null,
    } = options;

    const taskId = generateTaskId();
    const task = createTask(taskId);
    task.running = true;
    task.startedAt = Date.now();
    task.message = messages[0] || '';
    task.options = options;
    concurrentTaskMap.set(taskId, task);

    logger.info(`[ConcurrentBroadcast] Starting task=${taskId}, accounts=${accountIds?.length}, targets=${targetItems?.length}`);

    const accountQueue = buildAccountQueue(accountIds);
    if (accountQueue.length === 0) {
        task.running = false;
        task.completedAt = Date.now();
        task.error = '没有可用的在线账号';
        if (io) {
            io.emit('concurrent-error', { taskId, error: task.error });
        }
        return { success: false, taskId, error: task.error };
    }

    const validAccountIds = accountQueue.map(a => a.id);

    const filteredContacts = targetItems.filter(c => {
        const phone = c.number || c.phone;
        return phone && phone.length > 5;
    });

    if (filteredContacts.length === 0) {
        task.running = false;
        task.completedAt = Date.now();
        task.error = '没有有效的联系人';
        if (io) {
            io.emit('concurrent-error', { taskId, error: task.error });
        }
        return { success: false, taskId, error: task.error };
    }

    const distribution = distributeContacts(filteredContacts, validAccountIds);

    let totalTargets = 0;
    for (const [id, list] of Object.entries(distribution)) {
        totalTargets += list.length;
        logger.info(`[ConcurrentBroadcast] Task=${taskId}, Account=${id}, assigned=${list.length}`);
    }
    task.totalTargets = totalTargets;

    if (io) {
        io.emit('concurrent-start', {
            taskId,
            totalTargets,
            accountCount: validAccountIds.length,
            distribution: validAccountIds.map(id => ({ accountId: id, count: distribution[id].length })),
        });
    }

    const subTaskPromises = [];
    for (const account of accountQueue) {
        const contacts = distribution[account.id];
        if (!contacts || contacts.length === 0) {
            logger.info(`[ConcurrentBroadcast] Account ${account.id} has no contacts, skipping`);
            continue;
        }

        const promise = runSubTask(task, account, contacts, messages, options, io).then(result => {
            if (result.subTask) {
                task.totalSent += result.subTask.sent;
                task.totalFailed += result.subTask.failed;
                task.totalSkipped += result.subTask.skipped;
                task.totalBlocked += result.subTask.blocked;
                if (result.subTask.results) {
                    task.results.push(...result.subTask.results);
                }
            }
            updateTaskProgress(task, io);
            return result;
        });

        subTaskPromises.push(promise);
    }

    await Promise.all(subTaskPromises);

    task.running = false;
    task.completedAt = Date.now();

    const failedContacts = task.results
        .filter(r => r.status === 'failed')
        .map(r => ({
            name: r.name,
            number: r.number,
            error: r.error,
        }));

    task.errors = failedContacts;

    if (io) {
        io.emit('concurrent-complete', {
            taskId,
            totalTargets: task.totalTargets,
            totalSent: task.totalSent,
            totalFailed: task.totalFailed,
            totalSkipped: task.totalSkipped,
            totalBlocked: task.totalBlocked,
            duration: task.completedAt - task.startedAt,
            errors: failedContacts.slice(0, 50),
        });
    }

    logger.info(`[ConcurrentBroadcast] Task=${taskId} completed. sent=${task.totalSent}, failed=${task.totalFailed}, skipped=${task.totalSkipped}, duration=${task.completedAt - task.startedAt}ms`);

    if (broadcastId) {
        try {
            const db = getDb();
            const updateStmt = db.prepare(`
                UPDATE broadcast_records
                SET status = ?, sent_count = ?, failed_count = ?, completed_at = datetime('now')
                WHERE id = ?
            `);
            updateStmt.run('completed', task.totalSent, task.totalFailed, broadcastId);
        } catch (e) {
            logger.error(`[ConcurrentBroadcast] Failed to update broadcast record: ${e.message}`);
        }
    }

    return {
        success: true,
        taskId,
        totalTargets: task.totalTargets,
        totalSent: task.totalSent,
        totalFailed: task.totalFailed,
        totalSkipped: task.totalSkipped,
        totalBlocked: task.totalBlocked,
        duration: task.completedAt - task.startedAt,
    };
}

function updateTaskProgress(task, io) {
    if (!io) return;
    const activeSubTasks = task.subTasks.filter(st => st.running);
    const completedSubTasks = task.subTasks.filter(st => !st.running);

    io.emit('concurrent-progress', {
        taskId: task.taskId,
        running: task.running,
        totalTargets: task.totalTargets,
        totalSent: task.totalSent,
        totalFailed: task.totalFailed,
        totalSkipped: task.totalSkipped,
        totalBlocked: task.totalBlocked,
        subTasks: task.subTasks.map(st => ({
            accountId: st.accountId,
            running: st.running,
            total: st.total,
            sent: st.sent,
            failed: st.failed,
            skipped: st.skipped,
        })),
        completedAccounts: completedSubTasks.map(st => st.accountId),
    });
}

function stopConcurrentBroadcast(taskId) {
    const task = concurrentTaskMap.get(taskId);
    if (!task) return false;

    task.running = false;
    for (const subTask of task.subTasks) {
        if (subTask.running) {
            stopBroadcast(subTask.subTaskId);
            subTask.running = false;
        }
    }

    task.completedAt = Date.now();
    logger.info(`[ConcurrentBroadcast] Task=${taskId} stopped by user`);
    return true;
}

function getTaskStatus(taskId) {
    const task = concurrentTaskMap.get(taskId);
    if (!task) return null;

    return {
        taskId: task.taskId,
        running: task.running,
        totalTargets: task.totalTargets,
        totalSent: task.totalSent,
        totalFailed: task.totalFailed,
        totalSkipped: task.totalSkipped,
        totalBlocked: task.totalBlocked,
        startedAt: task.startedAt,
        completedAt: task.completedAt,
        subTasks: task.subTasks.map(st => ({
            accountId: st.accountId,
            running: st.running,
            total: st.total,
            sent: st.sent,
            failed: st.failed,
            skipped: st.skipped,
            error: st.error || null,
        })),
        results: task.results.slice(-500),
    };
}

function getLatestRunningTask() {
    const tasks = Array.from(concurrentTaskMap.values())
        .filter(t => t.running)
        .sort((a, b) => b.startedAt - a.startedAt);
    return tasks[0] || null;
}

function retryFailedContacts(taskId, io) {
    const task = concurrentTaskMap.get(taskId);
    if (!task) return { success: false, error: '任务不存在' };

    const failedResults = task.results.filter(r => r.status === 'failed');
    if (failedResults.length === 0) {
        return { success: false, error: '没有失败的联系人需要重试' };
    }

    const availableAccounts = task.subTasks
        .filter(st => !st.error)
        .map(st => st.accountId);

    if (availableAccounts.length === 0) {
        return { success: false, error: '没有可用的账号进行重试' };
    }

    const failedContacts = failedResults.map(r => ({
        name: r.name,
        number: r.number,
        id: r.number ? r.number + '@c.us' : null,
    }));

    logger.info(`[ConcurrentBroadcast] Retrying ${failedContacts.length} failed contacts for task=${taskId}`);

    runConcurrentBroadcast(
        {
            ...task.options,
            targetItems: failedContacts,
            accountIds: availableAccounts,
            broadcastId: task.options.broadcastId,
        },
        io,
    );

    return { success: true, message: `已启动重试，${failedContacts.length} 位联系人` };
}

module.exports = {
    runConcurrentBroadcast,
    stopConcurrentBroadcast,
    getTaskStatus,
    getAllTasks,
    getRunningTasks,
    getLatestRunningTask,
    retryFailedContacts,
};
