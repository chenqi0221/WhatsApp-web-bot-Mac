# 贡献指南

感谢你对 WhatsApp Bot 项目的关注！本文档将帮助你快速上手开发。

## 环境要求

- **Node.js** >= 18
- **Rust** >= 1.70 (仅 Tauri 桌面开发需要)
- **Chrome/Chromium** (Puppeteer 依赖)
- **Git**

## 本地开发

### 1. 克隆并安装

```bash
git clone <repo-url>
cd WhatsApp-web-bot
npm run install:all
```

### 2. 启动开发环境

```bash
# 后端 (终端1)
npm run dev:backend

# 前端 (终端2)
npm run dev

# 或者桌面模式
npm run tauri:dev
```

### 3. 运行测试

```bash
# Node.js 集成测试
cd src-node && npm test

# 打包检查
npm run build
```

## 项目结构

```
src-node/           # Node.js 后端 — 主要开发区域
src/                # Vue 3 前端 — 桌面界面
src-tauri/          # Rust/Tauri — 桌面壳
tests/e2e/          # Playwright E2E 测试
docs/               # 项目文档
```

## 提交规范

本项目采用 [Conventional Commits](https://www.conventionalcommits.org/) 规范：

```
<type>(<scope>): <description>

[optional body]

[optional footer]
```

### Type 说明

| Type | 说明 |
|------|------|
| `feat` | 新功能 |
| `fix` | Bug 修复 |
| `docs` | 文档变更 |
| `style` | 代码格式（不影响逻辑） |
| `refactor` | 重构 |
| `perf` | 性能优化 |
| `test` | 测试相关 |
| `chore` | 构建/工具变更 |

### 示例

```
feat(broadcast): 添加消息模板随机选择功能
fix(typing): 修复 emoji 输入兼容性问题
docs(readme): 更新快速开始指南
```

## 分支策略

```
main                     # 稳定发布版
├── main-v2              # 当前开发主分支
├── feat/<feature-name>  # 功能分支
└── fix/<bug-name>       # 修复分支
```

工作流程：
1. 从 `main-v2` 创建 feature/fix 分支
2. 开发并自测
3. 提交 PR 到 `main-v2`
4. Code Review 通过后合并

## 代码风格

详见 [docs/CODE_STYLE.md](docs/CODE_STYLE.md)。

核心原则：
- **后端**：CommonJS 模块、使用 `const`/`let`、2空格缩进
- **前端**：TypeScript、Vue 3 Composition API + `<script setup>`
- **提交前**：确保 `npm run build` 通过

## 新建路由

1. 在 `src-node/routes/` 创建路由模块
2. 在 `src-node/api-server.js` 中注册
3. 添加集成测试到 `src-node/tests/integration/`
4. 更新 `docs/openapi.json` API 文档

## 新建数据库迁移

1. 创建 `src-node/migrations/NNN_description.sql`（NNN为递增数字）
2. 包含 `-- UP` 和 `-- DOWN` 两部分
3. 重启后端即自动执行

## 问题反馈

- **Bug 报告**：提交 Issue，附上日志和复现步骤
- **功能建议**：先开 Discussion 讨论
- **安全问题**：见 [SECURITY.md](SECURITY.md)