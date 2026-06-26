# Git 工作流

## 分支模型

```
main         ←── 稳定发布版（受保护，仅 PR 合并）
  └─ main-v2 ←── 当前开发主分支
       ├─ feat/<name>  ←── 新功能分支
       ├─ fix/<name>   ←── Bug 修复分支
       └─ chore/<name> ←── 构建/工具分支
```

## 工作流程

### 1. 创建分支
```bash
git checkout main-v2
git pull
git checkout -b feat/my-feature
```

### 2. 开发 & 提交
```bash
# 写代码...
git add .
git commit -m "feat(broadcast): 添加消息模板预览功能"
```

### 3. 保持同步
```bash
# 定期同步主分支
git fetch origin
git rebase origin/main-v2
```

### 4. 推送 & 创建 PR
```bash
git push origin feat/my-feature
# 在 GitHub 上创建 Pull Request
```

### 5. Code Review & 合并
- 至少 1 人 Review 通过
- CI 全部通过
- 使用 Squash Merge 合并到 main-v2

## Commit Message 规范

格式：`<type>(<scope>): <description>`

### Type 类型
| Type | 说明 | 示例 |
|------|------|------|
| `feat` | 新功能 | `feat(broadcast): 添加模板轮播` |
| `fix` | Bug修复 | `fix(typing): 修复 emoji 不显示` |
| `docs` | 文档 | `docs(readme): 更新安装说明` |
| `style` | 格式 | `style: 统一缩进为2空格` |
| `refactor` | 重构 | `refactor(api): 提取公共错误处理` |
| `test` | 测试 | `test(e2e): 添加群发流程测试` |
| `chore` | 杂项 | `chore(deps): 更新依赖版本` |

### 示例
```
feat(broadcast): 添加消息模板随机选择功能

支持7种随机化策略：
- 问候语轮换
- 长度微调
- 同义词替换
- ...

Closes #42
```

## 分支清理

合并 PR 后：
```bash
# 本地删除
git branch -d feat/my-feature

# 远程删除
git push origin --delete feat/my-feature
```

## 发布流程

1. 将 `main-v2` 合并到 `main`：
   ```bash
   git checkout main
   git merge --ff-only main-v2
   ```
2. 打 tag：
   ```bash
   git tag -a v3.1.0 -m "Release v3.1.0"
   ```
3. 推送：
   ```bash
   git push origin main --tags
   ```

## .gitignore 关注点

以下内容已排除，不要提交：
- `portable/` — 打包产物
- `src-node/.chromium/` — Chromium 二进制
- `src-node/node.exe` — Node.js 可执行文件
- `.env` — 环境变量
- `.wwebjs_auth*/` — WhatsApp 认证数据