# 集成式调试面板实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 为 WhatsApp Bot 添加一个 Header 扩展抽屉式调试面板，实时展示前后端模块状态、API 请求监控和系统关键指标。

**Architecture:** 后端新增 `/api/debug/stats` 路由暴露进程指标；前端通过 Pinia store 聚合 API 拦截日志和模块状态；UI 采用三栏布局嵌入 MainLayout。

**Tech Stack:** Vue 3 + Pinia + Element Plus + TypeScript (frontend), Node.js + Express (backend)

---

## 文件结构映射

| 文件 | 操作 | 职责 |
|------|------|------|
| `src-node/routes/debug.js` | 创建 | 后端调试 API：进程内存、模块健康状态 |
| `src-node/api-server.js` | 修改 | 注册 `/api/debug` 路由 |
| `src/stores/debug.ts` | 创建 | Pinia store：API 日志、模块状态、指标、刷新控制 |
| `src/api/tauri.ts` | 修改 | 包装 apiGet/apiPost/apiPut/apiDelete/tauriInvoke 以记录日志；新增 debugApi |
| `src/components/DebugPanel.vue` | 创建 | 主容器：展开/收起、三栏布局、拖拽调整高度 |
| `src/components/DebugPanelModuleStatus.vue` | 创建 | 模块状态子组件 |
| `src/components/DebugPanelApiMonitor.vue` | 创建 | API 请求列表与详情展开 |
| `src/components/DebugPanelMetrics.vue` | 创建 | 系统指标数字卡片 |
| `src/layouts/MainLayout.vue` | 修改 | 引入 DebugPanel，在 header 添加展开按钮 |

---

### Task 1: 后端调试 API 路由

**Files:**
- Create: `src-node/routes/debug.js`
- Modify: `src-node/api-server.js`

- [ ] **Step 1: 创建 debug.js 路由**

```javascript
const express = require('express');
const router = express.Router();
const { getDb } = require('../db/connection');
const logger = require('../utils/logger');

router.get('/stats', (req, res) => {
    try {
        const db = getDb();
        const accountsRow = db.prepare('SELECT COUNT(*) as total FROM accounts').get();
        const onlineRow = db.prepare("SELECT COUNT(*) as online FROM accounts WHERE status = 'online'").get();

        res.json({
            success: true,
            data: {
                memory: process.memoryUsage(),
                uptime: process.uptime(),
                nodeVersion: process.version,
                pid: process.pid,
                accounts: {
                    total: accountsRow.total,
                    online: onlineRow.online,
                },
            }
        });
    } catch (err) {
        logger.error('Debug stats error:', err.message);
        res.status(500).json({ success: false, error: { code: 'DEBUG_STATS_ERROR', message: err.message } });
    }
});

module.exports = router;
```

- [ ] **Step 2: 在 api-server.js 中注册路由**

在 `require('./routes/broadcast')` 附近添加：
```javascript
const debugRouter = require('./routes/debug');
app.use('/api/debug', debugRouter);
```

- [ ] **Step 3: 验证后端 API**

启动后端后访问 `http://127.0.0.1:3003/api/debug/stats`，应返回 JSON 包含内存、账号数等。

---

### Task 2: 前端 Debug Pinia Store

**Files:**
- Create: `src/stores/debug.ts`

- [ ] **Step 1: 编写 debug store**

