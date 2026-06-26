# 总控系统设计文档

## 1. 概述

### 1.1 目标
建立一个完善的群发总控系统，实现：
- 精确记录每个账号的群发历史数据
- 跨账号群发去重（自动跳过已发送人员）
- 自动生成详细的群发报告
- 支持历史报告查询与筛选

### 1.2 范围
- 本地 SQLite 数据库扩展
- 后端服务层开发
- 前端页面开发
- 未来可扩展至云端同步

## 2. 数据库设计

### 2.1 新增表

#### broadcast_details（发送明细表）
```sql
CREATE TABLE IF NOT EXISTS broadcast_details (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    broadcast_id INTEGER NOT NULL,
    account_id TEXT NOT NULL,
    recipient_phone TEXT NOT NULL,
    recipient_wa_id TEXT,
    recipient_name TEXT,
    status TEXT NOT NULL, -- 'success', 'failed', 'skipped'
    skip_reason TEXT, -- 'already_sent', 'duplicate', etc.
    message_preview TEXT,
    sent_at TEXT,
    error_message TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (broadcast_id) REFERENCES broadcast_records(id) ON DELETE CASCADE,
    FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_details_broadcast ON broadcast_details(broadcast_id);
CREATE INDEX IF NOT EXISTS idx_details_recipient ON broadcast_details(recipient_phone, recipient_wa_id);
CREATE INDEX IF NOT EXISTS idx_details_status ON broadcast_details(status);
```

#### recipient_history（接收人全局去重表）
```sql
CREATE TABLE IF NOT EXISTS recipient_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phone TEXT,
    wa_id TEXT,
    last_sent_at TEXT,
    last_broadcast_id INTEGER,
    last_account_id TEXT,
    send_count INTEGER DEFAULT 0,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(phone, wa_id)
);
CREATE INDEX IF NOT EXISTS idx_recipient_phone ON recipient_history(phone);
CREATE INDEX IF NOT EXISTS idx_recipient_wa_id ON recipient_history(wa_id);
CREATE INDEX IF NOT EXISTS idx_recipient_last_sent ON recipient_history(last_sent_at);
```

### 2.2 现有表变更

#### broadcast_records（扩展字段）
```sql
ALTER TABLE broadcast_records ADD COLUMN skipped_count INTEGER DEFAULT 0;
```

## 3. 系统架构

### 3.1 模块划分

```
src-node/
├── services/
│   ├── broadcast.js              # 现有：广播执行
│   ├── dedup-service.js          # 新增：去重服务
│   ├── broadcast-report-service.js # 新增：报告服务
│   └── rate-limiter.js           # 现有：限流
├── db/
│   ├── schema.sql                # 更新：新增表定义
│   └── repositories/
│       ├── broadcast-detail-repository.js  # 新增
│       └── recipient-history-repository.js # 新增
├── routes/
│   ├── broadcast.js              # 更新：集成去重
│   └── broadcast-reports.js      # 新增：报告API
└── utils/
    └── report-generator.js       # 新增：报告生成器
```

### 3.2 核心服务

#### DedupService
```javascript
class DedupService {
    // 检查联系人是否已发送
    async checkDuplicate(phone, waId)
    
    // 批量检查（返回待发送和已跳过列表）
    async filterDuplicates(targetItems)
    
    // 记录发送成功
    async recordSent(broadcastId, accountId, recipient, status)
    
    // 获取去重统计
    async getDedupStats()
}
```

#### BroadcastReportService
```javascript
class BroadcastReportService {
    // 生成单次群发报告
    async generateReport(broadcastId)
    
    // 获取历史报告列表
    async getReports(filters)
    
    // 获取报告详情
    async getReportDetails(broadcastId)
    
    // 导出报告
    async exportReport(broadcastId, format)
}
```

## 4. 接口设计

### 4.1 REST API

#### 群发接口（更新）
```
POST /api/broadcast
Request:
{
    "message": "...",
    "targetType": "imported",
    "dedupCheck": true,  // 新增：是否启用去重
    ...
}

Response:
{
    "success": true,
    "message": "群发已启动",
    "skippedCount": 5,  // 新增：跳过数量
    "targetCount": 20   // 实际发送数量
}
```

#### 报告列表
```
GET /api/broadcast-reports?startDate=2024-01-01&endDate=2024-12-31&accountId=xxx
Response:
{
    "success": true,
    "reports": [
        {
            "id": 1,
            "accountId": "acc_xxx",
            "accountName": "账号1",
            "targetCount": 100,
            "sentCount": 95,
            "failedCount": 3,
            "skippedCount": 2,
            "successRate": 95.0,
            "startedAt": "2024-01-15T10:00:00Z",
            "completedAt": "2024-01-15T10:30:00Z"
        }
    ]
}
```

#### 报告详情
```
GET /api/broadcast-reports/:id
Response:
{
    "success": true,
    "report": {
        "summary": { ... },
        "details": [ ... ],
        "statistics": {
            "total": 100,
            "success": 95,
            "failed": 3,
            "skipped": 2,
            "successRate": "95.0%",
            "skipRate": "2.0%"
        }
    }
}
```

### 4.2 WebSocket 事件

