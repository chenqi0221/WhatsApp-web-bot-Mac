# 测试策略

## 测试金字塔

```
        ╱  E2E  ╲         Playwright — 真实浏览器测试
       ╱──────────╲        tests/e2e/smoke.spec.ts
      ╱  集成测试   ╲       Supertest — API 端到端
     ╱──────────────╲      src-node/tests/integration/api.test.js
    ╱    单元测试     ╲     Jest/Vitest — 纯函数
   ╱──────────────────╲    未覆盖（待添加）
```

## 分层测试一览

| 层级 | 工具 | 目录 | 覆盖范围 | 执行命令 |
|------|------|------|---------|---------|
| E2E | Playwright | `tests/e2e/` | 前端页面加载、UI交互 | `npx playwright test` |
| 集成 | Supertest + Node.js | `src-node/tests/integration/` | API 端点、错误处理、数据库 | `cd src-node && npm test` |
| 单元 | — | `src-node/tests/unit/` | 工具函数、业务逻辑 | 待添加 |

## 集成测试（现有）

位于 `src-node/tests/integration/api.test.js`，使用 [Supertest](https://github.com/ladjs/supertest) 框架。

### 测试用例

| 端点 | 测试内容 |
|------|---------|
| `GET /api/health` | 健康检查返回 200 + 正确字段 |
| `GET /api/health/db` | 数据库连接检查 |
| `GET /nonexistent` | 404 返回统一错误格式 |
| `POST /api/status` | 参数验证 |
| Rate Limit | 超过限制返回 429 |

### 添加新测试

```javascript
const request = require('supertest');

// 在 api.test.js 中添加
describe('GET /api/你的端点', () => {
    it('应该返回预期数据', async () => {
        const res = await request(app).get('/api/你的端点');
        assert.strictEqual(res.status, 200);
        assert.strictEqual(res.body.success, true);
    });
});
```

## E2E 测试（现有）

位于 `tests/e2e/smoke.spec.ts`，使用 Playwright。

### 冒烟测试用例

| 场景 | 检查点 |
|------|--------|
| 首页加载 | 页面内容不为空 |
| 连接状态 | 能看到连接区域 |
| 导航菜单 | 能看到侧边栏导航 |
| 聊天列表 | 路由切换到聊天页面 |

### 添加新 E2E 测试

```typescript
import { test, expect } from '@playwright/test';

test('我的测试', async ({ page }) => {
    await page.goto('http://localhost:1420');
    await expect(page.locator('.my-element')).toBeVisible();
});
```

## 当前覆盖率与目标

| 指标 | 当前 | 目标 |
|------|------|------|
| API 端点覆盖 | ~20% | 80% |
| 错误路径覆盖 | 5个场景 | 每个端点 >3个 |
| E2E 冒烟 | 基础页面 | 核心用户流程 |
| 单元测试 | 0% | 工具函数 100% |

## 测试原则

1. **先测边界**：先写错误路径测试（404、500、参数错误）
2. **真实数据**：测试用真实数据库连接，不使用 mock
3. **独立隔离**：每个测试套件独立，可单独运行
4. **CI 集成**：所有测试在 CI 中自动运行（已配置 GitHub Actions）
5. **失败即阻止**：测试不通过不允许合并 PR