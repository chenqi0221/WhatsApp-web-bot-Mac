<template>
  <div class="debug-panel-wrapper">
    <!-- 控制按钮，集成在 header-right 区域 -->
    <button
      class="debug-toggle-btn"
      :class="{ active: store.isOpen }"
      @click="store.togglePanel()"
      title="调试面板"
    >
      <el-icon :size="15"><Cpu /></el-icon>
      <span class="debug-badge" v-if="errorCount > 0">{{ errorCount }}</span>
    </button>

    <!-- 下拉面板 -->
    <div
      ref="panelRef"
      class="debug-panel"
      :class="[panelMode, { open: store.isOpen }]"
      :style="{ height: store.isOpen ? store.panelHeight + 'px' : '0px' }"
    >
      <!-- 面板控制栏 -->
      <div class="debug-panel-header">
        <div class="debug-title">
          <el-icon><Cpu /></el-icon>
          <span>开发调试面板</span>
          <span v-if="panelMode === 'compact'" class="mode-tag">紧凑</span>
        </div>
        <div class="debug-controls">
          <el-button
            size="small"
            :type="store.autoRefresh ? 'success' : 'default'"
            plain
            @click="store.toggleAutoRefresh()"
          >
            <el-icon><Timer /></el-icon>
            <span class="btn-text">{{ store.autoRefresh ? '自动刷新' : '刷新关' }}</span>
          </el-button>
          <el-button size="small" plain @click="refreshNow">
            <el-icon><Refresh /></el-icon>
            <span class="btn-text">刷新</span>
          </el-button>
          <div class="resize-hint">拖拽底部调整高度</div>
        </div>
      </div>

      <!-- 三栏内容区 -->
      <div class="debug-panel-body" v-show="store.isOpen">
        <div class="debug-col col-status">
          <DebugPanelModuleStatus />
        </div>
        <div class="debug-col col-api">
          <DebugPanelApiMonitor />
        </div>
        <div class="debug-col col-metrics">
          <DebugPanelMetrics />
        </div>
      </div>

      <!-- 拖拽调整高度条 -->
      <div
        class="resize-handle"
        v-show="store.isOpen"
        @mousedown="startResize"
      ></div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, provide, readonly } from 'vue'
import { Cpu, Timer, Refresh } from '@element-plus/icons-vue'
import { useDebugStore } from '@/stores/debug'
import { debugApi } from '@/api/tauri'
import DebugPanelModuleStatus from './DebugPanelModuleStatus.vue'
import DebugPanelApiMonitor from './DebugPanelApiMonitor.vue'
import DebugPanelMetrics from './DebugPanelMetrics.vue'

// 响应式断点配置（可根据需求调整）
const COMPACT_THRESHOLD = 480  // min_width：触发紧凑模式
const WIDE_THRESHOLD = 800     // max_width：展示完整布局

const props = defineProps<{ sidebarCollapsed?: boolean }>()

const store = useDebugStore()
const panelRef = ref<HTMLElement | null>(null)

const errorCount = computed(() => store.metrics.errorCount4xx + store.metrics.errorCount5xx)

// 面板自身宽度感知（替代 window.innerWidth）
const panelWidth = ref(0)
const panelMode = ref<'compact' | 'comfortable' | 'wide'>('wide')

let resizeObserver: ResizeObserver | null = null

function updatePanelMode(width: number) {
  panelWidth.value = width
  if (width <= COMPACT_THRESHOLD) {
    panelMode.value = 'compact'
  } else if (width >= WIDE_THRESHOLD) {
    panelMode.value = 'wide'
  } else {
    panelMode.value = 'comfortable'
  }
}

function initResizeObserver() {
  if (!panelRef.value) return
  resizeObserver = new ResizeObserver((entries) => {
    for (const entry of entries) {
      const width = entry.contentRect.width
      updatePanelMode(width)
    }
  })
  resizeObserver.observe(panelRef.value)
  // 初始化时立即计算一次
  updatePanelMode(panelRef.value.clientWidth)
}

// 向子组件提供面板模式
provide('debugPanelMode', readonly(panelMode))
provide('debugPanelWidth', readonly(panelWidth))