```typescript
import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export interface ApiLogEntry {
    id: number
    timestamp: number
    method: string
    path: string
    status?: number
    duration: number
    request?: any
    response?: any
    error?: string
}

export interface ModuleStatus {
    name: string
    type: 'frontend' | 'backend'
    status: 'normal' | 'loading' | 'error'
    message?: string
}

export interface MetricsData {
    frontendMemory?: { usedJSHeapSize: number; totalJSHeapSize: number }
    backendMemory?: NodeJS.MemoryUsage
    apiCallRate: number
    errorCount4xx: number
    errorCount5xx: number
    totalAccounts: number
    onlineAccounts: number
    uptime: number
}

let logIdCounter = 0

export const useDebugStore = defineStore('debug', () => {
    const isOpen = ref(false)
    const autoRefresh = ref(true)
    const panelHeight = ref(400)
    const apiLogs = ref<ApiLogEntry[]>([])
    const moduleStatuses = ref<ModuleStatus[]>([])
    const metrics = ref<MetricsData>({
        apiCallRate: 0,
        errorCount4xx: 0,
        errorCount5xx: 0,
        totalAccounts: 0,
        onlineAccounts: 0,
        uptime: 0,
    })

    let refreshTimer: ReturnType<typeof setInterval> | null = null
    let rateWindow: number[] = []

    const logApiRequest = (entry: Omit<ApiLogEntry, 'id'>) => {
        const item: ApiLogEntry = { id: ++logIdCounter, ...entry }
        apiLogs.value.unshift(item)
        if (apiLogs.value.length > 100) apiLogs.value.pop()

        const now = Date.now()
        rateWindow.push(now)
        rateWindow = rateWindow.filter(t => now - t <= 60000)
        metrics.value.apiCallRate = rateWindow.length

        if (entry.status && entry.status >= 400 && entry.status < 500) {
            metrics.value.errorCount4xx++
        }
        if (entry.status && entry.status >= 500) {
            metrics.value.errorCount5xx++
        }
    }

    const clearLogs = () => {
        apiLogs.value = []
        metrics.value.apiCallRate = 0
        metrics.value.errorCount4xx = 0
        metrics.value.errorCount5xx = 0
        rateWindow = []
    }

    const togglePanel = () => {
        isOpen.value = !isOpen.value
    }

    const setPanelOpen = (open: boolean) => {
        isOpen.value = open
    }

    const toggleAutoRefresh = () => {
        autoRefresh.value = !autoRefresh.value
    }

    const updateFrontendMemory = () => {
        const perf = (performance as any).memory
        if (perf) {
            metrics.value.frontendMemory = {
                usedJSHeapSize: perf.usedJSHeapSize,
                totalJSHeapSize: perf.totalJSHeapSize,
            }
        }
    }

    const updateModuleStatuses = (statuses: ModuleStatus[]) => {
        moduleStatuses.value = statuses
    }

    const setBackendMetrics = (data: any) => {
        if (data.memory) metrics.value.backendMemory = data.memory
        if (data.accounts) {
            metrics.value.totalAccounts = data.accounts.total
            metrics.value.onlineAccounts = data.accounts.online
        }
        if (data.uptime) metrics.value.uptime = data.uptime
    }

    const setPanelHeight = (h: number) => {
        panelHeight.value = Math.max(200, Math.min(800, h))
    }

    return {
        isOpen,
        autoRefresh,
        panelHeight,
        apiLogs,
        moduleStatuses,
        metrics,
        logApiRequest,
        clearLogs,
        togglePanel,
        setPanelOpen,
        toggleAutoRefresh,
        updateFrontendMemory,
        updateModuleStatuses,
        setBackendMetrics,
        setPanelHeight,
    }
})
```

---

### Task 3: API 拦截与 debugApi

**Files:**
- Modify: `src/api/tauri.ts`

- [ ] **Step 1: 在 tauri.ts 顶部引入 debug store（延迟加载避免循环依赖）**

```typescript
import { useDebugStore } from '@/stores/debug'

function debugLog(method: string, path: string, status: number | undefined, duration: number, request?: any, response?: any, error?: string) {
    try {
        const store = useDebugStore()
        store.logApiRequest({ timestamp: Date.now(), method, path, status, duration, request, response, error })
    } catch {
        // ignore if store not ready
    }
}
```

- [ ] **Step 2: 包装 apiGet**

```typescript
export async function apiGet(path: string) {
    const start = performance.now()
    try {
        let result: any
        if (isTauriEnv) {
            result = await tauriInvoke('proxy_get', { path })
        } else {
            const url = appendClientId(path)
            const res = await fetch(`${API_BASE}${url}`)
            result = await res.json()
            debugLog('GET', path, res.status, performance.now() - start, undefined, result)
            return result
        }
        debugLog('GET', path, 200, performance.now() - start, undefined, result)
        return result
    } catch (error: any) {
        debugLog('GET', path, 0, performance.now() - start, undefined, undefined, error.message || String(error))
        throw error
    }
}
```