```javascript
// 群发进度（更新）
{
    "type": "broadcast-progress",
    "data": {
        "current": 10,
        "total": 100,
        "skipped": 2,      // 新增
        "status": "running"
    }
}

// 跳过通知（新增）
{
    "type": "broadcast-skipped",
    "data": {
        "name": "张三",
        "number": "13800138000",
        "reason": "already_sent",
        "lastSentAt": "2024-01-10T10:00:00Z"
    }
}
```

## 5. 前端设计

### 5.1 页面结构

```
群发消息页面（更新）
├── 群发设置
│   └── 新增：去重选项（复选框"跳过已发送联系人"）
├── 发送预览
│   └── 新增：显示"将跳过 X 位已发送联系人"
└── 发送进度
    └── 新增：跳过数量显示

报告中心页面（新增）
├── 筛选栏
│   ├── 时间范围
│   ├── 账号选择
│   └── 状态筛选
├── 报告列表
│   └── 卡片/表格展示
└── 报告详情弹窗
    ├── 统计概览
    ├── 状态分布图
    ├── 发送明细表格
    └── 导出按钮
```

### 5.2 组件设计

#### BroadcastReportCard
```vue
<template>
  <el-card>
    <div class="report-header">
      <span>{{ report.accountName }}</span>
      <el-tag :type="statusType">{{ report.status }}</el-tag>
    </div>
    <div class="report-stats">
      <stat-item label="目标" :value="report.targetCount" />
      <stat-item label="成功" :value="report.sentCount" type="success" />
      <stat-item label="失败" :value="report.failedCount" type="danger" />
      <stat-item label="跳过" :value="report.skippedCount" type="warning" />
    </div>
    <div class="report-time">
      {{ formatTime(report.startedAt) }}
    </div>
  </el-card>
</template>
```

## 6. 核心流程

### 6.1 群发去重流程

```mermaid
sequenceDiagram
    participant User
    participant BroadcastRoute
    participant DedupService
    recipient HistoryDB
    participant BroadcastService
    
    User->>BroadcastRoute: 发起群发请求
    BroadcastRoute->>DedupService: filterDuplicates(targetItems)
    DedupService->>HistoryDB: 查询每个联系人历史
    HistoryDB-->>DedupService: 返回已发送记录
    DedupService-->>BroadcastRoute: 返回 {toSend, skipped}
    BroadcastRoute-->>User: 返回跳过数量预览
    BroadcastRoute->>BroadcastService: 执行发送(toSend)
    loop 每个联系人
        BroadcastService->>HistoryDB: 记录发送结果
    end
    BroadcastService-->>BroadcastRoute: 发送完成
    BroadcastRoute-->>User: 生成报告
```

### 6.2 报告生成流程

```mermaid
sequenceDiagram
    participant User
    participant ReportAPI
    participant ReportService
    participant DB
    
    User->>ReportAPI: GET /api/broadcast-reports
    ReportAPI->>ReportService: getReports(filters)
    ReportService->>DB: 查询 broadcast_records + broadcast_details
    DB-->>ReportService: 返回原始数据
    ReportService->>ReportService: 聚合统计
    ReportService-->>ReportAPI: 返回报告列表
    ReportAPI-->>User: 展示报告
```

## 7. 性能考虑

### 7.1 数据库优化
- `recipient_history` 表建立复合索引 `(phone, wa_id)`
- 定期归档历史数据（保留最近1年详细记录）
- 大数据量时采用分页查询

### 7.2 缓存策略
- 去重检查使用内存缓存（LRU，最近1000条）
- 报告数据缓存5分钟

## 8. 扩展性设计

### 8.1 云端同步预留
```javascript
// 未来扩展云端时，只需实现 CloudSyncAdapter
class CloudSyncAdapter {
    async syncRecipientHistory(localData)
    async queryCloudHistory(phone, waId)
    async uploadReport(report)
}
```

### 8.2 多设备同步
- 使用 `sync_version` 字段控制同步版本
- 支持增量同步

## 9. 验收标准

### 9.1 功能验收
- [ ] 群发时正确跳过已发送联系人
- [ ] 跳过操作被正确记录到数据库
- [ ] 报告包含完整的统计数据
- [ ] 支持按时间、账号筛选报告
- [ ] 前端正确显示跳过数量和原因

### 9.2 性能验收
- [ ] 去重检查 < 100ms（1000个联系人）
- [ ] 报告生成 < 500ms
- [ ] 数据库查询 < 200ms

### 9.3 质量验收
- [ ] 单元测试覆盖率 > 80%
- [ ] 集成测试通过
- [ ] 代码审查通过

## 10. 开发里程碑

### Milestone 1：数据库与基础服务（1天）
- 创建新表
- 实现 DedupService
- 实现 BroadcastReportService

### Milestone 2：API 与后端集成（1天）
- 更新广播路由
- 新增报告路由
- 集成去重逻辑

### Milestone 3：前端开发（1天）
- 更新群发页面
- 新增报告中心页面
- 添加图表展示

### Milestone 4：测试与优化（1天）
- 单元测试
- 集成测试
- 性能优化

**总计：4个工作日**
