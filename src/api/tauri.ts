function checkIsTauriEnv(): boolean {
    if (typeof window === 'undefined') return false
    const w = window as any
    // Tauri v1/v2 都会在 window 上挂载 __TAURI_INTERNALS__
    if (w.__TAURI_INTERNALS__) return true
    // 备选检测方式
    if (w.__TAURI__) return true
    // 检查是否处于 Tauri WebView 环境
    if (w.navigator?.userAgent?.includes('Tauri')) return true
    return false
}

const isTauriEnv = checkIsTauriEnv()
console.log('[tauri.ts] isTauriEnv:', isTauriEnv, 'window.__TAURI_INTERNALS__:', !!(window as any).__TAURI_INTERNALS__, 'window.__TAURI__:', !!(window as any).__TAURI__, 'userAgent:', (window as any).navigator?.userAgent)

const API_BASE = 'http://127.0.0.1:3003'

import { useDebugStore } from '@/stores/debug'

function debugLog(method: string, path: string, status: number | undefined, duration: number, request?: any, response?: any, error?: string) {
    console.log('[debugLog]', method, path, status, duration + 'ms')
    try {
        const store = useDebugStore()
        store.logApiRequest({ timestamp: Date.now(), method, path, status, duration, request, response, error })
        console.log('[debugLog] logged to store, total logs:', store.apiLogs.length)
    } catch (e) {
        console.error('[debugLog] failed:', e)
    }
}

// 全局拦截 fetch，记录直接调用的请求（如组件中直接使用 fetch）
if (typeof window !== 'undefined') {
    const originalFetch = window.fetch
    window.fetch = async function(input: RequestInfo | URL, init?: RequestInit) {
        const url = typeof input === 'string' ? input : input.toString()
        // 只拦截向后端 API 的请求
        if (url.includes('localhost:3003') || url.startsWith('/api/')) {
            const start = performance.now()
            const method = init?.method || 'GET'
            let path = url
            try {
                const urlObj = new URL(url, 'http://localhost:3003')
                path = urlObj.pathname + urlObj.search
            } catch {
                path = url
            }
            let body: any = undefined
            if (init?.body) {
                try {
                    body = JSON.parse(init.body as string)
                } catch {
                    body = init.body
                }
            }
            try {
                const response = await originalFetch.call(this, input, init)
                const duration = performance.now() - start
                let result: any = undefined
                try {
                    const clone = response.clone()
                    result = await clone.json()
                } catch {
                    // ignore non-json response
                }
                debugLog(method, path, response.status, duration, body, result)
                return response
            } catch (error: any) {
                const duration = performance.now() - start
                debugLog(method, path, 0, duration, body, undefined, error.message || String(error))
                throw error
            }
        }
        return originalFetch.call(this, input, init)
    }
}

async function tauriInvoke(cmd: string, args?: Record<string, unknown>) {
    const clientId = getClientId()
    const finalArgs = clientId ? { clientId: clientId, ...(args || {}) } : args
    console.log(`[tauriInvoke] Calling command: ${cmd}`, finalArgs)
    const start = performance.now()
    // 推断 HTTP 方法和路径用于日志记录
    let method = 'TAURI'
    let path = cmd
    if (cmd === 'proxy_get' && args && typeof args.path === 'string') {
        method = 'GET'
        path = args.path
    } else if (cmd === 'proxy_post' && args && typeof args.path === 'string') {
        method = 'POST'
        path = args.path
    }
    try {
        const { invoke } = await import('@tauri-apps/api/core')
        const result = (await invoke(cmd, finalArgs)) as any
        const duration = performance.now() - start
        console.log(`[tauriInvoke] Command ${cmd} result:`, result)
        // 记录到调试面板
        const body = args && (args as any).body
        const status = result && typeof result === 'object' && result.success === false ? 400 : 200
        debugLog(method, path, status, duration, body, result)
        if (typeof result === 'string') {
            try {
                return JSON.parse(result)
            } catch {
                return result
            }
        }
        return result
    } catch (error: any) {
        const duration = performance.now() - start
        console.error(`[tauriInvoke] Command ${cmd} failed:`, error)
        debugLog(method, path, 0, duration, args && (args as any).body, undefined, error.message || String(error))
        throw error
    }
}

let _activeClientId: string | null = null