// 视口宽度仅用于面板定位（left/width），不用于内部布局
const viewportWidth = ref(window.innerWidth)

function updateViewport() {
  viewportWidth.value = window.innerWidth
}

const isMobileViewport = computed(() => viewportWidth.value < 768)

const panelLeft = computed(() => {
  if (isMobileViewport.value) return '0px'
  return props.sidebarCollapsed ? '64px' : '220px'
})

const panelWidthCss = computed(() => {
  if (isMobileViewport.value) return '100%'
  return props.sidebarCollapsed ? 'calc(100% - 64px)' : 'calc(100% - 220px)'
})

let metricsTimer: ReturnType<typeof setInterval> | null = null
let memoryTimer: ReturnType<typeof setInterval> | null = null

async function fetchBackendStats() {
  try {
    const result = await debugApi.getStats()
    if (result.success && result.data) {
      store.setBackendMetrics(result.data)
    }
  } catch (e) {
    // silently ignore
  }
}

function refreshNow() {
  store.updateFrontendMemory()
  fetchBackendStats()
}

function startTimers() {
  store.updateFrontendMemory()
  fetchBackendStats()

  if (metricsTimer) clearInterval(metricsTimer)
  if (memoryTimer) clearInterval(memoryTimer)

  metricsTimer = setInterval(() => {
    if (store.autoRefresh) {
      fetchBackendStats()
    }
  }, 5000)

  memoryTimer = setInterval(() => {
    if (store.autoRefresh) {
      store.updateFrontendMemory()
    }
  }, 3000)
}

function stopTimers() {
  if (metricsTimer) {
    clearInterval(metricsTimer)
    metricsTimer = null
  }
  if (memoryTimer) {
    clearInterval(memoryTimer)
    memoryTimer = null
  }
}

// 高度拖拽调整
let resizing = false
let startY = 0
let startHeight = 400

function startResize(e: MouseEvent) {
  resizing = true
  startY = e.clientY
  startHeight = store.panelHeight
  document.addEventListener('mousemove', onResizeMove)
  document.addEventListener('mouseup', onResizeUp)
}

function onResizeMove(e: MouseEvent) {
  if (!resizing) return
  const delta = e.clientY - startY
  store.setPanelHeight(startHeight + delta)
}

function onResizeUp() {
  resizing = false
  document.removeEventListener('mousemove', onResizeMove)
  document.removeEventListener('mouseup', onResizeUp)
}

// 模块状态更新
function updateModuleStatuses() {
  const statuses = [
    { name: '账号管理', type: 'frontend' as const, status: 'normal' as const },
    { name: '群发消息', type: 'frontend' as const, status: 'normal' as const },
    { name: '自动回复', type: 'frontend' as const, status: 'normal' as const },
    { name: '定时任务', type: 'frontend' as const, status: 'normal' as const },
    { name: '联系人管理', type: 'frontend' as const, status: 'normal' as const },
    { name: '数据统计', type: 'frontend' as const, status: 'normal' as const },
    { name: '数据库', type: 'backend' as const, status: 'normal' as const },
    { name: '广播服务', type: 'backend' as const, status: 'normal' as const },
    { name: 'WhatsApp客户端', type: 'backend' as const, status: 'normal' as const },
  ]
  store.updateModuleStatuses(statuses)
}

onMounted(() => {
  startTimers()
  updateModuleStatuses()
  window.addEventListener('resize', updateViewport)
  initResizeObserver()
})

onUnmounted(() => {
  stopTimers()
  window.removeEventListener('resize', updateViewport)
  if (resizeObserver && panelRef.value) {
    resizeObserver.unobserve(panelRef.value)
    resizeObserver = null
  }
})
</script>

<style scoped>
.debug-panel-wrapper {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.debug-toggle-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-default);
  background: transparent;
  color: var(--text-secondary);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.2s;
  position: relative;
}

.debug-toggle-btn:hover {
  background: var(--accent-faint);
  color: var(--accent);
  border-color: var(--accent);
}

.debug-toggle-btn.active {
  background: var(--accent-faint);
  color: var(--accent);
  border-color: var(--accent);
}

