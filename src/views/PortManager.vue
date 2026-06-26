<template>
  <div class="port-manager">
    <div class="page-header">
      <h2 class="page-title">端口管理</h2>
      <el-button type="primary" @click="refreshAll" :loading="refreshing">
        <el-icon><Refresh /></el-icon>
        刷新
      </el-button>
    </div>

    <el-row :gutter="20">
      <el-col :span="12">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>当前端口状态</span>
            </div>
          </template>

          <div v-if="currentPorts.backend" class="port-item">
            <div class="port-info">
              <span class="port-label">后端端口</span>
              <span class="port-number">{{ currentPorts.backend.port }}</span>
            </div>
            <el-tag :type="currentPorts.backend.status === 'available' ? 'success' : 'danger'" effect="dark" round>
              {{ currentPorts.backend.status === 'available' ? '可用' : '占用' }}
            </el-tag>
          </div>

          <div v-if="currentPorts.frontend" class="port-item">
            <div class="port-info">
              <span class="port-label">前端端口</span>
              <span class="port-number">{{ currentPorts.frontend.port }}</span>
            </div>
            <el-tag :type="currentPorts.frontend.status === 'available' ? 'success' : 'danger'" effect="dark" round>
              {{ currentPorts.frontend.status === 'available' ? '可用' : '占用' }}
            </el-tag>
          </div>

          <el-empty v-if="!currentPorts.backend && !currentPorts.frontend" description="暂无端口数据" />
        </el-card>
      </el-col>

      <el-col :span="12">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>端口检查</span>
            </div>
          </template>

          <div class="port-check-form">
            <el-input
              v-model="checkPortInput"
              placeholder="输入端口号"
              type="number"
              :min="1"
              :max="65535"
              @keyup.enter="handleCheckPort"
            >
              <template #append>
                <el-button @click="handleCheckPort" :loading="checking">
                  检查
                </el-button>
              </template>
            </el-input>
          </div>

          <div v-if="checkResult" class="check-result">
            <div class="result-item">
              <span class="result-label">端口</span>
              <span class="result-value">{{ checkResult.port }}</span>
            </div>
            <div class="result-item">
              <span class="result-label">状态</span>
              <el-tag :type="checkResult.status === 'available' ? 'success' : 'danger'" effect="dark" round>
                {{ checkResult.status === 'available' ? '可用' : '占用' }}
              </el-tag>
            </div>
            <div v-if="checkResult.error" class="result-item">
              <span class="result-label">信息</span>
              <span class="result-error">{{ checkResult.error }}</span>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="20" style="margin-top: 20px;">
      <el-col :span="24">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>端口扫描</span>
            </div>
          </template>

          <div class="scan-form">
            <el-form :inline="true">
              <el-form-item label="起始端口">
                <el-input v-model="scanStart" type="number" :min="1" :max="65535" style="width: 120px;" />
              </el-form-item>
              <el-form-item label="结束端口">
                <el-input v-model="scanEnd" type="number" :min="1" :max="65535" style="width: 120px;" />
              </el-form-item>
              <el-form-item>
                <el-button type="primary" @click="handleScan" :loading="scanning">
                  <el-icon><Search /></el-icon>
                  扫描
                </el-button>
              </el-form-item>
            </el-form>
          </div>

          <div v-if="scanResult" class="scan-result">
            <div class="result-section">
              <h4>可用端口 ({{ scanResult.available.length }})</h4>
              <div class="port-tags">
                <el-tag
                  v-for="port in scanResult.available"
                  :key="port"
                  type="success"
                  effect="plain"
                  class="port-tag"
                >
                  {{ port }}
                </el-tag>
                <el-empty v-if="scanResult.available.length === 0" description="无可用端口" />
              </div>
            </div>

            <div class="result-section">
              <h4>占用端口 ({{ scanResult.occupied.length }})</h4>
              <div class="port-tags">
                <el-tag
                  v-for="item in scanResult.occupied"
                  :key="item.port"
                  type="danger"
                  effect="plain"
                  class="port-tag"
                >
                  {{ item.port }}
                </el-tag>
                <el-empty v-if="scanResult.occupied.length === 0" description="无占用端口" />
              </div>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-row :gutter="20" style="margin-top: 20px;">
      <el-col :span="24">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>推荐可用端口</span>
            </div>
          </template>

          <div class="recommend-form">
            <el-form :inline="true">
              <el-form-item label="起始端口">
                <el-input v-model="recommendStart" type="number" :min="1" :max="65535" style="width: 120px;" />
              </el-form-item>
              <el-form-item label="数量">
                <el-input v-model="recommendCount" type="number" :min="1" :max="20" style="width: 120px;" />
              </el-form-item>
              <el-form-item>
                <el-button type="primary" @click="handleRecommend" :loading="recommending">
                  <el-icon><Star /></el-icon>
                  获取推荐
                </el-button>
              </el-form-item>
            </el-form>
          </div>

          <div v-if="recommendResult.length > 0" class="recommend-result">
            <div class="port-tags">
              <el-tag
                v-for="port in recommendResult"
                :key="port"
                type="success"
                effect="dark"
                class="port-tag"
              >
                {{ port }}
              </el-tag>
            </div>
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Refresh, Search, Star } from '@element-plus/icons-vue'

const API_BASE = 'http://127.0.0.1:3003'

