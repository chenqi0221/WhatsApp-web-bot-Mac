const { randomizeMessage } = require('./message-randomizer');
const BehaviorSimulationService = require('./behavior-simulation-service');
const logger = require('../utils/logger');

const SEND_MESSAGE_TIMEOUT_MS = 30000;

class MessageService {
    constructor() {
        this.behaviorSimulationService = new BehaviorSimulationService();
    }
    /**
     * 准备消息内容：个性化、随机化
     */
    prepareMessage(rawMessage, item, options) {
        const { personalize = false, randomizeMsg = true, lengthRandomize = true } = options;

        let message = rawMessage;

        if (personalize) {
            message = this._personalizeMessage(message, item);
        }

        if (randomizeMsg) {
            const randomized = randomizeMessage(message, null, lengthRandomize);
            message = randomized.message;
        }

        return message;
    }

    /**
     * 发送单条消息，根据选项选择合适的发送策略
     */
    async sendMessage(client, item, messages, options) {
        const chatId = this._resolveChatId(item);
        const rawMessage = messages[Math.floor(Math.random() * messages.length)];
        const finalMessage = this.prepareMessage(rawMessage, item, options);

        if (options.simulateTyping) {
            return this._sendWithTypingSimulation(client, chatId, finalMessage, options.simulateMouse);
        }

        if (options.simulateMouse) {
            return this._sendWithMouseSimulation(client, chatId, finalMessage);
        }

        return this._sendDirectly(client, chatId, finalMessage);
    }

    /**
     * 解析聊天ID
     */
    _resolveChatId(item) {
        if (item.id && item.id.includes('@')) {
            return item.id;
        }
        if (item.lid) {
            return `${item.lid}@lid`;
        }
        return `${item.number}@c.us`;
    }

    /**
     * 个性化消息：替换 {name} 占位符
     */
    _personalizeMessage(message, item) {
        const name = item.name || item.rawName || '';

        if (name && name !== item.phone && name !== item.chatId?.replace('@c.us', '')) {
            return message.replace(/{name}/g, name);
        }

        let result = message.replace(/\b(Hi|Hello|Hey)\s+{name}/gi, '$1');
        result = result.replace(/{name}/g, '');
        return result.replace(/\s+/g, ' ').trim();
    }

    /**
     * 直接发送消息
     */
    async _sendDirectly(client, chatId, message) {
        const sendPromise = client.sendMessage(chatId, message);
        const timeoutPromise = new Promise((_, reject) => {
            setTimeout(() => reject(new Error(`sendMessage timeout after ${SEND_MESSAGE_TIMEOUT_MS / 1000}s`)), SEND_MESSAGE_TIMEOUT_MS);
        });

        await Promise.race([sendPromise, timeoutPromise]);
        return { chatId, finalMessage: message };
    }

    /**
     * 使用打字模拟发送
     */
    async _sendWithTypingSimulation(client, chatId, message, simulateMouse) {
        try {
            await this.behaviorSimulationService.simulateTyping(client, chatId, message, simulateMouse);
        } catch (e) {
            logger.info('Behavior simulation failed:', { data: e.message });
            await client.sendMessage(chatId, message);
        }
        return { chatId, finalMessage: message };
    }

    /**
     * 使用鼠标模拟发送
     */
    async _sendWithMouseSimulation(client, chatId, message) {
        try {
            await this.behaviorSimulationService.simulateMouse(client, chatId, message);
        } catch (e) {
            logger.info('Mouse simulation failed:', { data: e.message });
        }
        await client.sendMessage(chatId, message);
        return { chatId, finalMessage: message };
    }
}

module.exports = MessageService;
