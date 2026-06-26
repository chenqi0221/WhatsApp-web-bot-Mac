<template>
  <div class="test-page">
    <h2>Tauri 命令测试</h2>
    <div class="test-section">
      <h3>环境检测</h3>
      <p>isTauriEnv: {{ isTauriEnv }}</p>
      <p>window.__TAURI_INTERNALS__: {{ hasTauriInternals }}</p>
      <p>window.__TAURI__: {{ hasTauri }}</p>
    </div>
    <div class="test-section">
      <h3>后端连接测试</h3>
      <el-button @click="testBackend" :loading="testing">测试后端连接</el-button>
      <div v-if="backendResult" class="result">
        <pre>{{ JSON.stringify(backendResult, null, 2) }}</pre>
      </div>
      <div v-if="backendError" class="error">
        {{ backendError }}
      </div>
    </div>
    <div class="test-section">
      <h3>账号列表测试</h3>
      <el-button @click="testAccounts" :loading="testingAccounts">测试获取账号</el-button>
      <div v-if="accountsResult" class="result">
        <pre>{{ JSON.stringify(accountsResult, null, 2) }}</pre>
      </div>
      <div v-if="accountsError" class="error">
        {{ accountsError }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { getStatus, getSessions } from '@/api/tauri'

const isTauriEnv = ref(false)
const hasTauriInternals = ref(false)
const hasTauri = ref(false)

const testing = ref(false)
const backendResult = ref<any>(null)
const backendError = ref('')

const testingAccounts = ref(false)
const accountsResult = ref<any>(null)
const accountsError = ref('')

onMounted(() => {
  const w = window as any
  isTauriEnv.value = !!(w.__TAURI_INTERNALS__ || w.__TAURI__)
  hasTauriInternals.value = !!w.__TAURI_INTERNALS__
  hasTauri.value = !!w.__TAURI__
})

async function testBackend() {
  testing.value = true
  backendResult.value = null
  backendError.value = ''
  try {
    const result = await getStatus()
    backendResult.value = result
  } catch (error: any) {
    backendError.value = error.message || String(error)
  } finally {
    testing.value = false
  }
}

async function testAccounts() {
  testingAccounts.value = true
  accountsResult.value = null
  accountsError.value = ''
  try {
    const result = await getSessions()
    accountsResult.value = result
  } catch (error: any) {
    accountsError.value = error.message || String(error)
  } finally {
    testingAccounts.value = false
  }
}
</script>

<style scoped>
.test-page {
  padding: 20px;
}
.test-section {
  margin-bottom: 30px;
  padding: 15px;
  border: 1px solid #ddd;
  border-radius: 8px;
}
.result {
  margin-top: 10px;
  padding: 10px;
  background: #f5f5f5;
  border-radius: 4px;
}
.error {
  margin-top: 10px;
  padding: 10px;
  background: #ffebee;
  color: #c62828;
  border-radius: 4px;
}
</style>
