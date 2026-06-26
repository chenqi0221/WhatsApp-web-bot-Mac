# TypeScript 迁移指南

## 当前状态
- 前端: TypeScript (Vue 3)
- 后端: JavaScript (CommonJS, Node.js)
- Python 后端: Python 3

## 迁移策略: 渐进式

### 阶段 1: 基础设施 (1-2天)
1. 添加 tsconfig.json 到 src-node/
2. 添加 typescript 和 @types/node 到 devDependencies
3. 设置 "allowJs": true 允许 JS/TS 混用
4. 添加 "tsc --noEmit" 到 lint 脚本

### 阶段 2: 核心模块 (逐步)
按优先级迁移以下文件:
1. utils/logger.js → logger.ts
2. middleware/error-handler.js → error-handler.ts
3. middleware/validator.js → validator.ts
4. middleware/metrics.js → metrics.ts
5. services/client-manager.js → client-manager.ts
6. services/broadcast.js → broadcast.ts
7. config/default.js → config.ts

### 阶段 3: 路由 (逐步)
按使用频率:
1. routes/health.js → health.ts
2. routes/accounts.js → accounts.ts
3. routes/contacts.js → contacts.ts

### 阶段 4: 清理
1. 删除 JS 源文件
2. 更新 package.json main 字段
3. 更新构建脚本

## tsconfig.json 模板
```json
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "commonjs",
    "lib": ["ES2020"],
    "outDir": "./dist",
    "rootDir": ".",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "allowJs": true,
    "checkJs": false,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  },
  "include": ["**/*.ts"],
  "exclude": ["node_modules", "dist"]
}
```

## 注意事项
- better-sqlite3 的 TS 类型用 @types/better-sqlite3
- whatsapp-web.js 自带类型定义
- Express 类型依赖 @types/express
- Socket.IO 类型依赖 socket.io 自带