const refreshing = ref(false)
const checking = ref(false)
const scanning = ref(false)
const recommending = ref(false)

const currentPorts = ref<any>({})
const checkPortInput = ref('')
const checkResult = ref<any>(null)

const scanStart = ref(3000)
const scanEnd = ref(3100)
const scanResult = ref<any>(null)

const recommendStart = ref(3000)
const recommendCount = ref(5)
const recommendResult = ref<number[]>([])

async function apiGet(path: string) {
  const res = await fetch(`${API_BASE}${path}`)
  return res.json()
}

async function loadPorts() {
  try {
    const res: any = await apiGet('/api/ports')
    if (res.success) {
      currentPorts.value = res.data.current || {}
    }
  } catch (e: any) {
    console.error('Failed to load ports:', e)
  }
}

async function handleCheckPort() {
  const port = parseInt(checkPortInput.value, 10)
  if (isNaN(port) || port < 1 || port > 65535) {
    ElMessage.warning('请输入有效的端口号 (1-65535)')
    return
  }

  checking.value = true
  try {
    const res: any = await apiGet(`/api/ports/check/${port}`)
    if (res.success) {
      checkResult.value = res.data
    } else {
      ElMessage.error(res.error || '检查失败')
    }
  } catch (e: any) {
    ElMessage.error('检查失败: ' + e.message)
  } finally {
    checking.value = false
  }
}

async function handleScan() {
  const start = parseInt(scanStart.value as any, 10)
  const end = parseInt(scanEnd.value as any, 10)

  if (isNaN(start) || isNaN(end) || start < 1 || end > 65535 || start > end) {
    ElMessage.warning('请输入有效的端口范围')
    return
  }

  if (end - start > 200) {
    ElMessage.warning('扫描范围不能超过200个端口')
    return
  }

  scanning.value = true
  try {
    const res: any = await apiGet(`/api/ports/scan?start=${start}&end=${end}`)
    if (res.success) {
      scanResult.value = res.data
    } else {
      ElMessage.error(res.error || '扫描失败')
    }
  } catch (e: any) {
    ElMessage.error('扫描失败: ' + e.message)
  } finally {
    scanning.value = false
  }
}

async function handleRecommend() {
  const start = parseInt(recommendStart.value as any, 10)
  const count = parseInt(recommendCount.value as any, 10)

  if (isNaN(start) || start < 1 || start > 65535) {
    ElMessage.warning('请输入有效的起始端口')
    return
  }

  if (isNaN(count) || count < 1 || count > 20) {
    ElMessage.warning('数量必须在 1-20 之间')
    return
  }

  recommending.value = true
  try {
    const res: any = await apiGet(`/api/ports/recommend?start=${start}&count=${count}`)
    if (res.success) {
      recommendResult.value = res.data.recommended || []
    } else {
      ElMessage.error(res.error || '获取推荐失败')
    }
  } catch (e: any) {
    ElMessage.error('获取推荐失败: ' + e.message)
  } finally {
    recommending.value = false
  }
}

async function refreshAll() {
  refreshing.value = true
  try {
    await loadPorts()
    ElMessage.success('已刷新')
  } catch (e: any) {
    ElMessage.error('刷新失败: ' + e.message)
  } finally {
    refreshing.value = false
  }
}

onMounted(() => {
  loadPorts()
})
</script>

<style scoped>
.port-manager {
  padding: 24px 28px;
  max-width: 1200px;
  margin: 0 auto;
}

.page-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 24px;
}

.page-title {
  font-size: 22px;
  font-weight: 700;
  color: var(--text-primary);
  margin: 0;
}

.card-header {
  font-weight: bold;
}

.port-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px;
  border-radius: 12px;
  background: var(--bg-secondary);
  margin-bottom: 12px;
  border: 1px solid var(--border-default);
}

.port-item:last-child {
  margin-bottom: 0;
}

.port-info {
  display: flex;
  align-items: center;
  gap: 12px;
}

.port-label {
  font-size: 14px;
  color: var(--text-secondary);
  min-width: 80px;
}

.port-number {
  font-size: 20px;
  font-weight: 700;
  color: var(--text-primary);
  font-family: monospace;
}

.port-check-form {
  margin-bottom: 16px;
}

.check-result {
  padding: 16px;
  border-radius: 12px;
  background: var(--bg-secondary);
  border: 1px solid var(--border-default);
}

.result-item {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 8px;
}

.result-item:last-child {
  margin-bottom: 0;
}

.result-label {
  font-size: 14px;
  color: var(--text-secondary);
  min-width: 60px;
}

.result-value {
  font-size: 16px;
  font-weight: 600;
  color: var(--text-primary);
  font-family: monospace;
}

.result-error {
  font-size: 13px;
  color: #f56c6c;
}

.scan-form,
.recommend-form {
  margin-bottom: 16px;
}

.result-section {
  margin-bottom: 20px;
}

.result-section:last-child {
  margin-bottom: 0;
}

.result-section h4 {
  font-size: 14px;
  color: var(--text-secondary);
  margin: 0 0 12px 0;
  font-weight: 600;
}

.port-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.port-tag {
  font-family: monospace;
  font-size: 14px;
  padding: 6px 12px;
}

.recommend-result {
  padding: 16px;
  border-radius: 12px;
  background: var(--bg-secondary);
  border: 1px solid var(--border-default);
}
</style>
