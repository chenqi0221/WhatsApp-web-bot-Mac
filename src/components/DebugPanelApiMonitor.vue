<template>
  <div class="api-monitor" :class="panelMode">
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
import { ref, inject } from 'vue'
import { useDebugStore } from '@/stores/debug'
const store = useDebugStore()
const expandedId = ref<number | null>(null)

const panelMode = inject<'compact' | 'comfortable' | 'wide'>('debugPanelMode', 'wide')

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
.api-monitor { padding: 12px; display: flex; flex-direction: column; height: 100%; min-height: 0; }
.api-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; gap: 8px; flex-wrap: wrap; }
.section-title { font-size: 13px; font-weight: 600; color: var(--text-primary); }
.api-table { flex: 1; overflow-y: auto; overflow-x: auto; border: 1px solid var(--border-default); border-radius: 6px; min-height: 0; }
.api-row { display: grid; grid-template-columns: 60px 50px 1fr 60px 60px; gap: 8px; padding: 6px 10px; font-size: 12px; cursor: pointer; border-bottom: 1px solid var(--border-default); align-items: start; min-width: 0; }
.api-row.header { font-weight: 600; background: var(--bg-secondary); position: sticky; top: 0; z-index: 1; }
.api-row:hover { background: var(--accent-faint); }
.col-path { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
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

/* ===== comfortable 模式（过渡）===== */
.api-monitor.comfortable { padding: 10px; }
.api-monitor.comfortable .api-row { gap: 6px; padding: 5px 8px; font-size: 11px; }
.api-monitor.comfortable .api-detail pre { font-size: 10px; }

/* ===== compact 模式（紧凑）===== */
.api-monitor.compact { padding: 8px; }
.api-monitor.compact .api-header { margin-bottom: 6px; }
.api-monitor.compact .section-title { font-size: 12px; }
.api-monitor.compact .api-row { gap: 4px; padding: 4px 6px; font-size: 11px; min-width: 0; grid-template-columns: 46px 38px 1fr 48px 48px; }
.api-monitor.compact .col-time { font-size: 10px; }
.api-monitor.compact .api-detail pre { font-size: 10px; padding: 6px; }
</style>
