const recipientHistoryRepo = require('../db/repositories/recipient-history-repository');
const broadcastDetailRepo = require('../db/repositories/broadcast-detail-repository');
const logger = require('../utils/logger');

class DedupService {
    /**
     * 批量检查去重，返回待发送和已跳过的列表
     * @param {Array} targetItems - 目标联系人列表
     * @returns {Object} { toSend: [], skipped: [] }
     */
    filterDuplicates(targetItems) {
        const toSend = [];
        const skipped = [];

        for (const item of targetItems) {
            const phone = item.number || item.phone;
            const waId = item.id || item.wa_id;

            const history = recipientHistoryRepo.findByPhoneOrWaId(phone, waId);

            if (history) {
                skipped.push({
                    ...item,
                    skipReason: 'already_sent',
                    lastSentAt: history.last_sent_at,
                    lastAccountId: history.last_account_id,
                });
            } else {
                toSend.push(item);
            }
        }

        logger.info(`Dedup check: ${toSend.length} to send, ${skipped.length} skipped`);
        return { toSend, skipped };
    }

    /**
     * 记录发送成功
     * @param {string} broadcastId - 群发任务ID
     * @param {string} accountId - 账号ID
     * @param {Object} recipient - 接收人信息
     */
    recordSent(broadcastId, accountId, recipient) {
        const phone = recipient.number || recipient.phone;
        const waId = recipient.id || recipient.wa_id;
        const now = new Date().toISOString();

        // 记录发送明细
        broadcastDetailRepo.create({
            broadcast_id: broadcastId,
            account_id: accountId,
            recipient_phone: phone,
            recipient_wa_id: waId,
            recipient_name: recipient.name,
            status: 'success',
            message_preview: null,
            sent_at: now,
        });

        // 更新接收人历史
        recipientHistoryRepo.upsert({
            phone,
            wa_id: waId,
            last_sent_at: now,
            last_broadcast_id: broadcastId,
            last_account_id: accountId,
        });

        logger.info(`Recorded sent: ${phone}`);
    }

    /**
     * 记录发送失败
     * @param {string} broadcastId - 群发任务ID
     * @param {string} accountId - 账号ID
     * @param {Object} recipient - 接收人信息
     * @param {string} errorMessage - 错误信息
     */
    recordFailed(broadcastId, accountId, recipient, errorMessage) {
        const phone = recipient.number || recipient.phone;
        const waId = recipient.id || recipient.wa_id;

        broadcastDetailRepo.create({
            broadcast_id: broadcastId,
            account_id: accountId,
            recipient_phone: phone,
            recipient_wa_id: waId,
            recipient_name: recipient.name,
            status: 'failed',
            error_message: errorMessage,
            sent_at: new Date().toISOString(),
        });

        logger.info(`Recorded failed: ${phone}, error: ${errorMessage}`);
    }

    /**
     * 记录跳过发送
     * @param {string} broadcastId - 群发任务ID
     * @param {string} accountId - 账号ID
     * @param {Object} recipient - 接收人信息
     * @param {string} reason - 跳过原因
     */
    recordSkipped(broadcastId, accountId, recipient, reason = 'already_sent') {
        const phone = recipient.number || recipient.phone;
        const waId = recipient.id || recipient.wa_id;

        broadcastDetailRepo.create({
            broadcast_id: broadcastId,
            account_id: accountId,
            recipient_phone: phone,
            recipient_wa_id: waId,
            recipient_name: recipient.name,
            status: 'skipped',
            skip_reason: reason,
            sent_at: new Date().toISOString(),
        });

        logger.info(`Recorded skipped: ${phone}, reason: ${reason}`);
    }

    /**
     * 批量记录跳过（用于群发前预览）
     * @param {string} broadcastId - 群发任务ID
     * @param {string} accountId - 账号ID
     * @param {Array} skippedItems - 跳过的联系人列表
     */
    recordSkippedBatch(broadcastId, accountId, skippedItems) {
        for (const item of skippedItems) {
            this.recordSkipped(broadcastId, accountId, item, item.skipReason || 'already_sent');
        }
    }

    /**
     * 获取去重统计
     * @returns {Object} 统计信息
     */
    getStats() {
        return recipientHistoryRepo.getStats();
    }
}

module.exports = new DedupService();
