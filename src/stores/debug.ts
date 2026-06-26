import { defineStore } from 'pinia'
import { ref } from 'vue'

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
        toggleAutoRefresh,
        updateFrontendMemory,
        updateModuleStatuses,
        setBackendMetrics,
        setPanelHeight,
    }
})
