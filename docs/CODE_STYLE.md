# 代码风格指南

## Node.js 后端 (`src-node/`)

### 模块系统
- 使用 **CommonJS** (`require` / `module.exports`)
- 所有依赖放在文件顶部

### 变量声明
```javascript
// ✅ 正确
const MAX_RETRY = 3;
let retryCount = 0;

// ❌ 错误
var retryCount = 0;
```

### 命名规范
| 类型 | 规范 | 示例 |
|------|------|------|
| 文件名 | kebab-case | `client-manager.js` |
| 函数名 | camelCase | `getClientRef()` |
| 类名 | PascalCase | `AppError`, `BadRequestError` |
| 常量 | UPPER_SNAKE | `MAX_BATCH_SIZE` |

### 箭头函数 vs function
```javascript
// 路由处理：使用 function（需要 res, req 上下文）
router.get('/health', function(req, res) { ... });

// 工具函数：使用箭头函数
const formatDate = (date) => date.toISOString();

// 异步回调：使用 async function
async function startServer() { ... }
```

### 异步处理
```javascript
// ✅ 正确：使用 async/await
const result = await db.prepare('SELECT * FROM accounts').all();

// ✅ 错误处理：try/catch
try {
    await someAsyncOp();
} catch (err) {
    logger.error('操作失败', err.message);
}
```

### 错误处理
- 业务错误抛出 `AppError` 子类
- 不要抛出裸 `Error`
```javascript
// ✅ 正确
throw new BadRequestError('缺少必填参数');

// ❌ 错误
throw new Error('缺少必填参数');
```

## Vue 3 前端 (`src/`)

### 组件风格
- 使用 Composition API + `<script setup>`
- TypeScript 严格模式

### 组件命名
- 文件名：PascalCase (`BroadcastPanel.vue`)
- 导入时使用相同名称

### 状态管理
- 全局状态使用 Pinia Store
- 组件本地状态使用 `ref` / `reactive`

### 样式
- 使用 Element Plus 组件优先
- 自定义样式使用 scoped CSS

## 通用规则

### 缩进与格式
- 2空格缩进（Rust 文件 4空格）
- 无 tab 字符
- LF 换行
- 文件末尾留空行

### 注释
- 不写冗余注释（`// 创建一个数组 const arr = []`）
- 复杂逻辑必须有注释
- 公共函数使用 JSDoc 注释

### 提交前检查

```bash
# 后端：确保能启动
cd src-node && node index.js

# 前端：确保能构建
npm run build
```

### 禁止事项
- ❌ `console.log`（使用 Winston logger）
- ❌ 硬编码配置（使用 config/ 或环境变量）
- ❌ `any` 类型（TypeScript）
- ❌ 未处理的 Promise rejection