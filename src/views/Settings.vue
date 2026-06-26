<template>
  <div class="settings">
    <el-row :gutter="20">
      <el-col :span="24">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>浏览器环境</span>
            </div>
          </template>

          <div class="browser-reset">
            <p class="reset-desc">
              如果登录被限制或频繁掉线，可能是浏览器环境被标记。<br/>
              重置浏览器会清除所有缓存、Cookie 和会话数据，相当于全新浏览器。
            </p>
            <el-button
              type="danger"
              :loading="resetting"
              @click="confirmResetBrowser"
              class="reset-btn"
            >
              <el-icon><Delete /></el-icon>
              一键重置浏览器
            </el-button>
            <p class="reset-warning">
              <el-icon><Warning /></el-icon>
              重置后需要重新扫码登录所有账号
            </p>
          </div>
        </el-card>

        <el-card style="margin-top: 20px;">
          <template #header>
            <div class="card-header">
              <span>后端端口设置</span>
            </div>
          </template>

          <div class="port-setting">
            <p class="port-desc">
              修改后端服务监听的端口号。修改后需要重启后端才能生效。
            </p>
            <el-form label-position="top">
              <el-form-item label="后端端口">
                <el-input
                  v-model="serverPort"
                  placeholder="3003"
                  style="width: 200px;"
                />
              </el-form-item>
              <el-form-item>
                <el-button
                  type="primary"
                  :loading="savingPort"
                  @click="saveServerPort"
                >
                  <el-icon><RefreshRight /></el-icon>
                  保存端口
                </el-button>
              </el-form-item>
            </el-form>
            <p class="port-warning">
              <el-icon><Warning /></el-icon>
              保存后请点击「重启后端」使新端口生效
            </p>
          </div>
        </el-card>

        <el-card style="margin-top: 20px;">
          <template #header>
            <div class="card-header">
              <span>后端服务</span>
            </div>
          </template>

          <div class="backend-service">
            <p class="service-desc">
              如果后端出现异常或无法正常重启，可以使用以下按钮手动管理后端进程。
            </p>
            <div class="service-buttons">
              <el-button
                type="primary"
                :loading="restarting"
                @click="handleRestartBackend"
              >
                <el-icon><RefreshRight /></el-icon>
                重启后端
              </el-button>
              <el-button
                type="danger"
                :loading="killing"
                @click="confirmKillBackend"
              >
                <el-icon><CloseBold /></el-icon>
                强制杀掉后端
              </el-button>
            </div>
            <p v-if="killResult" class="kill-result">{{ killResult }}</p>
          </div>
        </el-card>

        <el-card style="margin-top: 20px;">
          <template #header>
            <div class="card-header">
              <span>关于</span>
            </div>
          </template>

          <div class="about">
            <h3>WhatsApp Bot</h3>
            <p>版本: 3.0.1</p>
            <p>基于 Tauri + Vue 3 + Rust</p>
            <p style="margin-top: 20px; color: #666;">
              这是一个 WhatsApp 自动化工具，支持群发消息、联系人管理等功能。
            </p>
          </div>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Delete, Warning, RefreshRight, CloseBold } from '@element-plus/icons-vue'
import { systemApi, backendApi, settingsApi } from '@/api/tauri'

const resetting = ref(false)
const restarting = ref(false)
const killing = ref(false)
const killResult = ref('')

const serverPort = ref('3003')
const savingPort = ref(false)

const loadServerPort = async () => {
    try {
        const result = await settingsApi.get('server_port')
        if (result.success && result.data && result.data.value) {
            serverPort.value = result.data.value
        }
    } catch (e: any) {
        // 未设置过则使用默认值
    }
}

const saveServerPort = async () => {
    const port = parseInt(serverPort.value, 10)
    if (isNaN(port) || port < 1 || port > 65535) {
        ElMessage.error('请输入有效的端口号（1-65535）')
        return
    }

    savingPort.value = true
    try {
        await settingsApi.set('server_port', String(port))
        ElMessage.success('端口已保存，重启后端后生效')
    } catch (e: any) {
        ElMessage.error('保存失败: ' + (e.message || '未知错误'))
    } finally {
        savingPort.value = false
    }
}

