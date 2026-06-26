<template>
  <div class="metrics">
    <h4 class="section-title">系统指标</h4>
    <div class="metric-card">
      <div class="metric-label">前端内存</div>
      <div class="metric-value">{{ formatBytes(store.metrics.frontendMemory?.usedJSHeapSize) }}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">后端内存 (RSS)</div>
      <div class="metric-value">{{ formatBytes(store.metrics.backendMemory?.rss) }}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">API 调用频率</div>
      <div class="metric-value">{{ store.metrics.apiCallRate }} <span class="unit">/min</span></div>
    </div>
    <div class="metric-card">
      <div class="metric-label">4xx 错误</div>
      <div class="metric-value warn">{{ store.metrics.errorCount4xx }}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">5xx 错误</div>
      <div class="metric-value error">{{ store.metrics.errorCount5xx }}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">账号 / 在线</div>
      <div class="metric-value">{{ store.metrics.onlineAccounts }} / {{ store.metrics.totalAccounts }}</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">后端运行时间</div>
      <div class="metric-value">{{ formatUptime(store.metrics.uptime) }}</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useDebugStore } from '@/stores/debug'
const store = useDebugStore()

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

@media (max-width: 1023px) {
  .metrics { padding: 8px; gap: 6px; }
  .metric-card { padding: 6px 8px; }
  .metric-value { font-size: 12px; }
}

@media (max-width: 767px) {
  .metrics { padding: 8px; display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; }
  .section-title { grid-column: 1 / -1; margin-bottom: 2px; }
  .metric-card { padding: 6px 8px; }
  .metric-value { font-size: 12px; }
}
</style>