function getClientId(): string | null {
    if (_activeClientId) return _activeClientId
    try {
        const params = new URLSearchParams(window.location.search)
        const cid = params.get('clientId')
        ;(window as any).__CLIENT_ID__ = cid
        ;(window as any).__URL_SEARCH__ = window.location.search
        return cid
    } catch {
        return null
    }
}

function setClientId(id: string | null) {
    _activeClientId = id
    ;(window as any).__CLIENT_ID__ = id
}

function appendClientId(path: string, overrideClientId?: string): string {
    const clientId = overrideClientId ?? getClientId()
    if (!clientId) return path
    const sep = path.includes('?') ? '&' : '?'
    return `${path}${sep}clientId=${encodeURIComponent(clientId)}`
}

export async function apiGet(path: string, overrideClientId?: string) {
    const start = performance.now()
    try {
        if (isTauriEnv) {
            // tauriInvoke 内部已记录日志；通过 args 传入 clientId 可覆盖全局值
            const args: any = { path }
            if (overrideClientId) args.clientId = overrideClientId
            return await tauriInvoke('proxy_get', args)
        }
        const url = appendClientId(path, overrideClientId)
        const res = await fetch(`${API_BASE}${url}`)
        const result = await res.json()
        debugLog('GET', path, res.status, performance.now() - start, undefined, result)
        return result
    } catch (error: any) {
        debugLog('GET', path, 0, performance.now() - start, undefined, undefined, error.message || String(error))
        throw error
    }
}

export async function apiPost(path: string, body?: Record<string, unknown>, overrideClientId?: string) {
    const start = performance.now()
    try {
        if (isTauriEnv) {
            // tauriInvoke 内部已记录日志
            const args: any = { path, body: body || {} }
            if (overrideClientId) args.clientId = overrideClientId
            return await tauriInvoke('proxy_post', args)
        }
        const url = appendClientId(path, overrideClientId)
        const res = await fetch(`${API_BASE}${url}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: body ? JSON.stringify(body) : undefined,
        })
        const result = await res.json()
        debugLog('POST', path, res.status, performance.now() - start, body, result)
        return result
    } catch (error: any) {
        debugLog('POST', path, 0, performance.now() - start, body, undefined, error.message || String(error))
        throw error
    }
}

async function apiPut(path: string, body?: Record<string, unknown>) {
    const start = performance.now()
    try {
        const url = appendClientId(path)
        const res = await fetch(`${API_BASE}${url}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: body ? JSON.stringify(body) : undefined,
        })
        const result = await res.json()
        debugLog('PUT', path, res.status, performance.now() - start, body, result)
        return result
    } catch (error: any) {
        debugLog('PUT', path, 0, performance.now() - start, body, undefined, error.message || String(error))
        throw error
    }
}

async function apiDelete(path: string) {
    const start = performance.now()
    try {
        const url = appendClientId(path)
        const res = await fetch(`${API_BASE}${url}`, { method: 'DELETE' })
        const result = await res.json()
        debugLog('DELETE', path, res.status, performance.now() - start, undefined, result)
        return result
    } catch (error: any) {
        debugLog('DELETE', path, 0, performance.now() - start, undefined, undefined, error.message || String(error))
        throw error
    }
}

export interface Account {
    id: string
    name: string
    phone: string
    level: string
    status: string
    dailySent: number
    dailyLimit: number
    totalSent: number
    totalFailed: number
    lastActive: string | null
    createdAt: string
    updatedAt: string
}

export interface AccountStats {
    accountId: string
    level: string
    dailySent: number
    dailyLimit: number
    remaining: number
    totalSent: number
    totalFailed: number
}

export interface LoginHistory {
    id: number
    account_id: string
    action: string
    detail: string | null
    created_at: string
}

export interface StatusData {
    status: string
    message: string
    clientId: string | null
    qr: string | null
    lastActive: string | null
    currentAccount: string | null
    accountLevel: string | null
}

export async function getStatus(): Promise<StatusData> {
    if (isTauriEnv) return tauriInvoke('get_status')
    return apiGet('/api/status')
}

export async function getSessions(): Promise<{ success: boolean; accounts: Account[]; total: number }> {
    if (isTauriEnv) return tauriInvoke('get_sessions')
    return apiGet('/api/accounts')
}

export async function getAccountDetail(id: string): Promise<{ success: boolean; account: Account; stats: AccountStats; loginHistory: LoginHistory[] }> {
    if (isTauriEnv) return tauriInvoke('get_account_detail', { id })
    return apiGet(`/api/accounts/${id}`)
}

