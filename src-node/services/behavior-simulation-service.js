const { simulatePreSendBehavior } = require('../simulators/behavior');
const logger = require('../utils/logger');

class BehaviorSimulationService {
    /**
     * 模拟打字行为并提交发送
     * 包含打开聊天窗口、滚动、输入文本等人类化操作
     */
    async simulateTyping(client, chatId, message, enableMouse = false) {
        try {
            await simulatePreSendBehavior(client, chatId, message, true, enableMouse);
            await this._focusAndSubmitInput(client);
        } catch (e) {
            logger.info('Typing simulation failed:', { data: e.message });
            throw e;
        }
    }

    /**
     * 模拟鼠标行为（打开聊天窗口、移动鼠标、滚动等）
     */
    async simulateMouse(client, chatId, message) {
        try {
            await simulatePreSendBehavior(client, chatId, message, false, true);
        } catch (e) {
            logger.info('Mouse simulation failed:', { data: e.message });
            throw e;
        }
    }

    /**
     * 聚焦输入框并提交（按 Enter）
     */
    async _focusAndSubmitInput(client) {
        if (!client || !client.pupPage) {
            throw new Error('Client or pupPage not available');
        }

        await client.pupPage.evaluate(() => {
            const input =
                document.querySelector('div[contenteditable="true"][data-tab="1"]') ||
                document.querySelector('div[contenteditable="true"]');
            if (input) {
                input.focus();
                input.click();
            }
        });
        await new Promise((r) => setTimeout(r, 100));
        await client.pupPage.keyboard.press('Enter');
        await new Promise((r) => setTimeout(r, 500));
    }
}

module.exports = BehaviorSimulationService;
