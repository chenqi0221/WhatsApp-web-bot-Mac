<template>
  <div class="broadcast-reports">
    <el-card class="filter-card">
      <template #header>
        <div class="card-header">
          <span>群发报告中心</span>
          <el-button type="primary" size="small" @click="loadReports">
            <el-icon><Refresh /></el-icon>
            刷新
          </el-button>
        </div>
      </template>

      <el-form :inline="true" :model="filters" class="filter-form">
        <el-form-item label="时间范围">
          <el-date-picker
            v-model="dateRange"
            type="daterange"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            value-format="YYYY-MM-DD"
            @change="handleDateChange"
          />
        </el-form-item>
        <el-form-item label="账号">
          <el-select v-model="filters.accountId" placeholder="全部账号" clearable style="width: 180px">
            <el-option
              v-for="account in accounts"
              :key="account.id"
              :label="account.name"
              :value="account.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="filters.status" placeholder="全部状态" clearable style="width: 120px">
            <el-option label="进行中" value="running" />
            <el-option label="已完成" value="completed" />
            <el-option label="已停止" value="stopped" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" @click="loadReports">查询</el-button>
          <el-button @click="resetFilters">重置</el-button>
        </el-form-item>
      </el-form>
    </el-card>

    <el-card class="overview-card" v-if="overview">
      <template #header>
        <span>发送概览</span>
      </template>
      <el-row :gutter="20">
        <el-col :span="6">
          <div class="overview-item">
            <div class="overview-value">{{ overview.today.tasks }}</div>
            <div class="overview-label">今日任务</div>
          </div>
        </el-col>
        <el-col :span="6">
          <div class="overview-item">
            <div class="overview-value">{{ overview.today.sent }}</div>
            <div class="overview-label">今日发送</div>
          </div>
        </el-col>
        <el-col :span="6">
          <div class="overview-item">
            <div class="overview-value">{{ overview.total.tasks }}</div>
            <div class="overview-label">累计任务</div>
          </div>
        </el-col>
        <el-col :span="6">
          <div class="overview-item">
            <div class="overview-value">{{ overview.total.sent }}</div>
            <div class="overview-label">累计发送</div>
          </div>
        </el-col>
      </el-row>
    </el-card>

    <el-card class="reports-card">
      <template #header>
        <span>报告列表</span>
      </template>

      <el-table :data="reports" v-loading="loading" stripe>
        <el-table-column prop="id" label="ID" width="80" />
        <el-table-column prop="account_name" label="账号" width="150" />
        <el-table-column label="发送统计" min-width="200">
          <template #default="{ row }">
            <el-space wrap>
              <el-tag type="info">目标: {{ row.target_count }}</el-tag>
              <el-tag type="success">成功: {{ row.sent_count }}</el-tag>
              <el-tag type="danger">失败: {{ row.failed_count }}</el-tag>
              <el-tag type="warning">跳过: {{ row.skipped_count }}</el-tag>
            </el-space>
          </template>
        </el-table-column>
        <el-table-column prop="successRate" label="成功率" width="100">
          <template #default="{ row }">
            <el-progress
              :percentage="parseFloat(row.successRate)"
              :status="parseFloat(row.successRate) >= 90 ? 'success' : parseFloat(row.successRate) >= 70 ? '' : 'exception'"
              :stroke-width="8"
            />
          </template>
        </el-table-column>
        <el-table-column prop="status" label="状态" width="100">
          <template #default="{ row }">
            <el-tag :type="getStatusType(row.status)">{{ getStatusLabel(row.status) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column prop="started_at" label="开始时间" width="180">
          <template #default="{ row }">
            {{ formatDate(row.started_at) }}
          </template>
        </el-table-column>
        <el-table-column label="操作" width="200" fixed="right">
          <template #default="{ row }">
            <el-button type="primary" size="small" @click="viewDetail(row.id)">详情</el-button>
            <el-button type="success" size="small" @click="exportReport(row.id, 'csv')">导出</el-button>
          </template>
        </el-table-column>
      </el-table>

      <el-empty v-if="!loading && reports.length === 0" description="暂无报告数据" />
    </el-card>

    <!-- 报告详情弹窗 -->
    <el-dialog
      v-model="detailVisible"
      title="群发报告详情"
      width="900px"
      destroy-on-close
    >
      <div v-if="currentReport" class="report-detail">
        <el-descriptions :column="3" border>
          <el-descriptions-item label="任务ID">{{ currentReport.task.id }}</el-descriptions-item>
          <el-descriptions-item label="账号">{{ currentReport.task.accountName }}</el-descriptions-item>
          <el-descriptions-item label="状态">
            <el-tag :type="getStatusType(currentReport.task.status)">{{ getStatusLabel(currentReport.task.status) }}</el-tag>
          </el-descriptions-item>
          <el-descriptions-item label="目标数量">{{ currentReport.task.targetCount }}</el-descriptions-item>
          <el-descriptions-item label="成功数量">{{ currentReport.task.sentCount }}</el-descriptions-item>
          <el-descriptions-item label="失败数量">{{ currentReport.task.failedCount }}</el-descriptions-item>
          <el-descriptions-item label="跳过数量">{{ currentReport.task.skippedCount }}</el-descriptions-item>
          <el-descriptions-item label="开始时间">{{ formatDate(currentReport.task.startedAt) }}</el-descriptions-item>
          <el-descriptions-item label="完成时间">{{ formatDate(currentReport.task.completedAt) }}</el-descriptions-item>
        </el-descriptions>

        <h4>状态分布</h4>
        <el-row :gutter="20" class="stats-row">
          <el-col :span="8">
            <el-statistic title="成功率" :value="currentReport.summary.successRate" />
          </el-col>
          <el-col :span="8">
            <el-statistic title="失败率" :value="currentReport.summary.failedRate" />
          </el-col>
          <el-col :span="8">
            <el-statistic title="跳过率" :value="currentReport.summary.skippedRate" />
          </el-col>
        </el-row>

        <h4>发送明细</h4>
        <el-table :data="currentReport.details" max-height="400" stripe>
          <el-table-column prop="recipientPhone" label="电话号码" width="150" />
          <el-table-column prop="recipientName" label="姓名" width="120" />
          <el-table-column prop="status" label="状态" width="100">
            <template #default="{ row }">
              <el-tag :type="getDetailStatusType(row.status)">{{ getDetailStatusLabel(row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="skipReason" label="跳过原因" width="150" />
          <el-table-column prop="errorMessage" label="错误信息" min-width="200" show-overflow-tooltip />
          <el-table-column prop="sentAt" label="时间" width="180">
            <template #default="{ row }">
              {{ formatDate(row.sentAt) }}
            </template>
          </el-table-column>
        </el-table>

        <template v-if="currentReport.errors && currentReport.errors.length > 0">
          <h4>异常信息</h4>
          <el-alert
            v-for="(error, index) in currentReport.errors"
            :key="index"
            :title="error.recipient"
            :description="error.error"
            type="error"
            :closable="false"
            class="error-alert"
          />
        </template>
      </div>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, onMounted } from 'vue'
import { Refresh } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import { broadcastReportApi, getSessions } from '../api/tauri'
import type { BroadcastReport, BroadcastReportDetail } from '../api/tauri'

const loading = ref(false)
const reports = ref<BroadcastReport[]>([])
const overview = ref<any>(null)
const detailVisible = ref(false)
const currentReport = ref<BroadcastReportDetail | null>(null)
const accounts = ref<any[]>([])

const filters = reactive({
  startDate: '',
  endDate: '',
  accountId: '',
  status: '',
})

const dateRange = ref<[string, string] | null>(null)

function handleDateChange(val: [string, string] | null) {
  if (val) {
    filters.startDate = val[0]
    filters.endDate = val[1]
  } else {
    filters.startDate = ''
    filters.endDate = ''
  }
}

function resetFilters() {
  filters.startDate = ''
  filters.endDate = ''
  filters.accountId = ''
  filters.status = ''
  dateRange.value = null
  loadReports()
}

async function loadReports() {
  loading.value = true
  try {
    const res = await broadcastReportApi.getReports(filters)
    if (res.success) {
      reports.value = res.reports || []
    } else {
      ElMessage.error(res.error || '加载报告失败')
    }
  } catch (e) {
    ElMessage.error('加载报告失败')
  } finally {
    loading.value = false
  }
}

async function loadAccounts() {
  try {
    const res = await getSessions()
    if (res.success) {
      accounts.value = res.accounts || []
    }
  } catch (e) {
    console.error('Load accounts failed:', e)
  }
}

async function loadOverview() {
  try {
    const res = await broadcastReportApi.getOverview()
    if (res.success) {
      overview.value = res.overview
    }
  } catch (e) {
    console.error('Load overview failed:', e)
  }
}

async function viewDetail(id: number) {
  try {
    const res = await broadcastReportApi.getReportDetail(id)
    if (res.success) {
      currentReport.value = res.report
      detailVisible.value = true
    } else {
      ElMessage.error(res.error || '加载详情失败')
    }
  } catch (e) {
    ElMessage.error('加载详情失败')
  }
}

async function exportReport(id: number, format: 'json' | 'csv') {
  try {
    const res = await broadcastReportApi.exportReport(id, format)
    if (res.success) {
      if (format === 'csv') {
        // 下载 CSV 文件
        const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' })
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.download = `broadcast-report-${id}.csv`
        link.click()
      }
      ElMessage.success('导出成功')
    } else {
      ElMessage.error(res.error || '导出失败')
    }
  } catch (e) {
    ElMessage.error('导出失败')
  }
}

function getStatusType(status: string) {
  const map: Record<string, string> = {
    running: 'primary',
    completed: 'success',
    stopped: 'warning',
    failed: 'danger',
  }
  return map[status] || 'info'
}

function getStatusLabel(status: string) {
  const map: Record<string, string> = {
    running: '进行中',
    completed: '已完成',
    stopped: '已停止',
    failed: '失败',
  }
  return map[status] || status
}

function getDetailStatusType(status: string) {
  const map: Record<string, string> = {
    success: 'success',
    failed: 'danger',
    skipped: 'warning',
  }
  return map[status] || 'info'
}

function getDetailStatusLabel(status: string) {
  const map: Record<string, string> = {
    success: '成功',
    failed: '失败',
    skipped: '跳过',
  }
  return map[status] || status
}

function formatDate(date: string | null) {
  if (!date) return '-'
  return new Date(date).toLocaleString('zh-CN')
}

onMounted(() => {
  loadAccounts()
  loadReports()
  loadOverview()
})
</script>

<style scoped>
.broadcast-reports {
  padding: 20px;
}

.filter-card {
  margin-bottom: 20px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.overview-card {
  margin-bottom: 20px;
}

.overview-item {
  text-align: center;
  padding: 20px;
}

.overview-value {
  font-size: 32px;
  font-weight: bold;
  color: #409eff;
}

.overview-label {
  margin-top: 8px;
  color: #666;
}

.reports-card {
  margin-bottom: 20px;
}

.report-detail h4 {
  margin: 20px 0 10px;
  padding-bottom: 8px;
  border-bottom: 1px solid #eee;
}

.stats-row {
  margin: 20px 0;
}

.error-alert {
  margin-bottom: 10px;
}
</style>