export async function searchAccounts(query: string): Promise<{ success: boolean; accounts: Account[]; total: number }> {
    if (isTauriEnv) return tauriInvoke('search_accounts', { query })
    return apiGet(`/api/accounts/search?q=${encodeURIComponent(query)}`)
}

export async function createAccount(name: string, phone?: string): Promise<{ success: boolean; account: Account; accounts: Account[] }> {
    if (isTauriEnv) return tauriInvoke('create_account', { name, phone: phone || null })
    return apiPost('/api/accounts', { name, phone: phone || null })
}

export async function renameAccount(id: string, name: string): Promise<{ success: boolean }> {
    if (isTauriEnv) return tauriInvoke('rename_account', { id, name })
    return apiPost('/api/account/rename', { id, name })
}

export async function updateAccount(id: string, data: { name?: string; phone?: string; level?: string }): Promise<{ success: boolean; account: Account }> {
    if (isTauriEnv) {
        return tauriInvoke('update_account', {
            id,
            name: data.name || null,
            phone: data.phone || null,
            level: data.level || null,
        })
    }
    return apiPut(`/api/accounts/${id}`, data)
}

export async function deleteAccount(id: string): Promise<{ success: boolean; accounts: Account[] }> {
    if (isTauriEnv) return tauriInvoke('delete_account', { id })
    return apiDelete(`/api/accounts/${id}`)
}

export async function batchDeleteAccounts(ids: string[]): Promise<{ success: boolean; deleted: number; accounts: Account[] }> {
    if (isTauriEnv) return tauriInvoke('batch_delete_accounts', { ids })
    return apiPost('/api/accounts/batch-delete', { ids: ids as any })
}

export async function setAccountLevel(id: string, level: string): Promise<{ success: boolean; account: Account }> {
    if (isTauriEnv) return tauriInvoke('set_account_level', { id, level })
    return apiPut(`/api/accounts/${id}/level`, { level })
}

export async function getAccountStats(id: string): Promise<{ success: boolean; stats: AccountStats }> {
    if (isTauriEnv) return tauriInvoke('get_account_stats', { id })
    return apiGet(`/api/accounts/${id}/stats`)
}

export async function getAccountHistory(id: string, limit?: number): Promise<{ success: boolean; history: LoginHistory[] }> {
    if (isTauriEnv) return tauriInvoke('get_account_history', { id, limit: limit || 20 })
    return apiGet(`/api/accounts/${id}/history?limit=${limit || 20}`)
}

export async function accountLogin(id: string): Promise<{ success: boolean; message: string }> {
    if (isTauriEnv) return tauriInvoke('proxy_post', { path: `/api/accounts/${id}/login` })
    return apiPost(`/api/accounts/${id}/login`)
}

export async function accountLogout(id: string): Promise<{ success: boolean; message: string }> {
    if (isTauriEnv) return tauriInvoke('proxy_post', { path: `/api/accounts/${id}/logout` })
    return apiPost(`/api/accounts/${id}/logout`)
}

export async function accountGetQr(id: string): Promise<{ success: boolean; status: string; qr: string | null }> {
    if (isTauriEnv) return tauriInvoke('proxy_get', { path: `/api/accounts/${id}/qr` })
    return apiGet(`/api/accounts/${id}/qr`)
}

export async function accountBatchLogin(ids: string[]): Promise<{ success: boolean; results: Array<{ clientId: string; status: string; error?: string }> }> {
    if (isTauriEnv) return tauriInvoke('proxy_post', { path: '/api/accounts/batch-login', body: { ids: ids as any } })
    return apiPost('/api/accounts/batch-login', { ids: ids as any })
}

export async function accountGetRateStats(id: string): Promise<{ success: boolean; stats: { sent: number; failed: number; dailyMax: number } }> {
    if (isTauriEnv) return tauriInvoke('proxy_get', { path: `/api/accounts/${id}/rate-stats` })
    return apiGet(`/api/accounts/${id}/rate-stats`)
}

export async function getRotationQueue(ids: string[]): Promise<{ success: boolean; queue: Array<{ id: string; name: string; dailyMax: number; remaining: number; level: string }> }> {
    if (isTauriEnv) return tauriInvoke('proxy_get', { path: `/api/broadcast/rotation-queue?ids=${ids.join(',')}` })
    return apiGet(`/api/broadcast/rotation-queue?ids=${ids.join(',')}`)
}

