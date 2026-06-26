# 集成式调试面板设计文档

## 目标
为 WhatsApp Bot 前端应用添加一个开发辅助调试面板，实时展示系统各模块运行状态、API 交互信息和关键系统指标。

## 布局方案
Header 扩展抽屉式（推荐）：在 `MainLayout.vue` header 的后端状态监控区域旁新增调试图标按钮，点击后向下展开一个全宽下拉面板（默认高度 400px，底部可拖拽调整），使用毛玻璃背景（`backdrop-filter: blur`），不影响侧边栏和主内容区布局。

## 显示内容

### 1. 模块状态区（左侧，25% 宽度）
- **前端模块**：账号管理、群发消息、自动回复、定时任务、联系人、数据统计等页面 store 的运行状态。
- **后端模块**：数据库、广播服务、WhatsApp 客户端、定时任务服务等健康状态。
- **状态标识**：绿色圆点（正常）、黄色圆点（加载中）、红色圆点（异常）。

### 2. API 监控区（中间，50% 宽度）
- 列表展示最近 API 请求日志（最多保留 100 条）：时间、URL、方法、状态码、响应时间。
- 点击某行可展开查看完整的请求体 / 响应数据（JSON 格式化）。
- 右上角提供"清除日志"按钮。

### 3. 系统指标区（右侧，25% 宽度）
- 前端 JS 内存占用（`performance.memory`）。
- API 调用频率（每分钟请求数）。
- 错误统计（4xx / 5xx 计数）。
- 后端 Node.js 进程内存、活跃连接数等（通过 `/api/debug/stats` 获取）。

## 交互设计
- **展开/收起**：header 中的 bug 图标按钮切换面板显示/隐藏。
- **API 详情**：点击 API 列表项展开内嵌详情面板。
- **数据刷新**：面板顶部提供"手动刷新"按钮和"自动刷新"开关（默认开启，每 5 秒刷新系统指标）。
- **日志清除**：API 监控区右上角一键清除。
- **高度调整**：面板底部有拖拽条，可上下调整面板高度。

## 技术架构

### 前端状态管理
新建 `src/stores/debug.ts`（Pinia store）：
- `apiLogs`: API 请求日志数组（上限 100 条）。
- `moduleStatus`: 前后端模块状态快照。
- `metrics`: 系统指标数据。
- Actions: `logApiRequest()`, `clearLogs()`, `toggleAutoRefresh()`, `refreshMetrics()`.

### API 拦截
在 `src/api/tauri.ts` 中包装 `apiGet`/`apiPost`/`apiPut`/`apiDelete`/`tauriInvoke`：
- 记录时间戳、路径、HTTP 方法、请求体、响应状态/数据、耗时。
- 调用 debug store 的 `logApiRequest` action 存储。

### 后端调试 API
新增 `/api/debug/stats` 路由（`src-node/routes/debug.js`）：
- 返回 `process.memoryUsage()`（Node.js 内存）。
- 返回活跃账号连接数、广播服务状态、各模块健康状态。

### 组件结构
- `src/components/DebugPanel.vue`：主面板容器，管理展开/收起、布局分区、刷新控制。
- `src/components/DebugPanelModuleStatus.vue`：模块状态展示。
- `src/components/DebugPanelApiMonitor.vue`：API 请求列表与详情。
- `src/components/DebugPanelMetrics.vue`：系统指标展示。

### 与后端状态监控联动
面板中的后端服务状态直接复用 `MainLayout.vue` 中的 `backendDead` 状态；面板打开时自动触发一次后端指标刷新。

## 启动机制
- `DebugPanel.vue` 在 `MainLayout.vue` 中挂载。
- 默认 `collapsed = true`，但组件 `onMounted` 时即启动后台数据采集（API 拦截器天然生效，系统指标定时器开始运行）。
- 使用 `v-show` 控制面板内容显示/隐藏，确保收起时仍在后台采集数据。

## 样式规范
- 背景：`var(--header-bg)` + `backdrop-filter: blur(12px)`。
- 边框：`var(--header-border)`。
- 状态圆点：正常 `#22c55e`、加载 `#f59e0b`、异常 `#ef4444`。
- 状态码颜色：2xx 绿色、3xx 蓝色、4xx 橙色、5xx 红色。
- 字体：信息区 12-13px，JSON 代码等宽字体。
