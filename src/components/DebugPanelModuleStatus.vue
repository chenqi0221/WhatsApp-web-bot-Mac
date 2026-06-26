<template>
  <div class="module-status" :class="panelMode">
    <h4 class="section-title">模块状态</h4>
    <div class="module-list">
      <div v-for="m in store.moduleStatuses" :key="m.name + m.type" class="module-item">
        <span class="status-dot" :class="m.status"></span>
        <span class="module-name">{{ m.name }}</span>
        <span class="module-type">{{ m.type === 'frontend' ? '前端' : '后端' }}</span>
      </div>
      <div v-if="store.moduleStatuses.length === 0" class="module-empty">暂无模块状态</div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { inject } from 'vue'
import { useDebugStore } from '@/stores/debug'
const store = useDebugStore()

const panelMode = inject<'compact' | 'comfortable' | 'wide'>('debugPanelMode', 'wide')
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
.module-name { flex: 1; color: var(--text-primary); min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.module-type { color: var(--text-secondary); font-size: 11px; flex-shrink: 0; }
.module-empty { padding: 12px 0; text-align: center; color: var(--text-secondary); font-size: 12px; }
</style>