export async function connect(clientId: string): Promise<void> {
    if (isTauriEnv) {
        await tauriInvoke('connect', { clientId })
        return
    }
    await apiPost('/api/connect', { clientId, forceNew: false })
}

export async function disconnect(): Promise<void> {
    if (isTauriEnv) {
        await tauriInvoke('disconnect')
        return
    }
    await apiPost('/api/logout')
}

export async function logout(): Promise<void> {
    // logout 使用 disconnect 命令（它们都调用 /api/logout）
    if (isTauriEnv) {
        await tauriInvoke('disconnect')
        return
    }
    await apiPost('/api/logout')
}

/**
 * @deprecated 请使用 broadcastApi.start(options) 替代，它传递完整参数包括 targetType
 */
export async function sendMessage(clientId: string, numbers: string[], message: string): Promise<void> {
    if (isTauriEnv) {
        await tauriInvoke('send_message', { clientId, numbers, message })
        return
    }
    await apiPost('/api/broadcast', { clientId, manualNumbers: numbers.join(','), message })
}

export async function getContacts(clientId?: string): Promise<any> {
    if (isTauriEnv) return tauriInvoke('get_contacts')
    return apiGet('/api/contacts-list')
}

export async function getChats(): Promise<any> {
    if (isTauriEnv) return tauriInvoke('get_chats')
    return apiGet('/api/chats')
}

export async function exportContacts(): Promise<void> {
    if (isTauriEnv) {
        await tauriInvoke('export_contacts')
        return
    }
    const exportUrl = appendClientId('/api/export-contacts')
    const res = await fetch(`${API_BASE}${exportUrl}`)
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'contacts.csv'
    a.click()
    URL.revokeObjectURL(url)
}

/**
 * @deprecated 请使用 broadcastApi.start(options) 替代，它传递完整参数包括 targetType
 */
export async function startBroadcast(clientId: string, numbers: string[], message: string): Promise<any> {
    if (isTauriEnv) return tauriInvoke('start_broadcast', { clientId, numbers, message })
    return apiPost('/api/broadcast', { manualNumbers: numbers.join(','), message })
}

export async function stopBroadcast(): Promise<void> {
    if (isTauriEnv) {
        await tauriInvoke('stop_broadcast')
        return
    }
    await apiPost('/api/broadcast/stop')
}

export async function getBroadcastStatus(): Promise<any> {
    if (isTauriEnv) return tauriInvoke('get_broadcast_status')
    return apiGet('/api/broadcast-status')
}

export const whatsappApi = {
    async connect(opts: { forceNew?: boolean; clientId?: string; accountName?: string; instanceId?: string } = {}) {
        if (isTauriEnv) {
            return tauriInvoke('connect', {
                request: {
                    force_new: opts.forceNew || false,
                    client_id: opts.clientId || null,
                    account_name: opts.accountName || null,
                    instance_id: opts.instanceId || null,
                }
            })
        }
        return apiPost('/api/connect', {
            forceNew: opts.forceNew || false,
            clientId: opts.clientId || undefined,
            accountName: opts.accountName || undefined,
            instanceId: opts.instanceId || undefined,
        })
    },
    async disconnect() {
        if (isTauriEnv) return tauriInvoke('disconnect')
        return apiPost('/api/logout')
    },
    async getStatus() {
        if (isTauriEnv) return tauriInvoke('get_status')
        return apiGet('/api/status')
    },
}

export const systemApi = {
    async getSessions() {
        if (isTauriEnv) return tauriInvoke('get_sessions')
        return apiGet('/api/accounts')
    },
    async getDailyStats() {
        if (isTauriEnv) return tauriInvoke('get_daily_stats')
        return apiGet('/api/daily-stats')
    },
    async setAccountLevel(level: string) {
        if (isTauriEnv) return tauriInvoke('global_set_account_level', { level })
        return apiPost('/api/set-account-level', { level })
    },
    async resetBrowser() {
        if (isTauriEnv) return tauriInvoke('proxy_post', { path: '/api/reset-browser', body: {} })
        return apiPost('/api/reset-browser')
    },
}

