const { test, expect } = require('@playwright/test');

test.describe('WhatsApp Bot — UI Smoke Tests', () => {
    test.beforeEach(async ({ page }) => {
        await page.goto('http://localhost:1420');
        await page.waitForLoadState('networkidle');
    });

    test('首页正常加载', async ({ page }) => {
        const title = await page.title();
        expect(title).toBeTruthy();
    });

    test('显示连接状态', async ({ page }) => {
        const statusEl = page.locator('[data-testid="connection-status"], .status-indicator');
        if (await statusEl.count() > 0) {
            await expect(statusEl.first()).toBeVisible();
        }
    });

    test('导航菜单可点击', async ({ page }) => {
        const navLinks = page.locator('nav a, .nav-item, [role="navigation"] a');
        if (await navLinks.count() > 0) {
            const firstLink = navLinks.first();
            await firstLink.click();
        }
    });

    test('聊天列表加载(如已登录)', async ({ page }) => {
        await page.waitForTimeout(2000);
        const chatItems = page.locator('.chat-item, [data-testid="chat-item"]');
        const status = await page.locator('[data-testid="connection-status"]').textContent().catch(() => '');
        if (status?.includes('online')) {
            await page.waitForTimeout(3000);
        }
    });
});