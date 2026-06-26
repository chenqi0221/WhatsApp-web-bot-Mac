<template>
  <div class="messages">
    <el-row :gutter="20">
      <el-col :span="8">
        <el-card>
          <template #header>
            <div class="card-header">
              <span>聊天列表</span>
              <el-button size="small" @click="loadChats">
                <el-icon><Refresh /></el-icon>
              </el-button>
            </div>
          </template>
          <div class="chat-list" v-loading="chatsLoading">
            <div
              v-for="chat in chats"
              :key="chat.id"
              class="chat-item"
              :class="{ active: selectedChat?.id === chat.id }"
              @click="selectChat(chat)"
            >
              <div class="chat-name">{{ chat.name }}</div>
              <div class="chat-preview">{{ chat.lastMessage || '无消息' }}</div>
            </div>
            <el-empty v-if="!chatsLoading && chats.length === 0" description="暂无聊天记录" />
          </div>
        </el-card>
      </el-col>
      <el-col :span="16">
        <el-card v-if="selectedChat">
          <template #header>
            <div class="card-header">
              <span>{{ selectedChat.name }}</span>
            </div>
          </template>
          <div class="message-list" v-loading="loading">
            <div
              v-for="msg in messages"
              :key="msg.id"
              class="message-item"
              :class="{ self: msg.fromMe }"
            >
              <div class="message-content">{{ msg.body }}</div>
              <div class="message-time">{{ formatTime(msg.timestamp) }}</div>
            </div>
            <el-empty v-if="!loading && messages.length === 0" description="暂无消息" />
          </div>
          <div class="message-input">
            <el-input
              v-model="newMessage"
              placeholder="输入消息..."
              @keyup.enter="sendMessage"
            >
              <template #append>
                <el-button @click="sendMessage">发送</el-button>
              </template>
            </el-input>
          </div>
        </el-card>
        <el-empty v-else description="选择一个聊天查看消息" />
      </el-col>
    </el-row>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import { contactsApi, chatApi } from '@/api/tauri'

const chats = ref<any[]>([])
const selectedChat = ref<any>(null)
const messages = ref<any[]>([])
const newMessage = ref('')
const loading = ref(false)
const chatsLoading = ref(false)

const loadChats = async () => {
  chatsLoading.value = true
  try {
    const data = await contactsApi.getChats()
    chats.value = data.chats || []
  } catch (e) {
    console.error('Failed to load chats:', e)
    ElMessage.error('加载聊天列表失败')
  } finally {
    chatsLoading.value = false
  }
}

const selectChat = async (chat: any) => {
  selectedChat.value = chat
  loading.value = true
  try {
    const data = await chatApi.getChatMessages(chat.id, 50)
    messages.value = data.messages || []
  } catch (e) {
    console.error('Failed to load messages:', e)
    ElMessage.error('加载消息失败')
  } finally {
    loading.value = false
  }
}

const sendMessage = async () => {
  if (!newMessage.value.trim() || !selectedChat.value) return

  try {
    const data = await chatApi.send(selectedChat.value.id, newMessage.value)
    if (data.success) {
      newMessage.value = ''
      selectChat(selectedChat.value)
    } else {
      ElMessage.error(data.error || '发送失败')
    }
  } catch (e: any) {
    ElMessage.error('发送失败: ' + e.message)
  }
}

const formatTime = (timestamp: number) => {
  if (!timestamp) return ''
  return new Date(timestamp * 1000).toLocaleString()
}

onMounted(() => {
  loadChats()
})
</script>

<style scoped>
.messages {
  padding: 24px 28px;
  max-width: 1200px;
  margin: 0 auto;
}

.messages :deep(.el-card) {
  background: var(--card-bg);
  border: 1px solid var(--card-border);
  border-radius: 16px;
  box-shadow: var(--shadow-md);
  transition: box-shadow 0.2s ease;
}

.messages :deep(.el-card:hover) {
  box-shadow: var(--shadow-lg);
}

.messages :deep(.el-card__header) {
  border-bottom-color: var(--border-default);
  padding: 16px 24px;
}

.messages :deep(.el-card__body) {
  padding: 20px 24px;
}

.card-header {
  font-weight: bold;
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.chat-list {
  max-height: 600px;
  overflow-y: auto;
}
.chat-item {
  padding: 12px 16px;
  border-bottom: 1px solid var(--border-default);
  cursor: pointer;
  transition: background 0.2s ease;
}
.chat-item:hover, .chat-item.active {
  background: var(--bg-secondary);
}
.chat-name {
  font-weight: bold;
  margin-bottom: 4px;
  color: var(--text-primary);
}
.chat-preview {
  font-size: 12px;
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.message-list {
  max-height: 500px;
  overflow-y: auto;
  padding: 10px;
}
.message-item {
  margin-bottom: 10px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
}
.message-item.self {
  align-items: flex-end;
}
.message-content {
  background: var(--bg-secondary);
  color: var(--text-primary);
  padding: 10px 14px;
  border-radius: 12px;
  max-width: 70%;
}
.message-item.self .message-content {
  background: var(--accent);
  color: white;
}
.message-time {
  font-size: 11px;
  color: var(--text-muted);
  margin-top: 2px;
}
.message-input {
  margin-top: 10px;
}
</style>