export const settingsApi = {
    async get(key: string) {
        if (isTauriEnv) return tauriInvoke('proxy_get', { path: `/api/settings/${key}` })
        return apiGet(`/api/settings/${key}`)
    },
    async set(key: string, value: string) {
        if (isTauriEnv) return tauriInvoke('proxy_post', { path: `/api/settings/${key}`, body: { value } })
        return apiPut(`/api/settings/${key}`, { value })
    },
}

export const contactsApi = {
    async getContacts(clientId?: string) {
        const args: any = {}
        if (clientId) args.clientId = clientId
        if (isTauriEnv) return tauriInvoke('get_contacts', args)
        return apiGet('/api/contacts-list', clientId)
    },
    async getChats(clientId?: string) {
        const args: any = {}
        if (clientId) args.clientId = clientId
        if (isTauriEnv) return tauriInvoke('get_chats', args)
        return apiGet('/api/chats', clientId)
    },
    async getUnchatted(clientId?: string) {
        const args: any = {}
        if (clientId) args.clientId = clientId
        if (isTauriEnv) return tauriInvoke('get_unchatted_contacts', args)
        return apiGet('/api/contacts/unchatted', clientId)
    },
    async exportContacts() {
        if (isTauriEnv) return tauriInvoke('export_contacts')
        await exportContacts()
    },
}

export const broadcastApi = {
    async start(options: any, clientId?: string) {
        if (isTauriEnv) {
            const args: any = { options }
            if (clientId) args.clientId = clientId
            return tauriInvoke('start_broadcast', args)
        }
        return apiPost('/api/broadcast', options, clientId)
    },
    async stop(clientId?: string) {
        if (isTauriEnv) {
            const args: any = {}
            if (clientId) args.clientId = clientId
            return tauriInvoke('stop_broadcast', args)
        }
        return apiPost('/api/broadcast/stop', undefined, clientId)
    },
    async getStatus(clientId?: string) {
        const args: any = {}
        if (clientId) args.clientId = clientId
        if (isTauriEnv) return tauriInvoke('get_broadcast_status', args)
        return apiGet('/api/broadcast-status', clientId)
    },
}

export const concurrentBroadcastApi = {
    async start(options: any) {
        if (isTauriEnv) return tauriInvoke('proxy_post', { path: '/api/concurrent-broadcast', body: options })
        return apiPost('/api/concurrent-broadcast', options)
    },
    async stop(taskId?: string) {
        if (isTauriEnv) return tauriInvoke('proxy_post', { path: '/api/concurrent-broadcast/stop', body: { taskId } })
        return apiPost('/api/concurrent-broadcast/stop', { taskId })
    },
    async getStatus(taskId?: string) {
        const path = taskId ? `/api/concurrent-broadcast/status?taskId=${encodeURIComponent(taskId)}` : '/api/concurrent-broadcast/status'
        if (isTauriEnv) return tauriInvoke('proxy_get', { path })
        return apiGet(path)
    },
    async retry(taskId: string) {
        if (isTauriEnv) return tauriInvoke('proxy_post', { path: '/api/concurrent-broadcast/retry', body: { taskId } })
        return apiPost('/api/concurrent-broadcast/retry', { taskId })
    },
}

export const statsApi = {
    async getStats() {
        if (isTauriEnv) return tauriInvoke('proxy_get', { path: '/api/stats' })
        return apiGet('/api/stats')
    },
}

export const profileApi = {
    async getProfile(clientId?: string) {
        const args: any = {}
        if (clientId) args.clientId = clientId
        if (isTauriEnv) return tauriInvoke('get_profile', args)
        return apiGet('/api/profile', clientId)
    },
}

export const autoreplyApi = {
    async getRules() {
        if (isTauriEnv) return tauriInvoke('get_autoreply_rules')
        return apiGet('/api/auto-reply')
    },
    async addRule(data: { keyword: string; reply: string; matchType?: string }) {
        if (isTauriEnv) {
            return tauriInvoke('add_autoreply_rule', {
                keyword: data.keyword,
                reply: data.reply,
                match_type: data.matchType || null,
            })
        }
        return apiPost('/api/auto-reply', data)
    },
    async toggle(enabled: boolean) {
        if (isTauriEnv) return tauriInvoke('toggle_autoreply', { enabled })
        return apiPost('/api/auto-reply/toggle', { enabled })
    },
}

