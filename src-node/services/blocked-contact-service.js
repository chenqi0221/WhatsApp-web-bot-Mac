const blockedContactRepo = require('../db/repositories/blocked-contact-repository');
const logger = require('../utils/logger');

class BlockedContactService {
    /**
     * 批量检测目标联系人中的封锁联系人
     * @param {Array} targetItems - 目标联系人列表
     * @param {string} accountId - 当前账号ID
     * @returns {Object} { toSend: [], blocked: [] }
     */
    filterBlocked(targetItems, accountId) {
        const toSend = [];
        const blocked = [];

        for (const item of targetItems) {
            const phone = item.number || item.phone;
            const waId = item.id || item.wa_id;

            const blockedRecord = blockedContactRepo.findByPhoneOrWaId(phone, waId, accountId);

            if (blockedRecord) {
                blocked.push({
                    ...item,
                    skipReason: 'blocked',
                    blockReason: blockedRecord.reason,
                    blockSource: blockedRecord.source,
                    blockedAt: blockedRecord.created_at,
                });
            } else {
                toSend.push(item);
            }
        }

        logger.info(`Blocked filter: ${toSend.length} to send, ${blocked.length} blocked`);
        return { toSend, blocked };
    }

    /**
     * 添加封锁联系人
     */
    addBlocked(data) {
        return blockedContactRepo.create(data);
    }

    /**
     * 移除封锁联系人
     */
    removeBlocked(id) {
        return blockedContactRepo.deleteById(id);
    }

    /**
     * 获取封锁列表
     */
    getBlockedList(accountId, options) {
        return blockedContactRepo.findAll(accountId, options);
    }

    /**
     * 检查是否被封锁
     */
    isBlocked(phone, waId, accountId) {
        return blockedContactRepo.exists(phone, waId, accountId);
    }
}

module.exports = new BlockedContactService();
