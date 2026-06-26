# ADR-0005: 统一错误处理中间件

## 状态
已采纳 (2026-05)

## 背景
当前各路由各自 `try/catch` 返回错误，格式不统一：
- 有的返回 `{ error: "..." }`
- 有的返回 `{ success: false, message: "..." }`
- 有的直接抛异常被 Express 默认处理

## 决策
引入 Express 全局错误处理中间件 + 自定义 AppError 类。

## 方案

```javascript
// 自定义错误类
class AppError extends Error {
    constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {
        super(message);
        this.statusCode = statusCode;
        this.code = code;
        this.isOperational = true;
    }
}

// 全局错误处理中间件
app.use((err, req, res, next) => {
    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({
        success: false,
        error: {
            code: err.code || 'INTERNAL_ERROR',
            message: err.isOperational ? err.message : '服务器内部错误',
            ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
        }
    });
});
```

## 理由
- 统一 API 响应格式，前端只需处理一种错误结构
- `isOperational` 区分预期错误（404/400）和未知错误（500）
- 开发环境返回 stack trace，生产环境隐藏
- 路由代码简化：throw new NotFoundError() 替代 res.status(404).json(...)

## 代价
- 需改造所有现有路由的错误处理方式
- 学习成本：团队需了解 AppError 子类的使用

## 关联
- 中间件文件: middleware/error-handler.js
- 响应格式: 所有 API 统一为 `{ success, data/error }`