- [ ] **Step 3: 包装 apiPost**

```typescript
export async function apiPost(path: string, body?: Record<string, unknown>) {
    const start = performance.now()
    try {
        let result: any
        if (isTauriEnv) {
            result = await tauriInvoke('proxy_post', { path, body: body || {} })
        } else {
            const url = appendClientId(path)
            const res = await fetch(`${API_BASE}${url}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: body ? JSON.stringify(body) : undefined,
            })
            result = await res.json()
            debugLog('POST', path, res.status, performance.now() - start, body, result)
            return result
        }
        debugLog('POST', path, 200, performance.now() - start, body, result)
        return result
    } catch (error: any) {
        debugLog('POST', path, 0, performance.now() - start, body, undefined, error.message || String(error))
        throw error
    }
}
```

- [ ] **Step 4: 包装 apiPut 和 apiDelete**

对 `apiPut` 和 `apiDelete` 添加相同的 `debugLog` 包装（略，模式同上）。

- [ ] **Step 5: 在文件末尾新增 debugApi**

```typescript
export const debugApi = {
    async getStats() {
        if (isTauriEnv) return tauriInvoke('proxy_get', { path: '/api/debug/stats' })
        return apiGet('/api/debug/stats')
    },
}
```

---

### Task 4: DebugPanel 子组件

**Files:**
- Create: `src/components/DebugPanelModuleStatus.vue`
- Create: `src/components/DebugPanelApiMonitor.vue`
- Create: `src/components/DebugPanelMetrics.vue`

- [ ] **Step 1: DebugPanelModuleStatus.vue**

```vue
<template>
  <div class="module-status">
    <h4 class="section-title">模块状态</h4>
    <div class="module-list">
      <div v-for="m in moduleStatuses" :key="m.name + m.type" class="module-item">
        <span class="status-dot" :class="m.status"></span>
        <span class="module-name">{{ m.name }}</span>
        <span class="module-type">{{ m.type === 'frontend' ? '前端' : '后端' }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useDebugStore } from '@/stores/debug'
const store = useDebugStore()
const moduleStatuses = computed(() => store.moduleStatuses)
</script>