export const scheduleApi = {
    async getTasks() {
        if (isTauriEnv) return tauriInvoke('get_scheduled_tasks')
        return apiGet('/api/scheduled-tasks')
    },
    async createTask(data: { name: string; type: string; dailyTime?: string; time?: string; message: string; target: string }) {
        if (isTauriEnv) {
            return tauriInvoke('create_scheduled_task', {
                name: data.name,
                task_type: data.type,
                daily_time: data.dailyTime || null,
                time: data.time || null,
                message: data.message,
                target: data.target,
            })
        }
        return apiPost('/api/scheduled-tasks', data)
    },
}

export const chatApi = {
    async send(to: string, message: string) {
        if (isTauriEnv) return tauriInvoke('send_message_direct', { to, message })
        return apiPost('/api/send', { to, message })
    },
    async getChatMessages(chatId: string, limit: number = 50) {
        if (isTauriEnv) return tauriInvoke('get_chat_messages', { chatId, limit })
        return apiGet(`/api/chat/${chatId}`)
    },
    async markSeen(chatId: string) {
        if (isTauriEnv) return tauriInvoke('proxy_post', { path: `/api/chat/${chatId}/mark-seen` })
        return apiPost(`/api/chat/${chatId}/mark-seen`)
    },
    async pinChat(chatId: string, pin: boolean) {
        if (isTauriEnv) return tauriInvoke('proxy_post', { path: `/api/chat/${chatId}/pin`, body: { pin } })
        return apiPost(`/api/chat/${chatId}/pin`, { pin })
    },
    async archiveChat(chatId: string) {
        if (isTauriEnv) return tauriInvoke('proxy_post', { path: `/api/chat/${chatId}/archive` })
        return apiPost(`/api/chat/${chatId}/archive`)
    },
    async muteChat(chatId: string, unmute?: boolean) {
        if (isTauriEnv) return tauriInvoke('proxy_post', { path: `/api/chat/${chatId}/mute`, body: unmute ? { unmute: true } : {} })
        return apiPost(`/api/chat/${chatId}/mute`, unmute ? { unmute: true } : {})
    },
}

export interface ImportedContact {
    id: string
    name: string
    phone: string
    rawName: string
    source: string
    whatsappStatus?: 'yes' | 'no' | 'unchecked' | null
    checkedAt?: string | null
}

export interface BroadcastReport {
    id: number
    account_id: string
    account_name: string
    target_count: number
    sent_count: number
    failed_count: number
    skipped_count: number
    status: string
    started_at: string
    completed_at: string
    successRate: string
}

export interface BroadcastReportDetail {
    task: {
        id: number
        accountId: string
        accountName: string
        targetCount: number
        sentCount: number
        failedCount: number
        skippedCount: number
        status: string
        startedAt: string
        completedAt: string
    }
    summary: {
        total: number
        success: number
        failed: number
        skipped: number
        successRate: string
        failedRate: string
        skippedRate: string
    }
    details: Array<{
        id: number
        recipientPhone: string
        recipientName: string
        status: string
        skipReason: string
        errorMessage: string
        sentAt: string
    }>
    errors: Array<{ recipient: string; error: string }>
    skipReasons: Record<string, number>
}

export const importedContactsApi = {
    async scanCsv() {
        if (isTauriEnv) return tauriInvoke('proxy_get', { path: '/api/imported-contacts/scan-csv' })
        return apiGet('/api/imported-contacts/scan-csv')
    },
    async previewCsv(filePath: string) {
        if (isTauriEnv) return tauriInvoke('proxy_post', { path: '/api/imported-contacts/preview-csv', body: { filePath } })
        return apiPost('/api/imported-contacts/preview-csv', { filePath })
    },
    async importCsv(filePath: string, sessionId?: string) {
        if (isTauriEnv) return tauriInvoke('proxy_post', { path: '/api/imported-contacts/import', body: { filePath, sessionId } })
        return apiPost('/api/imported-contacts/import', { filePath, sessionId })
    },
    async previewContent(content: string, fileName?: string) {
        if (isTauriEnv) return tauriInvoke('proxy_post', { path: '/api/imported-contacts/preview-content', body: { content, fileName } })
        return apiPost('/api/imported-contacts/preview-content', { content, fileName })
    },
    async importContent(content: string, fileName?: string, sessionId?: string) {
        if (isTauriEnv) return tauriInvoke('proxy_post', { path: '/api/imported-contacts/import-content', body: { content, fileName, sessionId } })
        return apiPost('/api/imported-contacts/import-content', { content, fileName, sessionId })
    },
    async getImported(sessionId?: string) {
        if (isTauriEnv) return tauriInvoke('proxy_get', { path: `/api/imported-contacts?sessionId=${sessionId || 'default'}` })
        return apiGet(`/api/imported-contacts?sessionId=${sessionId || 'default'}`)
    },
    async clearImported(sessionId?: string) {
        if (isTauriEnv) return tauriInvoke('proxy_post', { path: '/api/imported-contacts/clear', body: { sessionId } })
        return apiPost('/api/imported-contacts/clear', { sessionId })
    },
    async checkWhatsApp(phone: string) {
        if (isTauriEnv) return tauriInvoke('proxy_post', { path: '/api/imported-contacts/check-whatsapp', body: { phone } })
        return apiPost('/api/imported-contacts/check-whatsapp', { phone })
    },
}

