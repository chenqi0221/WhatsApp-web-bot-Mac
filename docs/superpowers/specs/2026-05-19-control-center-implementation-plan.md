# 总控系统实施计划

## 实施里程碑

### Milestone 1：数据库与基础服务

**目标**：创建数据表，实现核心服务

**任务清单**：

1. **更新数据库 schema**
   - 文件：`src-node/db/schema.sql`
   - 添加 `broadcast_details` 表
   - 添加 `recipient_history` 表
   - 添加索引
   - 验证：运行 schema 后数据库结构正确

2. **创建 BroadcastDetailRepository**
   - 文件：`src-node/db/repositories/broadcast-detail-repository.js`
   - 方法：
     - `create(detail)` — 创建发送明细
     - `findByBroadcastId(broadcastId)` — 按群发ID查询
     - `findByRecipient(phone, waId)` — 按接收人查询
     - `getStatistics(broadcastId)` — 获取统计
   - 验证：单元测试通过

3. **创建 RecipientHistoryRepository**
   - 文件：`src-node/db/repositories/recipient-history-repository.js`
   - 方法：
     - `findByPhoneOrWaId(phone, waId)` — 查询历史
     - `upsert(data)` — 更新或插入
     - `batchCheck(items)` — 批量检查
   - 验证：单元测试通过

4. **实现 DedupService**
   - 文件：`src-node/services/dedup-service.js`
   - 功能：
     - `filterDuplicates(targetItems)` — 批量去重
     - `recordSent(broadcastId, accountId, recipient)` — 记录发送
     - `recordSkipped(broadcastId, accountId, recipient, reason)` — 记录跳过
   - 验证：集成测试通过

5. **实现 BroadcastReportService**
   - 文件：`src-node/services/broadcast-report-service.js`
   - 功能：
     - `generateReport(broadcastId)` — 生成报告
     - `getReports(filters)` — 获取报告列表
     - `getReportDetails(broadcastId)` — 获取详情
   - 验证：集成测试通过

**验收标准**：
- [ ] 数据库表创建成功
- [ ] 所有 Repository 方法测试通过
- [ ] DedupService 能正确过滤已发送联系人
- [ ] BroadcastReportService 能生成正确统计

---

### Milestone 2：API 与后端集成

**目标**：更新现有路由，新增报告API

**任务清单**：

1. **更新广播路由**
   - 文件：`src-node/routes/broadcast.js`
   - 修改：
     - 群发前调用 `DedupService.filterDuplicates()`
     - 发送后调用 `DedupService.recordSent()`
     - 记录跳过到 `broadcast_details`
     - 更新 `broadcast_records.skipped_count`
   - 验证：群发时正确跳过已发送联系人

2. **新增报告路由**
   - 文件：`src-node/routes/broadcast-reports.js`
   - API：
     - `GET /api/broadcast-reports` — 报告列表
     - `GET /api/broadcast-reports/:id` — 报告详情
     - `GET /api/broadcast-reports/:id/export` — 导出报告
   - 验证：API 返回正确数据

3. **更新 WebSocket 事件**
   - 文件：`src-node/services/broadcast.js`
   - 新增：
     - `broadcast-skipped` 事件
     - 进度更新包含 skipped 数量
   - 验证：前端能收到跳过通知

4. **注册新路由**
   - 文件：`src-node/app.js`（或主入口文件）
   - 添加：`createBroadcastReportRoutes(app)`
   - 验证：API 可访问

**验收标准**：
- [ ] 群发接口返回正确的 skippedCount
- [ ] 跳过联系人被记录到数据库
- [ ] 报告 API 返回正确数据
- [ ] WebSocket 推送跳过事件

---

### Milestone 3：前端开发

**目标**：更新群发页面，新增报告中心

**任务清单**：

1. **更新群发页面**
   - 文件：`src/views/Broadcast.vue`
   - 新增：
     - 去重选项复选框
     - 发送预览（显示跳过数量）
     - 进度显示跳过数
   - 验证：界面显示正确

2. **新增报告中心页面**
   - 文件：`src/views/BroadcastReports.vue`
   - 功能：
     - 筛选栏（时间、账号、状态）
     - 报告列表（卡片/表格）
     - 报告详情弹窗
     - 导出功能
   - 验证：能查看历史报告

3. **新增 API 调用**
   - 文件：`src/api/tauri.ts`
   - 新增：
     - `getBroadcastReports(filters)`
     - `getBroadcastReport(id)`
     - `exportBroadcastReport(id)`
   - 验证：API 调用成功

4. **添加路由**
   - 文件：`src/router/index.ts`
   - 新增：`/broadcast-reports` 路由
   - 验证：页面可访问

5. **添加导航菜单**
   - 文件：`src/layout/MainLayout.vue`（或类似）
   - 新增：报告中心菜单项
   - 验证：菜单显示正确

**验收标准**：
- [ ] 群发页面显示去重选项
- [ ] 报告中心页面正常显示
- [ ] 能筛选和查看历史报告
- [ ] 报告详情展示完整统计

---

### Milestone 4：测试与优化

**目标**：确保系统稳定，性能达标

**任务清单**：

1. **单元测试**
   - DedupService 测试
   - BroadcastReportService 测试
   - Repository 测试
   - 验证：覆盖率 > 80%

2. **集成测试**
   - 完整群发流程测试
   - 去重功能测试
   - 报告生成测试
   - 验证：所有场景通过

3. **性能测试**
   - 去重检查性能（1000个联系人）
   - 报告生成性能
   - 数据库查询性能
   - 验证：达到性能指标

4. **优化**
   - 数据库查询优化
   - 内存缓存优化
   - 前端渲染优化
   - 验证：性能提升

**验收标准**：
- [ ] 单元测试覆盖率 > 80%
- [ ] 集成测试全部通过
- [ ] 性能指标达标
- [ ] 代码审查通过

---

## 开发顺序

```
Week 1
├── Day 1: Milestone 1
│   ├── 上午：数据库 schema + Repository
│   └── 下午：DedupService + BroadcastReportService
├── Day 2: Milestone 2
│   ├── 上午：更新广播路由
│   └── 下午：新增报告路由 + WebSocket
├── Day 3: Milestone 3
│   ├── 上午：更新群发页面
│   └── 下午：新增报告中心页面
├── Day 4: Milestone 4
│   ├── 上午：测试
│   └── 下午：优化 + 修复
└── Day 5: 验收 + 文档
```

## 风险与应对

| 风险 | 影响 | 应对措施 |
|------|------|----------|
| 数据库性能瓶颈 | 高 | 提前建立索引，必要时分表 |
| 前端编译问题 | 中 | 参考之前经验，确保 Vite 正确编译 |
| 多账号并发 | 中 | 使用数据库事务保证一致性 |
| 数据迁移 | 低 | 新表不影响现有数据 |

## 关键验证点

1. **去重准确性**：同一联系人在不同账号间正确去重
2. **数据完整性**：发送记录不丢失，跳过原因明确
3. **报告准确性**：统计数据与明细一致
4. **性能达标**：大数据量下响应迅速
