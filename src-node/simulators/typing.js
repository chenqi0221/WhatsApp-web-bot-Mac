const logger = require('../utils/logger');

function stripInvisibleChars(text) {
    return text
        .replace(/[\u200B\u200C\u200D\uFEFF]/g, '')
        .replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g, '');
}

async function simulateHumanTyping(page, text, options = {}) {
    if (!page || !text) return;

    const {
        minDelay = 50,
        maxDelay = 200,
        pauseChance = 0.15,
        pauseMin = 300,
        pauseMax = 800,
    } = options;

    const cleanText = stripInvisibleChars(text);
    if (!cleanText) return;

    try {
        await page.evaluate(() => {
            const input =
                document.querySelector(
                    'div[contenteditable="true"][data-tab="1"]',
                ) ||
                document.querySelector('div[contenteditable="true"]') ||
                document.querySelector(
                    '[data-testid="conversation-compose-box-input"]',
                );
            if (input) {
                input.focus();
                input.click();
            }
        });

        await new Promise((r) => setTimeout(r, 100 + Math.random() * 200));
        await page.keyboard.down('Control');
        await page.keyboard.press('a');
        await page.keyboard.up('Control');
        await new Promise((r) => setTimeout(r, 50 + Math.random() * 100));
        await page.keyboard.press('Delete');
        await new Promise((r) => setTimeout(r, 50 + Math.random() * 100));

        const chars = [...cleanText];

        for (let i = 0; i < chars.length; i++) {
            const char = chars[i];

            if (Math.random() < pauseChance && i > 0 && i < chars.length - 1) {
                const pauseTime =
                    pauseMin + Math.random() * (pauseMax - pauseMin);
                await new Promise((r) => setTimeout(r, pauseTime));
            }

            if (char === '\n') {
                await page.keyboard.down('Shift');
                await page.keyboard.press('Enter');
                await page.keyboard.up('Shift');
                await new Promise((r) => setTimeout(r, 30 + Math.random() * 60));
            } else {
                const delay = minDelay + Math.random() * (maxDelay - minDelay);
                await page.keyboard.type(char, { delay });
            }
        }
    } catch (e) {
        logger.error('Error during human typing simulation:', { error: e.message });
    }
}

module.exports = { simulateHumanTyping };