export const broadcastReportApi = {
    async getReports(filters?: { startDate?: string; endDate?: string; accountId?: string; status?: string }) {
        const query = new URLSearchParams()
        if (filters?.startDate) query.append('startDate', filters.startDate)
        if (filters?.endDate) query.append('endDate', filters.endDate)
        if (filters?.accountId) query.append('accountId', filters.accountId)
        if (filters?.status) query.append('status', filters.status)
        const queryStr = query.toString()
        const path = `/api/broadcast-reports${queryStr ? '?' + queryStr : ''}`
        if (isTauriEnv) return tauriInvoke('proxy_get', { path })
        return apiGet(path)
    },
    async getReportDetail(id: number) {
        const path = `/api/broadcast-reports/${id}`
        if (isTauriEnv) return tauriInvoke('proxy_get', { path })
        return apiGet(path)
    },
    async exportReport(id: number, format: 'json' | 'csv' = 'json') {
        const path = `/api/broadcast-reports/${id}/export?format=${format}`
        if (isTauriEnv) return tauriInvoke('proxy_get', { path })
        return apiGet(path)
    },
    async getOverview() {
        const path = '/api/broadcast-overview'
        if (isTauriEnv) return tauriInvoke('proxy_get', { path })
        return apiGet(path)
    },
}

export const sentContactsApi = {
    async getSentContacts() {
        if (isTauriEnv) return tauriInvoke('proxy_get', { path: '/api/sent-contacts' })
        return apiGet('/api/sent-contacts')
    },
    async deleteSentContact(id: number) {
        if (isTauriEnv) return tauriInvoke('proxy_post', { path: `/api/sent-contacts/${id}`, body: {} })
        return apiDelete(`/api/sent-contacts/${id}`)
    },
}

export const backendApi = {
    async checkHealth(): Promise<'alive' | 'dead'> {
        // Tauri 模式下使用 Rust 命令检测（避免 WebView fetch 限制）
        if (isTauriEnv) {
            try {
                const result = await tauriInvoke('check_backend_health')
                return result === 'alive' ? 'alive' : 'dead'
            } catch (e) {
                console.warn('[backendApi] Tauri health check failed:', e)
                return 'dead'
            }
        }
        // 浏览器开发模式用 fetch
        try {
            const controller = new AbortController()
            const timeout = setTimeout(() => controller.abort(), 2000)
            const healthUrl = appendClientId('/api/status')
            const res = await fetch(`${API_BASE}${healthUrl}`, {
                signal: controller.signal,
            })
            clearTimeout(timeout)
            if (res.ok) {
                await res.json()
                return 'alive'
            }
            return 'dead'
        } catch (e) {
            console.warn('[backendApi] health check failed:', e)
            return 'dead'
        }
    },
    async restart(): Promise<string> {
        if (isTauriEnv) {
            try {
                return await tauriInvoke('restart_backend') as string
            } catch (e) {
                console.warn('Tauri restart failed:', e)
            }
        }
        return 'restarting'
    },
    async kill(): Promise<string> {
        if (isTauriEnv) {
            try {
                return await tauriInvoke('kill_backend') as string
            } catch (e) {
                console.warn('Tauri kill failed:', e)
            }
        }
        return 'killed'
    },
}

export const debugApi = {
    async getStats() {
        if (isTauriEnv) return tauriInvoke('proxy_get', { path: '/api/debug/stats' })
        return apiGet('/api/debug/stats')
    },
}

export { getClientId, setClientId }
