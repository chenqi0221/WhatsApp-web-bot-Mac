<template>
  <div class="cloud-sync">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>云端同步</span>
          <el-tag v-if="syncStatus.enabled" type="success">已启用</el-tag>
          <el-tag v-else type="info">未启用</el-tag>
        </div>
      </template>

      <el-form :model="form" label-width="120px">
        <el-form-item label="GitHub Token">
          <el-input
            v-model="form.token"
            type="password"
            show-password
            placeholder="输入 GitHub Personal Access Token"
            style="width: 400px"
          />
          <el-button type="primary" @click="testConnection" :loading="testing">
            测试连接
          </el-button>
        </el-form-item>

        <el-form-item label="Gist ID">
          <el-input
            v-model="form.gistId"
            placeholder="可选，留空则自动创建"
            style="width: 400px"
          />
        </el-form-item>

        <el-form-item label="自动同步">
          <el-switch v-model="form.enabled" />
        </el-form-item>

        <el-form-item>
          <el-button type="primary" @click="saveConfig">保存配置</el-button>
        </el-form-item>
      </el-form>

      <el-divider />

      <div class="sync-actions">
        <el-button type="primary" @click="pushToCloud" :loading="syncing">
          <el-icon><Upload /></el-icon>
          推送到云端
        </el-button>
        <el-button type="warning" @click="pullFromCloud" :loading="syncing">
          <el-icon><Download /></el-icon>
          从云端拉取
        </el-button>
        <el-button type="success" @click="sync" :loading="syncing">
          <el-icon><Refresh /></el-icon>
          双向同步
        </el-button>
      </div>

      <el-divider />

      <div class="sync-status">
        <p><strong>同步状态：</strong>{{ syncStatus.syncInProgress ? '同步中...' : '空闲' }}</p>
        <p v-if="syncStatus.lastSyncAt"><strong>最后同步：</strong>{{ formatDate(syncStatus.lastSyncAt) }}</p>
        <p><strong>Gist ID：</strong>{{ syncStatus.gistId || '未设置' }}</p>
      </div>

      <el-alert
        v-if="lastResult"
        :title="lastResult.message"
        :type="lastResult.success ? 'success' : 'error'"
        :closable="false"
        show-icon
        style="margin-top: 16px"
      />
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Upload, Download, Refresh } from '@element-plus/icons-vue'
import { apiGet, apiPost } from '@/api/tauri'

interface SyncStatus {
  enabled: boolean
  gistId: string | null
  lastSyncAt: string | null
  syncInProgress: boolean
  configured: boolean
}

const form = ref({
  token: '',
  gistId: '',
  enabled: false,
})

const syncStatus = ref<SyncStatus>({
  enabled: false,
  gistId: null,
  lastSyncAt: null,
  syncInProgress: false,
  configured: false,
})

const testing = ref(false)
const syncing = ref(false)
const lastResult = ref<{ success: boolean; message: string } | null>(null)

const loadStatus = async () => {
  try {
    const data = await apiGet('/api/cloud-sync/status')
    if (data.success) {
      syncStatus.value = {
        enabled: data.enabled,
        gistId: data.gistId,
        lastSyncAt: data.lastSyncAt,
        syncInProgress: data.syncInProgress,
        configured: data.configured,
      }
      // 同时加载配置到表单
      form.value.token = data.token || ''
      form.value.gistId = data.gistId || ''
      form.value.enabled = data.enabled || false
    }
  } catch (e) {
    console.error('Load sync status error:', e)
  }
}

const testConnection = async () => {
  if (!form.value.token) {
    ElMessage.warning('请输入 GitHub Token')
    return
  }
  testing.value = true
  try {
    const data = await apiPost('/api/cloud-sync/test', { token: form.value.token })
    if (data.success) {
      ElMessage.success(`连接成功：${data.user.login}`)
    } else {
      ElMessage.error(data.error || '连接失败')
    }
  } catch (e: any) {
    ElMessage.error('测试失败: ' + e.message)
  } finally {
    testing.value = false
  }
}

const saveConfig = async () => {
  try {
    const data = await apiPost('/api/cloud-sync/config', {
      token: form.value.token,
      gistId: form.value.gistId || null,
      enabled: form.value.enabled,
    })
    if (data.success) {
      ElMessage.success('配置已保存')
      await loadStatus()
    } else {
      ElMessage.error(data.error || '保存失败')
    }
  } catch (e: any) {
    ElMessage.error('保存失败: ' + e.message)
  }
}

const pushToCloud = async () => {
  syncing.value = true
  try {
    const data = await apiPost('/api/cloud-sync/push')
    lastResult.value = {
      success: data.success,
      message: data.success ? `已推送 ${data.count} 位联系人到云端` : (data.error || '推送失败'),
    }
    if (data.success) ElMessage.success(lastResult.value.message)
    else ElMessage.error(lastResult.value.message)
    await loadStatus()
  } catch (e: any) {
    ElMessage.error('推送失败: ' + e.message)
  } finally {
    syncing.value = false
  }
}

const pullFromCloud = async () => {
  syncing.value = true
  try {
    const data = await apiPost('/api/cloud-sync/pull')
    lastResult.value = {
      success: data.success,
      message: data.success
        ? `已拉取 ${data.count} 位联系人（${data.added} 新增，${data.merged} 合并）`
        : (data.error || '拉取失败'),
    }
    if (data.success) ElMessage.success(lastResult.value.message)
    else ElMessage.error(lastResult.value.message)
    await loadStatus()
  } catch (e: any) {
    ElMessage.error('拉取失败: ' + e.message)
  } finally {
    syncing.value = false
  }
}

const sync = async () => {
  syncing.value = true
  try {
    const data = await apiPost('/api/cloud-sync/sync')
    lastResult.value = {
      success: data.success,
      message: data.success ? `同步完成，已推送 ${data.count} 位联系人` : (data.error || '同步失败'),
    }
    if (data.success) ElMessage.success(lastResult.value.message)
    else ElMessage.error(lastResult.value.message)
    await loadStatus()
  } catch (e: any) {
    ElMessage.error('同步失败: ' + e.message)
  } finally {
    syncing.value = false
  }
}

const formatDate = (dateStr: string | null) => {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleString('zh-CN')
}

onMounted(() => {
  loadStatus()
})
</script>

<style scoped>
.cloud-sync {
  padding: 24px 28px;
  max-width: 800px;
  margin: 0 auto;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: bold;
}

.sync-actions {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}

.sync-status {
  color: #666;
  line-height: 1.8;
}

.sync-status p {
  margin: 4px 0;
}
</style>