.debug-badge {
  position: absolute;
  top: -4px;
  right: -4px;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 8px;
  background: #ef4444;
  color: #fff;
  font-size: 10px;
  font-weight: 600;
  display: flex;
  align-items: center;
  justify-content: center;
}

.debug-panel {
  position: fixed;
  top: calc(var(--header-height, 48px) + 6px);
  left: v-bind(panelLeft);
  width: v-bind(panelWidthCss);
  min-width: 0;
  max-width: 100%;
  max-height: calc(100vh - var(--header-height, 48px) - 12px);
  background: var(--header-bg);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border: 1px solid var(--header-border);
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-lg);
  overflow-y: auto;
  overflow-x: hidden;
  transition: height 0.25s ease;
  z-index: 100;
  display: flex;
  flex-direction: column;
}

/* ===== 面板头部 ===== */
.debug-panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 16px;
  border-bottom: 1px solid var(--header-border);
  flex-shrink: 0;
  gap: 8px;
}

.debug-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
  white-space: nowrap;
  flex-shrink: 0;
}

.mode-tag {
  font-size: 10px;
  font-weight: 500;
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--accent-faint);
  color: var(--accent);
  border: 1px solid var(--accent);
}

.debug-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  justify-content: flex-end;
}

.resize-hint {
  font-size: 11px;
  color: var(--text-secondary);
  margin-left: 8px;
  user-select: none;
  white-space: nowrap;
}

/* ===== 面板主体 ===== */
.debug-panel-body {
  display: flex;
  flex-wrap: wrap;
  align-content: flex-start;
  flex: 1;
  overflow: hidden;
  min-height: 0;
}

.debug-col {
  overflow-y: auto;
  overflow-x: hidden;
  border-right: 1px solid var(--header-border);
}

.debug-col:last-child {
  border-right: none;
}

/* ===== wide 模式（完整布局）>= 800px ===== */
.debug-panel.wide .debug-panel-header {
  flex-wrap: nowrap;
}

.debug-panel.wide .col-status {
  flex: 0 0 170px;
}

.debug-panel.wide .col-api {
  flex: 2 0 280px;
  min-width: 280px;
}

.debug-panel.wide .col-metrics {
  flex: 0 0 170px;
}

/* ===== comfortable 模式（过渡布局）480px - 799px ===== */
.debug-panel.comfortable .debug-panel-header {
  flex-wrap: wrap;
}

.debug-panel.comfortable .col-status {
  flex: 0 0 140px;
}

.debug-panel.comfortable .col-api {
  flex: 1 0 260px;
  min-width: 260px;
}

.debug-panel.comfortable .col-metrics {
  flex: 0 0 140px;
}

.debug-panel.comfortable .resize-hint {
  display: none;
}

/* ===== compact 模式（紧凑布局）<= 560px ===== */
.debug-panel.compact .debug-panel-header {
  flex-wrap: wrap;
  padding: 8px 12px;
}

.debug-panel.compact .debug-title {
  font-size: 13px;
}

.debug-panel.compact .btn-text {
  display: none;
}

.debug-panel.compact .resize-hint {
  display: none;
}

.debug-panel.compact .debug-panel-body {
  flex-direction: column;
  overflow-y: auto;
  overflow-x: hidden;
}

.debug-panel.compact .debug-col {
  flex: 1 1 0 !important;
  min-height: 100px !important;
  max-height: none !important;
  width: 100% !important;
  min-width: 0 !important;
  border-right: none;
  border-bottom: 1px solid var(--header-border);
}

.debug-panel.compact .debug-col:last-child {
  border-bottom: none;
}

/* ===== 移动端视口特殊处理（与面板宽度无关） ===== */
@media (max-width: 767px) {
  .debug-panel {
    border-radius: 0;
    top: var(--header-height, 48px);
    left: 0;
    width: 100vw;
  }
}

.resize-handle {
  height: 6px;
  background: transparent;
  cursor: row-resize;
  flex-shrink: 0;
  position: relative;
}

.resize-handle::after {
  content: '';
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 40px;
  height: 3px;
  border-radius: 2px;
  background: var(--border-default);
  transition: background 0.2s;
}

.resize-handle:hover::after {
  background: var(--accent);
}
</style>