loadServerPort()

const confirmResetBrowser = async () => {
    try {
        await ElMessageBox.confirm(
            '确定要重置浏览器环境吗？\n\n这会清除所有缓存、Cookie 和登录会话，所有账号需要重新扫码登录。',
            '重置浏览器确认',
            {
                confirmButtonText: '确认重置',
                cancelButtonText: '取消',
                type: 'warning',
                confirmButtonClass: 'el-button--danger',
            }
        )

        resetting.value = true
        const result = await systemApi.resetBrowser()

        if (result.success) {
            ElMessage.success(result.message || '浏览器环境已重置')
        } else {
            ElMessage.error(result.error || '重置失败')
        }
    } catch (e: any) {
        if (e !== 'cancel') {
            ElMessage.error('重置失败: ' + (e.message || '未知错误'))
        }
    } finally {
        resetting.value = false
    }
}

const handleRestartBackend = async () => {
    restarting.value = true
    killResult.value = ''
    try {
        await backendApi.restart()
        ElMessage.success('后端正在重启，请稍候...')
    } catch (e: any) {
        ElMessage.error('重启失败: ' + (e.message || '未知错误'))
    } finally {
        restarting.value = false
    }
}

const confirmKillBackend = async () => {
    try {
        await ElMessageBox.confirm(
            '确定要强制杀掉后端进程吗？\n\n这会直接终止 Node.js 后端进程，不会自动重启。杀掉后需要手动点击「重启后端」来恢复。',
            '强制杀掉后端确认',
            {
                confirmButtonText: '确认杀掉',
                cancelButtonText: '取消',
                type: 'warning',
                confirmButtonClass: 'el-button--danger',
            }
        )

        killing.value = true
        killResult.value = ''
        const result = await backendApi.kill()
        killResult.value = '后端进程已终止。请点击「重启后端」恢复服务。'
        ElMessage.success('后端进程已强制终止')
    } catch (e: any) {
        if (e !== 'cancel') {
            ElMessage.error('操作失败: ' + (e.message || '未知错误'))
        }
    } finally {
        killing.value = false
    }
}
</script>

<style scoped>
.settings {
  padding: 24px 28px;
  max-width: 1200px;
  margin: 0 auto;
}

.settings :deep(.el-card) {
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: 16px;
  box-shadow: var(--shadow-md);
  transition: box-shadow 0.2s ease;
}

.settings :deep(.el-card:hover) {
  box-shadow: var(--shadow-lg);
}

.settings :deep(.el-card__header) {
  border-bottom-color: var(--border-default);
  padding: 16px 24px;
}

.settings :deep(.el-card__body) {
  padding: 20px 24px;
}

.card-header {
  font-weight: bold;
}

.level-info {
  background: var(--bg-secondary);
  border: 1px solid var(--border-default);
  padding: 20px;
  border-radius: 14px;
  line-height: 1.6;
  color: var(--text-secondary);
}

.about {
  text-align: center;
  padding: 20px;
}

.about h3 {
  margin-bottom: 10px;
}

.about p {
  color: var(--text-secondary);
  margin: 5px 0;
}

.browser-reset {
  padding: 10px;
}

.reset-desc {
  color: var(--text-secondary);
  line-height: 1.6;
  margin-bottom: 20px;
  font-size: 14px;
}

.reset-btn {
  width: 100%;
  margin-bottom: 12px;
}

.reset-warning {
  color: #e6a23c;
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
}

.backend-service {
  padding: 10px;
}

.service-desc {
  color: var(--text-secondary);
  line-height: 1.6;
  margin-bottom: 20px;
  font-size: 14px;
}

.service-buttons {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}

.kill-result {
  margin-top: 12px;
  padding: 10px 16px;
  background: var(--bg-secondary);
  border: 1px solid #e6a23c;
  border-radius: 10px;
  color: #e6a23c;
  font-size: 13px;
}

.port-setting {
  padding: 10px;
}

.port-desc {
  color: var(--text-secondary);
  line-height: 1.6;
  margin-bottom: 20px;
  font-size: 14px;
}

.port-warning {
  color: #e6a23c;
  font-size: 13px;
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 12px 0 0 0;
}
</style>
