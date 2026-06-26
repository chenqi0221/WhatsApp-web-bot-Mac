# 错误码对照表

本项目使用统一的错误响应格式：

```json
{
    "success": false,
    "error": {
        "code": "ERROR_CODE",
        "message": "人类可读的错误信息"
    }
}
```

## 通用错误

| HTTP | Code | 说明 | 触发场景 |
|------|------|------|---------|
| 400 | `BAD_REQUEST` | 请求参数错误 | 参数缺失、格式错误、类型不匹配 |
| 401 | `UNAUTHORIZED` | 未授权 | 未登录或 token 无效 |
| 404 | `NOT_FOUND` | 资源不存在 | 路由不存在、数据记录未找到 |
| 409 | `CONFLICT` | 资源冲突 | 账号已存在、重复操作 |
| 429 | `TOO_MANY_REQUESTS` | 请求过于频繁 | 超过速率限制 |
| 500 | `INTERNAL_ERROR` | 服务器内部错误 | 未预期的运行时错误 |

## 健康检查

| HTTP | Code | 说明 |
|------|------|------|
| 503 | `DB_UNAVAILABLE` | 数据库连接失败 |

## 账号相关

| HTTP | Code | 说明 |
|------|------|------|
| 400 | `ACCOUNT_NOT_FOUND` | 指定账号不存在 |
| 400 | `ACCOUNT_ALREADY_ONLINE` | 账号已在线 |
| 400 | `ACCOUNT_OFFLINE` | 账号离线，无法操作 |
| 400 | `ACCOUNT_QR_TIMEOUT` | 二维码过期 |
| 400 | `ACCOUNT_LEVEL_INVALID` | 无效的安全级别 |

## 群发相关

| HTTP | Code | 说明 |
|------|------|------|
| 400 | `BROADCAST_NO_CONTACTS` | 没有目标联系人 |
| 400 | `BROADCAST_NO_TEMPLATES` | 没有消息模板 |
| 400 | `BROADCAST_DAILY_LIMIT` | 已达日发送上限 |
| 400 | `BROADCAST_RUNNING` | 已有群发任务在进行 |

## WebSocket 错误

| Event | 说明 |
|-------|------|
| `error` | 通用错误，payload 包含 message |
| `broadcast:error` | 群发错误，payload 包含 chatId 和 error |
| `connection:error` | 连接错误，payload 包含 accountId 和 message |

## 前端错误处理

在 Vue 前端中使用统一的错误处理：

```typescript
try {
    const res = await fetch('/api/xxx');
    const data = await res.json();
    if (!data.success) {
        // 根据 data.error.code 显示对应中文提示
        showError(data.error.message);
    }
} catch (e) {
    showError('网络错误，请检查连接');
}
```