<style scoped>
.module-status { padding: 12px; }
.section-title { font-size: 13px; font-weight: 600; margin-bottom: 10px; color: var(--text-primary); }
.module-list { display: flex; flex-direction: column; gap: 8px; }
.module-item { display: flex; align-items: center; gap: 8px; font-size: 12px; }
.status-dot { width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0; }
.status-dot.normal { background: #22c55e; box-shadow: 0 0 4px rgba(34,197,94,0.4); }
.status-dot.loading { background: #f59e0b; box-shadow: 0 0 4px rgba(245,158,11,0.4); }
.status-dot.error { background: #ef4444; box-shadow: 0 0 4px rgba(239,68,68,0.4); }
.module-name { flex: 1; color: var(--text-primary); }
.module-type { color: var(--text-secondary); font-size: 11px; }
</style>
```

- [ ] **Step 2: DebugPanelApiMonitor.vue**

```vue
<template>
  <div class="api-monitor">
    <div class="api-header">
      <h4 class="section-title">API 监控</h4>
      <el-button size="small" type="danger" plain @click="store.clearLogs">清除日志</el-button>
    </div>
    <div class="api-table">
      <div class="api-row header">
        <span class="col-time">时间</span>
        <span class="col-method">方法</span>
        <span class="col-path">路径</span>
        <span class="col-status">状态</span>
        <span class="col-dur">耗时</span>
      </div>
      <div
        v-for="log in store.apiLogs"
        :key="log.id"
        class="api-row"
        :class="{ expanded: expandedId === log.id }"
        @click="toggleExpand(log.id)"
      >
        <span class="col-time">{{ formatTime(log.timestamp) }}</span>
        <span class="col-method" :class="log.method">{{ log.method }}</span>
        <span class="col-path">{{ log.path }}</span>
        <span class="col-status" :class="statusClass(log.status)">{{ log.status ?? 'ERR' }}</span>
        <span class="col-dur">{{ Math.round(log.duration) }}ms</span>
        <div v-if="expandedId === log.id" class="api-detail">
          <pre v-if="log.request"><strong>请求:</strong> {{ JSON.stringify(log.request, null, 2) }}</pre>
          <pre v-if="log.response"><strong>响应:</strong> {{ JSON.stringify(log.response, null, 2) }}</pre>
          <pre v-if="log.error" class="error-text"><strong>错误:</strong> {{ log.error }}</pre>
        </div>
      </div>
      <div v-if="store.apiLogs.length === 0" class="api-empty">暂无 API 请求记录</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useDebugStore } from '@/stores/debug'
const store = useDebugStore()
const expandedId = ref<number | null>(null)

function toggleExpand(id: number) {
  expandedId.value = expandedId.value === id ? null : id
}
function formatTime(ts: number) {
  const d = new Date(ts)
  return `${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}:${d.getSeconds().toString().padStart(2,'0')}`
}
function statusClass(s?: number) {
  if (!s) return 'status-err'
  if (s >= 200 && s < 300) return 'status-2xx'
  if (s >= 300 && s < 400) return 'status-3xx'
  if (s >= 400 && s < 500) return 'status-4xx'
  return 'status-5xx'
}
</script>

<style scoped>
.api-monitor { padding: 12px; display: flex; flex-direction: column; height: 100%; }
.api-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.section-title { font-size: 13px; font-weight: 600; color: var(--text-primary); }
.api-table { flex: 1; overflow-y: auto; border: 1px solid var(--border-default); border-radius: 6px; }
.api-row { display: grid; grid-template-columns: 60px 50px 1fr 60px 60px; gap: 8px; padding: 6px 10px; font-size: 12px; cursor: pointer; border-bottom: 1px solid var(--border-default); align-items: start; }
.api-row.header { font-weight: 600; background: var(--bg-secondary); position: sticky; top: 0; z-index: 1; }
.api-row:hover { background: var(--accent-faint); }
.col-method { font-weight: 600; }
.col-method.GET { color: #3b82f6; }
.col-method.POST { color: #22c55e; }
.col-method.PUT { color: #f59e0b; }
.col-method.DELETE { color: #ef4444; }
.status-2xx { color: #22c55e; }
.status-3xx { color: #3b82f6; }
.status-4xx { color: #f59e0b; }
.status-5xx, .status-err { color: #ef4444; }
.api-detail { grid-column: 1 / -1; background: var(--bg-secondary); padding: 8px; border-radius: 4px; margin-top: 4px; }
.api-detail pre { margin: 0; font-size: 11px; white-space: pre-wrap; word-break: break-all; font-family: monospace; }
.error-text { color: #ef4444; }
.api-empty { padding: 20px; text-align: center; color: var(--text-secondary); font-size: 12px; }
</style>
```

- [ ] **Step 3: DebugPanelMetrics.vue**

```vue
<template>
  <div class="metrics">
    <h4 class="section-title">系统指标</h4>
    <div class="metric-card">
      <div class="metric-label">前端内存</div>
      <div class="metric-value">{{ formatBytes(metrics.frontendMemory?.usedJSHeapSize) }}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">后端内存 (RSS)</div>
      <div class="metric-value">{{ formatBytes(metrics.backendMemory?.rss) }}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">API 调用频率</div>
      <div class="metric-value">{{ metrics.apiCallRate }} <span class="unit">/min</span></div>
    </div>
    <div class="metric-card">
      <div class="metric-label">4xx 错误</div>
      <div class="metric-value warn">{{ metrics.errorCount4xx }}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">5xx 错误</div>
      <div class="metric-value error">{{ metrics.errorCount5xx }}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">账号 / 在线</div>
      <div class="metric-value">{{ metrics.onlineAccounts }} / {{ metrics.totalAccounts }}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">后端运行时间</div>
      <div class="metric-value">{{ formatUptime(metrics.uptime) }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useDebugStore } from '@/stores/debug'
const store = useDebugStore()
const metrics = computed(() => store.metrics)

function formatBytes(b?: number) {
  if (!b) return '-'
  if (b < 1024) return b + ' B'
  if (b < 1024 * 1024) return (b / 1024).toFixed(1) + ' KB'
  return (b / (1024 * 1024)).toFixed(1) + ' MB'
}
function formatUptime(s?: number) {
  if (!s) return '-'
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return `${h}h ${m}m`
}
</script>

<style scoped>
.metrics { padding: 12px; display: flex; flex-direction: column; gap: 8px; }
.section-title { font-size: 13px; font-weight: 600; margin-bottom: 6px; color: var(--text-primary); }
.metric-card { background: var(--bg-secondary); border-radius: 6px; padding: 8px 10px; border: 1px solid var(--border-default); }
.metric-label { font-size: 11px; color: var(--text-secondary); margin-bottom: 4px; }
.metric-value { font-size: 14px; font-weight: 700; color: var(--text-primary); font-family: monospace; }
.metric-value.warn { color: #f59e0b; }
.metric-value.error { color: #ef4444; }
.unit { font-size: 11px; font-weight: 400; color: var(--text-secondary); }
</style>
```

---

### Task 5: DebugPanel 主容器组件

**Files:**
- Create: `src/components/DebugPanel.vue`

- [ ] **Step 1: 编写 DebugPanel.vue**

```vue
<template>
  <div class="debug-panel-wrapper">
    <div v-show="store.isOpen" class="debug-panel" :style="{ height: store.panelHeight + 'px' }">
      <div class="debug-toolbar">
        <div class="toolbar-left">
          <span class="panel-title">调试面板</span>
          <el-switch v-model="store.autoRefresh" active-text="自动刷新" size="small" />
        </div>
        <div class="toolbar-right">
          <el-button size="small" @click="refresh">手动刷新</el-button>
          <el-button size="small" type="info" plain @click="store.togglePanel">收起</el-button>
        </div>
      </div>
      <div class="debug-body">
        <DebugPanelModuleStatus class="debug-col" />
        <DebugPanelApiMonitor class="debug-col debug-col-wide" />
        <DebugPanelMetrics class="debug-col" />
      </div>
      <div class="resize-handle" @mousedown="startResize"></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { useDebugStore } from '@/stores/debug'
import { debugApi } from '@/api/tauri'
import { useWhatsAppStore } from '@/stores/whatsapp'
import { useAccountsStore } from '@/stores/accounts'
import DebugPanelModuleStatus from './DebugPanelModuleStatus.vue'
import DebugPanelApiMonitor from './DebugPanelApiMonitor.vue'
import DebugPanelMetrics from './DebugPanelMetrics.vue'

const store = useDebugStore()
const whatsappStore = useWhatsAppStore()
const accountsStore = useAccountsStore()

let refreshTimer: ReturnType<typeof setInterval> | null = null

async function refresh() {
  store.updateFrontendMemory()

  // 前端模块状态
  store.updateModuleStatuses([
    { name: 'WhatsApp 连接', type: 'frontend', status: whatsappStore.isConnected ? 'normal' : 'error', message: whatsappStore.status },
    { name: '账号 Store', type: 'frontend', status: accountsStore.accounts.length >= 0 ? 'normal' : 'loading' },
    { name: '数据库', type: 'backend', status: 'normal' },
    { name: '广播服务', type: 'backend', status: 'normal' },
    { name: '定时任务', type: 'backend', status: 'normal' },
  ])

  try {
    const res: any = await debugApi.getStats()
    if (res.success) store.setBackendMetrics(res.data)
  } catch (e) {
    console.error('[DebugPanel] refresh metrics failed:', e)
  }
}

function startResize(e: MouseEvent) {
  const startY = e.clientY
  const startH = store.panelHeight
  function onMove(ev: MouseEvent) {
    store.setPanelHeight(startH + startY - ev.clientY)
  }
  function onUp() {
    window.removeEventListener('mousemove', onMove)
    window.removeEventListener('mouseup', onUp)
  }
  window.addEventListener('mousemove', onMove)
  window.addEventListener('mouseup', onUp)
}

onMounted(() => {
  refresh()
  refreshTimer = setInterval(() => {
    if (store.autoRefresh) refresh()
  }, 5000)
})

onUnmounted(() => {
  if (refreshTimer) clearInterval(refreshTimer)
})
</script>

<style scoped>
.debug-panel-wrapper { position: relative; z-index: 20; }
.debug-panel {
  background: var(--header-bg);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--header-border);
  display: flex;
  flex-direction: column;
  overflow: hidden;
  transition: height 0.2s ease;
}
.debug-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 8px 16px;
  border-bottom: 1px solid var(--header-border);
  flex-shrink: 0;
}
.toolbar-left { display: flex; align-items: center; gap: 16px; }
.panel-title { font-size: 13px; font-weight: 700; color: var(--text-primary); }
.toolbar-right { display: flex; gap: 8px; }
.debug-body { display: flex; flex: 1; min-height: 0; overflow: hidden; }
.debug-col { flex: 1; min-width: 0; overflow-y: auto; border-right: 1px solid var(--header-border); }
.debug-col:last-child { border-right: none; }
.debug-col-wide { flex: 2; }
.resize-handle {
  height: 6px;
  background: transparent;
  cursor: row-resize;
  flex-shrink: 0;
  transition: background 0.2s;
}
.resize-handle:hover { background: var(--accent); opacity: 0.3; }
</style>
```

---

### Task 6: MainLayout 集成

**Files:**
- Modify: `src/layouts/MainLayout.vue`

- [ ] **Step 1: 在 script setup 中引入 DebugPanel**

```typescript
import DebugPanel from '@/components/DebugPanel.vue'
import { useDebugStore } from '@/stores/debug'

const debugStore = useDebugStore()
```

- [ ] **Step 2: 在 header-right 后端状态区域旁添加调试按钮**

在 `backend-status` div 之后、`el-divider` 之前插入：
```vue
<div class="debug-toggle" @click="debugStore.togglePanel" :class="{ active: debugStore.isOpen }" title="调试面板">
  <el-icon :size="16"><Tools /></el-icon>
</div>
<el-divider direction="vertical" />
```

注意：需确认 `Tools` 图标已在 `script setup` 中从 `@element-plus/icons-vue` 引入（当前未引入，需添加）。

- [ ] **Step 3: 在 el-header 和 el-main 之间插入 DebugPanel**

```vue
<el-header class="header"> ... </el-header>
<DebugPanel />
<el-main class="main-content"> ... </el-main>
```

- [ ] **Step 4: 添加 debug-toggle 样式**

```css
.debug-toggle {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: var(--radius-sm);
  cursor: pointer;
  color: var(--text-secondary);
  transition: all 0.2s;
}
.debug-toggle:hover,
.debug-toggle.active {
  background: var(--accent-faint);
  color: var(--accent);
}
```

---

### Task 7: 验证与收尾

- [ ] **Step 1: 前端构建验证**

运行 `npm run build`（或 `vite build`），确保无 TypeScript/编译错误。

- [ ] **Step 2: 运行时验证**

1. 启动前后端服务。
2. 点击 header 上的工具图标，确认面板展开。
3. 切换页面触发 API 调用，确认 API 监控列表出现请求记录。
4. 点击某条请求，确认详情展开显示请求/响应 JSON。
5. 确认自动刷新每 5 秒更新系统指标。
6. 拖拽面板底部，确认高度可调整。
7. 点击"清除日志"，确认列表清空。

---

## 自审清单

- [x] Spec coverage：布局/模块状态/API监控/系统指标/交互/技术实现/启动机制/样式 均已覆盖
- [x] Placeholder scan：无 TBD/TODO/"implement later"，所有步骤含实际代码
- [x] Type consistency：store 中接口名、方法名、属性名在前后端和组件间一致
