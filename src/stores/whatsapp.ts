import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { whatsappApi } from '@/api/tauri'

function generateInstanceId(): string {
    return 'win_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 6)
}

function getInstanceIdFromUrl(): string | null {
    const params = new URLSearchParams(window.location.search)
    return params.get('instanceId')
}

function getClientIdFromUrl(): string | null {
    const params = new URLSearchParams(window.location.search)
    return params.get('clientId')
}

export const useWhatsAppStore = defineStore('whatsapp', () => {
    const status = ref('disconnected')
    const qr = ref('')
    // 优先使用 URL 中的 instanceId（新窗口会传递），否则生成新的
    const instanceId = ref<string>(getInstanceIdFromUrl() || generateInstanceId())
    const urlClientId = getClientIdFromUrl()
    let pollTimer: ReturnType<typeof setInterval> | null = null

    const isConnected = computed(() => status.value === 'ready')
    const isWaitingForQr = computed(() => status.value === 'qr')

    const connect = async (forceNew = false, clientId?: string) => {
        try {
            // 优先使用传入的 clientId，其次是 URL 中的 clientId
            const effectiveClientId = clientId || urlClientId || undefined
            const result: any = await whatsappApi.connect({ forceNew, clientId: effectiveClientId, instanceId: instanceId.value })
            if (result.success) {
                startPolling()
            }
            return result
        } catch (e) {
            console.error('Connect error:', e)
            throw e
        }
    }

    const disconnect = async () => {
        try {
            await whatsappApi.disconnect()
            status.value = 'disconnected'
            qr.value = ''
            stopPolling()
        } catch (e) {
            console.error('Disconnect error:', e)
        }
    }

    const checkStatus = async () => {
        try {
            const result: any = await whatsappApi.getStatus()
            status.value = result.status
            qr.value = result.qr || ''
        } catch (e) {
            console.error('Status check error:', e)
        }
    }

    const startPolling = () => {
        if (pollTimer) clearInterval(pollTimer)
        pollTimer = setInterval(checkStatus, 2000)
    }

    const stopPolling = () => {
        if (pollTimer) {
            clearInterval(pollTimer)
            pollTimer = null
        }
    }

    return {
        status,
        qr,
        instanceId,
        isConnected,
        isWaitingForQr,
        connect,
        disconnect,
        checkStatus,
        startPolling,
        stopPolling
    }
})
