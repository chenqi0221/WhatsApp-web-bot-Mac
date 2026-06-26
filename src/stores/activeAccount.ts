import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export const useActiveAccountStore = defineStore('activeAccount', () => {
    const activeAccountId = ref<string | null>(null)
    const activeAccountName = ref<string>('未选择')
    const activeAccountPhone = ref<string>('')
    const activeAccountLevel = ref<string>('NEW_ACCOUNT')

    const hasActive = computed(() => !!activeAccountId.value)

    function setActive(id: string | null) {
        activeAccountId.value = id
        if (!id) {
            activeAccountName.value = '未选择'
            activeAccountPhone.value = ''
            activeAccountLevel.value = 'NEW_ACCOUNT'
        }
    }

    function setActiveInfo(id: string, name: string, phone?: string, level?: string) {
        activeAccountId.value = id
        activeAccountName.value = name || id
        activeAccountPhone.value = phone || ''
        activeAccountLevel.value = level || 'NEW_ACCOUNT'
    }

    function getClientId(): string | null {
        return activeAccountId.value
    }

    function clear() {
        activeAccountId.value = null
        activeAccountName.value = '未选择'
        activeAccountPhone.value = ''
        activeAccountLevel.value = 'NEW_ACCOUNT'
    }

    return {
        activeAccountId,
        activeAccountName,
        activeAccountPhone,
        activeAccountLevel,
        hasActive,
        setActive,
        setActiveInfo,
        getClientId,
        clear,
    }
})