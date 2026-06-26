<template>
  <div class="sent-contacts">
    <el-card>
      <template #header>
        <div class="card-header">
          <span>已群发联系人</span>
          <div class="header-actions">
            <el-select
              v-model="filterAccount"
              placeholder="全部账号"
              clearable
              style="width: 160px; margin-right: 12px;"
            >
              <el-option
                v-for="acc in accountOptions"
                :key="acc.value"
                :label="acc.label"
                :value="acc.value"
              />
            </el-select>
            <el-date-picker
              v-model="filterDateRange"
              type="daterange"
              range-separator="至"
              start-placeholder="开始日期"
              end-placeholder="结束日期"
              value-format="YYYY-MM-DD"
              style="margin-right: 12px;"
            />
            <el-select
              v-model="filterSendCount"
              placeholder="发送次数"
              clearable
              style="width: 130px; margin-right: 12px;"
            >
              <el-option label="1次" :value="1" />
              <el-option label="2-5次" :value="'2-5'" />
              <el-option label="6-10次" :value="'6-10'" />
              <el-option label="10次以上" :value="'10+'" />
            </el-select>
            <el-input
              v-model="searchQuery"
              placeholder="搜索电话号码或名字"
              clearable
              style="width: 200px; margin-right: 12px;"
            >
              <template #prefix>
                <el-icon><Search /></el-icon>
              </template>
            </el-input>
            <el-button type="primary" @click="loadData">
              <el-icon><Refresh /></el-icon>
              刷新
            </el-button>
          </div>
        </div>
      </template>

      <el-table
        :data="pagedContacts"
        v-loading="loading"
        style="width: 100%"
        border
      >
        <el-table-column type="index" :index="indexMethod" width="60" />
        <el-table-column prop="phone" label="电话号码" width="150" />
        <el-table-column prop="wa_id" label="WhatsApp ID" width="180" />
        <el-table-column prop="send_count" label="发送次数" width="100">
          <template #default="{ row }">
            <el-tag type="success">{{ row.send_count }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="last_sent_at" label="最后发送时间" width="180">
          <template #default="{ row }">
            {{ formatDate(row.last_sent_at) }}
          </template>
        </el-table-column>
        <el-table-column prop="last_broadcast_id" label="最后群发任务" width="120" />
        <el-table-column prop="last_account_id" label="发送账号" width="150" />
        <el-table-column label="操作" width="120" fixed="right">
          <template #default="{ row }">
            <el-button
              type="danger"
              size="small"
              @click="handleDelete(row)"
            >
              删除记录
            </el-button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pagination-wrapper">
        <el-pagination
          v-model:current-page="currentPage"
          v-model:page-size="pageSize"
          :page-sizes="[10, 20, 50, 100]"
          :total="filteredTotal"
          layout="total, sizes, prev, pager, next"
          @size-change="handleSizeChange"
          @current-change="handleCurrentChange"
        />
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Search, Refresh } from '@element-plus/icons-vue'
import { sentContactsApi, getSessions } from '@/api/tauri'

interface SentContact {
  id: number
  phone: string
  wa_id: string | null
  send_count: number
  last_sent_at: string
  last_broadcast_id: string | null
  last_account_id: string | null
}

interface AccountOption {
  label: string
  value: string
}

const loading = ref(false)
const contacts = ref<SentContact[]>([])
const searchQuery = ref('')
const filterAccount = ref('')
const filterDateRange = ref<[string, string] | null>(null)
const filterSendCount = ref<string | number>('')
const currentPage = ref(1)
const pageSize = ref(20)
const accountOptions = ref<AccountOption[]>([])

const filteredContacts = computed(() => {
  let result = contacts.value

  if (searchQuery.value) {
    const query = searchQuery.value.toLowerCase()
    result = result.filter(
      c =>
        c.phone.toLowerCase().includes(query) ||
        (c.wa_id && c.wa_id.toLowerCase().includes(query))
    )
  }

  if (filterAccount.value) {
    result = result.filter(c => c.last_account_id === filterAccount.value)
  }

  if (filterDateRange.value && filterDateRange.value.length === 2) {
    const [start, end] = filterDateRange.value
    const startTime = new Date(start + 'T00:00:00').getTime()
    const endTime = new Date(end + 'T23:59:59').getTime()
    result = result.filter(c => {
      const t = c.last_sent_at ? new Date(c.last_sent_at).getTime() : 0
      return t >= startTime && t <= endTime
    })
  }

  if (filterSendCount.value) {
    result = result.filter(c => {
      const count = c.send_count
      switch (filterSendCount.value) {
        case 1: return count === 1
        case '2-5': return count >= 2 && count <= 5
        case '6-10': return count >= 6 && count <= 10
        case '10+': return count > 10
        default: return true
      }
    })
  }

  return result
})

const filteredTotal = computed(() => filteredContacts.value.length)

const pagedContacts = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  const end = start + pageSize.value
  return filteredContacts.value.slice(start, end)
})

const indexMethod = (index: number) => {
  return (currentPage.value - 1) * pageSize.value + index + 1
}

const loadAccounts = async () => {
  try {
    const data = await getSessions()
    if (data && data.accounts) {
      accountOptions.value = data.accounts.map((a: any) => ({
        label: a.name || a.id,
        value: a.id,
      }))
    }
  } catch (e) {
    console.error('Failed to load accounts:', e)
  }
}

const loadData = async () => {
  loading.value = true
  try {
    const data = await sentContactsApi.getSentContacts()
    if (data.success) {
      contacts.value = data.contacts || []
    } else {
      ElMessage.error(data.error || '加载失败')
    }
  } catch (e: any) {
    ElMessage.error('加载失败: ' + e.message)
  } finally {
    loading.value = false
  }
}

const handleDelete = async (row: SentContact) => {
  try {
    await ElMessageBox.confirm(
      `确定要删除 ${row.phone} 的发送记录吗？`,
      '确认删除',
      { type: 'warning' }
    )
    const data = await sentContactsApi.deleteSentContact(row.id)
    if (data.success) {
      ElMessage.success('删除成功')
      loadData()
    } else {
      ElMessage.error(data.error || '删除失败')
    }
  } catch (e: any) {
    if (e !== 'cancel') {
      ElMessage.error('删除失败: ' + e.message)
    }
  }
}

const handleSizeChange = (val: number) => {
  pageSize.value = val
  currentPage.value = 1
}

const handleCurrentChange = (val: number) => {
  currentPage.value = val
}

const formatDate = (dateStr: string | null) => {
  if (!dateStr) return '-'
  return new Date(dateStr).toLocaleString('zh-CN')
}

onMounted(() => {
  loadAccounts()
  loadData()
})
</script>

<style scoped>
.sent-contacts {
  padding: 24px 28px;
  max-width: 1200px;
  margin: 0 auto;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-weight: bold;
}

.header-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.pagination-wrapper {
  margin-top: 20px;
  display: flex;
  justify-content: flex-end;
}
</style>
