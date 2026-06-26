const {
    runConcurrentBroadcast,
    stopConcurrentBroadcast,
    getTaskStatus,
    getLatestRunningTask,
    retryFailedContacts,
} = require('../services/concurrent-broadcast');
const { getImportedContacts } = require('./imported-contacts');
const dedupService = require('../services/dedup-service');
const blockedContactService = require('../services/blocked-contact-service');
const { getDb } = require('../db/connection');
const logger = require('../utils/logger');

function createConcurrentBroadcastRoutes(app, io) {
    app.post('/api/concurrent-broadcast', async (req, res) => {
        const {
            message,
            interval = 10000,
            randomInterval = true,
            randomizeMsg = true,
            lengthRandomize = true,
            simulateTyping = false,
            simulateMouse = false,
            respectHours = true,
            randomPause = true,
            personalize = false,
            targetType = 'imported',
            manualNumbers,
            accountIds = [],
        } = req.body;

        let messages = [];
        if (Array.isArray(message)) {
            messages = message;
        } else if (typeof message === 'string' && message.includes('\n')) {
            messages = message
                .split('\n')
                .map((line) => line.trim())
                .filter((line) => line.length > 0);
        } else if (message) {
            messages = [String(message)];
        }

        messages = messages.filter(m => m && typeof m === 'string' && m.trim());
        if (messages.length === 0) {
            return res.json({ success: false, error: '请至少输入一条消息内容' });
        }

        if (!accountIds || accountIds.length === 0) {
            return res.json({ success: false, error: '请至少选择一个参与并发群发的账号' });
        }

        if (accountIds.length > 10) {
            return res.json({ success: false, error: '并发群发最多支持10个账号' });
        }

        try {
            let targetItems = [];

            if (targetType === 'manual') {
                if (!manualNumbers || manualNumbers.trim().length === 0) {
                    return res.json({ success: false, error: '请输入手机号码' });
                }
                const numbers = manualNumbers
                    .split(/[,\n]/)
                    .map((n) => n.trim())
                    .filter((n) => n.length > 0);
                targetItems = numbers.map((num) => ({
                    id: num.includes('@') ? num : num + '@c.us',
                    name: num,
                    number: num.replace(/[^0-9]/g, ''),
                    lid: null,
                }));
            } else if (targetType === 'imported') {
                const imported = getImportedContacts('default');
                if (!imported || imported.length === 0) {
                    return res.json({ success: false, error: '尚未导入联系人，请先点击「导入联系人」按钮导入 CSV 文件' });
                }
                const withWhatsApp = imported.filter((c) => c.whatsappStatus === 'yes');
                if (withWhatsApp.length === 0) {
                    return res.json({ success: false, error: '导入的联系人中没有检测到 WhatsApp 账号，请先点击「检查 WhatsApp」按钮进行检测' });
                }
                targetItems = withWhatsApp.map((c) => ({
                    id: c.phone.includes('@') ? c.phone : c.phone.replace(/[^0-9]/g, '') + '@c.us',
                    name: c.name || c.phone,
                    number: c.phone.replace(/[^0-9]/g, ''),
                    lid: null,
                }));
                logger.info(`[ConcurrentBroadcast] Imported: ${withWhatsApp.length}/${imported.length} contacts with WhatsApp`);
            } else {
                return res.json({ success: false, error: '并发群发目前仅支持导入的联系人或手动输入号码' });
            }

            if (targetItems.length === 0) {
                return res.json({ success: false, error: '没有可发送的对象' });
            }

            if (targetItems.length > 10000) {
                return res.json({ success: false, error: '联系人数量超过10000条上限，请分批导入' });
            }

            const { toSend: afterDedup, skipped } = dedupService.filterDuplicates(targetItems);
            const { toSend, blocked } = blockedContactService.filterBlocked(afterDedup, accountIds[0]);

            if (toSend.length === 0) {
                let errorMsg = `所有 ${targetItems.length} 位联系人都已发送过消息，无需重复发送`;
                if (blocked.length > 0) {
                    errorMsg = `所有联系人都已被处理（${skipped.length} 位已发送，${blocked.length} 位被封锁）`;
                }
                return res.json({
                    success: false,
                    error: errorMsg,
                    skippedCount: skipped.length,
                    blockedCount: blocked.length,
                });
            }

            const db = getDb();
            const insertStmt = db.prepare(`
                INSERT INTO broadcast_records (account_id, target_count, sent_count, failed_count, skipped_count, status, message_preview, started_at)
                VALUES (?, ?, 0, 0, ?, 'running', ?, datetime('now'))
            `);
            const messagePreview = messages[0]?.substring(0, 100) || '';
            const totalSkipped = (skipped?.length || 0) + (blocked?.length || 0);
            const recordResult = insertStmt.run(accountIds[0], toSend.length, totalSkipped, messagePreview);
            const broadcastId = recordResult.lastInsertRowid;
            logger.info(`[ConcurrentBroadcast] Created broadcast record id=${broadcastId}, accounts=${accountIds.join(',')}, targets=${toSend.length}`);

            res.json({
                success: true,
                message: '并发群发已启动',
                taskId: null,
                targetCount: toSend.length,
                skippedCount: skipped.length,
                blockedCount: blocked.length,
                broadcastId,
                accountCount: accountIds.length,
            });

            runConcurrentBroadcast(
                {
                    targetItems: toSend,
                    messages,
                    accountIds,
                    interval,
                    randomInterval,
                    randomizeMsg,
                    lengthRandomize,
                    simulateTyping,
                    simulateMouse,
                    respectHours,
                    randomPause,
                    personalize,
                    broadcastId,
                },
                io,
            ).then((result) => {
                logger.info(`[ConcurrentBroadcast] Task completed: ${JSON.stringify(result)}`);
            }).catch((e) => {
                logger.error(`[ConcurrentBroadcast] Task error: ${e.message}`);
                if (io) {
                    io.emit('concurrent-error', { broadcastId, error: e.message });
                }
                try {
                    const updateStmt = db.prepare(`
                        UPDATE broadcast_records
                        SET status = ?, completed_at = datetime('now')
                        WHERE id = ?
                    `);
                    updateStmt.run('failed', broadcastId);
                } catch (updateErr) {
                    logger.error(`[ConcurrentBroadcast] Failed to update broadcast record on error: ${updateErr.message}`);
                }
            });
        } catch (e) {
            logger.error('[ConcurrentBroadcast] Route error:', { data: e.message, stack: e.stack });
            res.json({ success: false, error: e.message });
        }
    });

    app.post('/api/concurrent-broadcast/stop', (req, res) => {
        const { taskId } = req.body;
        if (taskId) {
            const stopped = stopConcurrentBroadcast(taskId);
            return res.json({ success: stopped, message: stopped ? '已停止并发群发任务' : '任务不存在或已停止' });
        }

        const latestTask = getLatestRunningTask();
        if (latestTask) {
            const stopped = stopConcurrentBroadcast(latestTask.taskId);
            return res.json({ success: stopped, taskId: latestTask.taskId, message: stopped ? '已停止最近的并发群发任务' : '停止失败' });
        }

        res.json({ success: false, message: '没有正在运行的并发群发任务' });
    });

    app.get('/api/concurrent-broadcast/status', (req, res) => {
        const { taskId } = req.query;
        if (taskId) {
            const status = getTaskStatus(taskId);
            if (!status) {
                return res.json({ success: false, error: '任务不存在' });
            }
            return res.json({ success: true, status });
        }

        const latestTask = getLatestRunningTask();
        if (latestTask) {
            const status = getTaskStatus(latestTask.taskId);
            return res.json({ success: true, status });
        }

        res.json({ success: true, status: null, message: '没有正在运行的并发群发任务' });
    });

    app.post('/api/concurrent-broadcast/retry', (req, res) => {
        const { taskId } = req.body;
        if (!taskId) {
            return res.json({ success: false, error: '请提供任务ID' });
        }
        const result = retryFailedContacts(taskId, io);
        res.json(result);
    });
}

module.exports = { createConcurrentBroadcastRoutes };
