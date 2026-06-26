const { canSend } = require('./rate-limiter');

class RotationService {
    /**
     * 初始化轮换状态
     */
    initialize(rotationQueue) {
        if (!rotationQueue || rotationQueue.length === 0) {
            return null;
        }

        return {
            queue: rotationQueue,
            index: { value: 0 },
            exhaustedIds: new Set(),
        };
    }

    /**
     * 获取下一个可用账号
     */
    getNextAccount(state, exhaustedIds = null) {
        const ids = exhaustedIds || state.exhaustedIds;
        const queue = state.queue;

        if (!queue || queue.length === 0) return null;

        let attempts = 0;
        while (attempts < queue.length) {
            const index = state.index.value % queue.length;
            const account = queue[index];
            state.index.value = index + 1;
            attempts++;

            if (ids.has(account.id)) continue;

            const check = canSend(account.id);
            if (check.allowed) {
                account.lastCheck = check;
                return account;
            }

            ids.add(account.id);
        }

        return null;
    }

    /**
     * 标记账号已耗尽
     */
    markExhausted(state, accountId) {
        state.exhaustedIds.add(accountId);
    }

    /**
     * 检查是否所有账号都已耗尽
     */
    isAllExhausted(state) {
        return state.exhaustedIds.size >= state.queue.length;
    }

    /**
     * 获取当前账号配额状态
     */
    canSendCurrent(state, accountId) {
        return canSend(accountId);
    }

    /**
     * 获取队列长度
     */
    getQueueLength(state) {
        return state.queue ? state.queue.length : 0;
    }
}

module.exports = RotationService;
