<template>
    <div class="dashboard">
        <div class="page-header">
            <h2 class="page-title">仪表盘</h2>
            <el-button type="primary" @click="refreshAll" :loading="refreshing">
                <el-icon><Refresh /></el-icon>
                刷新
            </el-button>
        </div>

        <div class="account-cards-grid">
            <div
                v-for="card in accountCards"
                :key="card.id"
                class="account-card"
                :class="{ active: selectedAccountId === card.id }"
                @click="selectAccountCard(card.id)"
            >
                <div class="account-card-header">
                    <div class="avatar-wrapper">
                        <el-avatar :size="64" :src="card.avatarUrl || undefined">
                            {{ avatarFallbackFor(card.name, card.phone) }}
                        </el-avatar>
                        <span class="status-dot" :class="statusClassFor(card.status)"></span>
                    </div>
                    <div class="account-info">
                        <h4 class="account-name">{{ card.name || '未命名' }}</h4>
                        <p class="account-phone" v-if="card.phone">
                            <el-icon><Phone /></el-icon>
                            +{{ card.phone }}
                        </p>
                        <div class="account-meta">
                            <el-tag :type="statusTagTypeFor(card.status)" size="small" effect="dark">
                                {{ statusLabelFor(card.status) }}
                            </el-tag>
                            <span class="connected-time" v-if="card.connectedAt && card.status === 'ready'">
                                已在线 {{ connectedDurationFor(card.connectedAt) }}
                            </span>
                        </div>
                        <p class="account-level" v-if="card.accountLevel">
                            账号等级: <strong>{{ card.accountLevel }}</strong>
                        </p>
                    </div>
                    <div class="account-actions">
                        <el-button
                            v-if="card.status !== 'ready'"
                            type="primary"
                            size="small"
                            @click.stop="handleConnectCard(card.id)"
                            :loading="connectingId === card.id"
                            :disabled="connectingId && connectingId !== card.id"
                        >
                            连接
                        </el-button>
                        <el-button
                            v-else
                            type="danger"
                            size="small"
                            @click.stop="handleDisconnectCard(card.id)"
                            :loading="disconnectingId === card.id"
                            :disabled="disconnectingId && disconnectingId !== card.id"
                        >
                            断开
                        </el-button>
                        <el-button size="small" @click.stop="handleOpenNewWindow(card.id)">新窗口</el-button>
                    </div>
                </div>
                <div class="account-card-stats">
                    <div class="mini-stat">
                        <div class="mini-stat-icon chats-icon"><el-icon><ChatDotRound /></el-icon></div>
                        <div class="mini-stat-content">
                            <span class="mini-stat-value">{{ card.stats.chatCount }}</span>
                            <span class="mini-stat-label">聊天总数</span>
                        </div>
                    </div>
                    <div class="mini-stat">
                        <div class="mini-stat-icon contacts-icon"><el-icon><UserFilled /></el-icon></div>
                        <div class="mini-stat-content">
                            <span class="mini-stat-value">{{ card.stats.contactCount }}</span>
                            <span class="mini-stat-label">联系人数</span>
                        </div>
                    </div>
                    <div class="mini-stat">
                        <div class="mini-stat-icon groups-icon"><el-icon><Grid /></el-icon></div>
                        <div class="mini-stat-content">
                            <span class="mini-stat-value">{{ card.stats.groupCount }}</span>
                            <span class="mini-stat-label">群组数</span>
                        </div>
                    </div>
                    <div class="mini-stat">
                        <div class="mini-stat-icon sends-icon"><el-icon><Message /></el-icon></div>
                        <div class="mini-stat-content">
                            <span class="mini-stat-value">
                                {{ card.stats.dailyStats.sent }}<small>/{{ card.stats.dailyStats.dailyMax }}</small>
                            </span>
                            <span class="mini-stat-label">今日发送</span>
                        </div>
                    </div>
                </div>
                <div v-if="card.loading" class="card-loading-overlay">
                    <el-icon class="is-loading" :size="24"><Refresh /></el-icon>
                </div>
            </div>

            <div class="account-card add-account-card" @click="handleCreateAccount">
                <div class="add-account-content">
                    <el-icon :size="32"><Plus /></el-icon>
                    <span>新建账号</span>
                </div>
            </div>
        </div>

        <div class="feature-cards">
            <div class="feature-card">
                <div class="feature-card-header">
                    <div class="feature-icon broadcast-feature"><el-icon><Promotion /></el-icon></div>
                    <div class="feature-title-group">
                        <h4>群发消息</h4>
                        <el-tag v-if="broadcastProgress?.running" type="warning" size="small" effect="dark">运行中</el-tag>
                        <el-tag v-else size="small" type="info">待命</el-tag>
                    </div>
                </div>

                <el-select
                    v-model="selectedBroadcastTemplate"
                    placeholder="选择群发模板"
                    clearable
                    size="small"
                    class="template-select-full"
                    @change="onBroadcastTemplateChange"
                    :disabled="broadcastProgress?.running"
                >
                    <el-option
                        v-for="tpl in broadcastTemplates"
                        :key="tpl.id"
                        :label="tpl.name"
                        :value="tpl.id"
                    />
                </el-select>

                <div v-if="broadcastProgress?.running" class="card-progress">
                    <el-progress
                        :percentage="broadcastPercentage"
                        :stroke-width="12"
                        :status="broadcastProgressStatus"
                    />
                    <p class="card-progress-text">{{ broadcastProgress.current }}/{{ broadcastProgress.total }}</p>
                </div>

                <div class="feature-card-actions">
                    <el-button
                        v-if="broadcastProgress?.running"
                        type="danger"
                        size="small"
                        @click="handleStopBroadcast"
                        :loading="stoppingBroadcast"
                    >
                        停止群发
                    </el-button>
                    <el-button
                        v-else
                        type="primary"
                        size="small"
                        @click="handleQuickBroadcast"
                        :disabled="!activeTemplate || profile.status !== 'ready'"
                        :loading="startingBroadcast"
                    >
                        开始群发
                    </el-button>
                    <el-button size="small" @click="$router.push('/broadcast')">
                        完整功能
                    </el-button>
                </div>
            </div>

            <div class="feature-card">
                <div class="feature-card-header">
                    <div class="feature-icon autoreply-feature"><el-icon><Cpu /></el-icon></div>
                    <div class="feature-title-group">
                        <h4>自动回复</h4>
                        <el-switch
                            v-model="autoreplyEnabled"
                            size="small"
                            @change="handleToggleAutoreply"
                            :disabled="profile.status !== 'ready'"
                        />
                    </div>
                </div>

                <div class="feature-card-body">
                    <div class="card-stat-row">
                        <span class="card-stat-label">已配置规则</span>
                        <span class="card-stat-value">{{ autoreplyRules.length }} 条</span>
                    </div>

                    <div class="quick-add-form">
                        <el-input
                            v-model="newAutoreplyKeyword"
                            placeholder="关键词"
                            size="small"
                            :disabled="!autoreplyEnabled"
                        />
                        <el-input
                            v-model="newAutoreplyReply"
                            placeholder="回复内容"
                            size="small"
                            :disabled="!autoreplyEnabled"
                        />
                        <el-button
                            type="primary"
                            size="small"
                            @click="handleAddAutoreply"
                            :disabled="!newAutoreplyKeyword || !newAutoreplyReply || !autoreplyEnabled"
                            :loading="addingAutoreply"
                        >
                            添加
                        </el-button>
                    </div>
                </div>

                <div class="feature-card-actions">
                    <el-button size="small" @click="$router.push('/autoreply')">管理规则</el-button>
                </div>
            </div>

            <div class="feature-card">
                <div class="feature-card-header">
                    <div class="feature-icon schedule-feature"><el-icon><Clock /></el-icon></div>
                    <div class="feature-title-group">
                        <h4>定时任务</h4>
                    </div>
                </div>

                <div class="feature-card-body">
                    <div class="card-stat-row">
                        <span class="card-stat-label">待执行任务</span>
                        <span class="card-stat-value">{{ scheduledTasks.length }} 个</span>
                    </div>

                    <div v-if="nextScheduleTask" class="card-stat-row next-task">
                        <el-icon><Timer /></el-icon>
                        <span>下一次: {{ formatNextRun(nextScheduleTask.nextRun) }}</span>
                    </div>
                    <div v-else-if="scheduledTasks.length === 0" class="card-stat-row next-task empty-hint">
                        暂无定时任务
                    </div>

                    <div class="quick-add-form">
                        <el-input
                            v-model="newScheduleTime"
                            placeholder="时间 如 09:00"
                            size="small"
                        />
                        <el-input
                            v-model="newScheduleMsg"
                            placeholder="消息内容"
                            size="small"
                        />
                        <el-button
                            type="primary"
                            size="small"
                            @click="handleCreateSchedule"
                            :disabled="!newScheduleTime || !newScheduleMsg"
                            :loading="creatingSchedule"
                        >
                            创建
                        </el-button>
                    </div>
                </div>

                <div class="feature-card-actions">
                    <el-button size="small" @click="$router.push('/schedule')">管理任务</el-button>
                </div>
            </div>

            <div class="feature-card">
                <div class="feature-card-header">
                    <div class="feature-icon quick-feature"><el-icon><Connection /></el-icon></div>
                    <div class="feature-title-group">
                        <h4>快捷操作</h4>
                    </div>
                </div>

                <div class="feature-card-body">
                    <div class="quick-add-form">
                        <el-input
                            v-model="quickSendPhone"
                            placeholder="手机号"
                            size="small"
                        />
                        <el-input
                            v-model="quickSendMsg"
                            placeholder="消息内容"
                            size="small"
                        />
                        <el-button
                            type="primary"
                            size="small"
                            @click="handleQuickSend"
                            :disabled="!quickSendPhone || !quickSendMsg || profile.status !== 'ready'"
                            :loading="quickSending"
                        >
                            发送
                        </el-button>
                    </div>

                    <div class="quick-add-form">
                        <el-input
                            v-model="joinGroupLink"
                            placeholder="群邀请链接"
                            size="small"
                        />
                        <el-button
                            type="success"
                            size="small"
                            @click="handleJoinGroup"
                            :disabled="!joinGroupLink || profile.status !== 'ready'"
                            :loading="joiningGroup"
                        >
                            加入群组
                        </el-button>
                    </div>
                </div>

                <div class="feature-card-actions">
                    <el-button size="small" @click="handleExportContacts" :loading="exportingContacts">
                        <el-icon><Download /></el-icon>导出通讯录
                    </el-button>
                    <el-button size="small" @click="$router.push('/contacts')">联系人</el-button>
                </div>
            </div>

            <!-- 卡片1：系统状态监控 -->
            <div class="feature-card">
                <div class="feature-card-header">
                    <div class="feature-icon status-feature"><el-icon><Monitor /></el-icon></div>
                    <div class="feature-title-group">
                        <h4>系统状态监控</h4>
                    </div>
                </div>

                <div class="feature-card-body">
                    <div class="status-list">
                        <div class="status-item">
                            <span class="status-label-text">后端服务</span>
                            <div class="status-badge" :class="systemStatus.backend">
                                <el-icon v-if="systemStatus.backend === 'alive'"><CircleCheck /></el-icon>
                                <el-icon v-else-if="systemStatus.backend === 'dead'"><CircleClose /></el-icon>
                                <el-icon v-else><Refresh /></el-icon>
                                <span>{{ systemStatus.backend === 'alive' ? '在线' : systemStatus.backend === 'dead' ? '离线' : '检测中' }}</span>
                            </div>
                        </div>
                        <div class="status-item">
                            <span class="status-label-text">数据库连接</span>
                            <div class="status-badge" :class="systemStatus.dbConnected ? 'alive' : 'dead'">
                                <el-icon v-if="systemStatus.dbConnected"><CircleCheck /></el-icon>
                                <el-icon v-else><CircleClose /></el-icon>
                                <span>{{ systemStatus.dbConnected ? '正常' : '异常' }}</span>
                            </div>
                        </div>
                        <div class="status-item">
                            <span class="status-label-text">活跃账号</span>
                            <span class="status-value-text">{{ systemStatus.activeAccounts }} 个</span>
                        </div>
                    </div>
                </div>

                <div class="feature-card-actions">
                    <el-button size="small" @click="loadSystemStatus" :loading="loadingCards.system">
                        <el-icon><Refresh /></el-icon>刷新状态
                    </el-button>
                </div>
            </div>

            <!-- 卡片2：最近活动概览 -->
            <div class="feature-card">
                <div class="feature-card-header">
                    <div class="feature-icon activity-feature"><el-icon><List /></el-icon></div>
                    <div class="feature-title-group">
                        <h4>最近活动概览</h4>
                    </div>
                </div>

                <div class="feature-card-body">
                    <div v-if="loadingCards.activity" class="card-loading">
                        <el-skeleton :rows="3" animated />
                    </div>
                    <div v-else-if="recentBroadcasts.length === 0" class="card-stat-row empty-hint">
                        暂无群发记录
                    </div>
                    <div v-else class="activity-list">
                        <div
                            v-for="item in recentBroadcasts.slice(0, 5)"
                            :key="item.id"
                            class="activity-item"
                            @click="$router.push('/broadcast-reports')"
                        >
                            <div class="activity-main">
                                <span class="activity-time">{{ formatActivityTime(item.started_at || item.startedAt) }}</span>
                                <el-tag :type="getActivityStatusType(item.status)" size="small">
                                    {{ getActivityStatusLabel(item.status) }}
                                </el-tag>
                            </div>
                            <div class="activity-detail">
                                <span>{{ item.account_name || item.accountName || '未知账号' }}</span>
                                <span class="activity-count">
                                    {{ item.sent_count || item.sentCount || 0 }}/{{ item.target_count || item.targetCount || 0 }}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="feature-card-actions">
                    <el-button size="small" @click="$router.push('/broadcast-reports')">
                        查看全部
                    </el-button>
                </div>
            </div>

            <!-- 卡片3：快捷统计 -->
            <div class="feature-card">
                <div class="feature-card-header">
                    <div class="feature-icon stats-feature"><el-icon><TrendCharts /></el-icon></div>
                    <div class="feature-title-group">
                        <h4>快捷统计</h4>
                    </div>
                </div>

                <div class="feature-card-body">
                    <div v-if="loadingCards.stats" class="card-loading">
                        <el-skeleton :rows="2" animated />
                    </div>
                    <div v-else class="quick-stats-grid">
                        <div class="quick-stat-item">
                            <div class="quick-stat-icon"><el-icon><Message /></el-icon></div>
                            <div class="quick-stat-info">
                                <span class="quick-stat-value">{{ quickStats.weeklySent }}</span>
                                <span class="quick-stat-label">本周发送</span>
                            </div>
                        </div>
                        <div class="quick-stat-item">
                            <div class="quick-stat-icon"><el-icon><UserFilled /></el-icon></div>
                            <div class="quick-stat-info">
                                <span class="quick-stat-value">{{ quickStats.monthlyNewContacts }}</span>
                                <span class="quick-stat-label">本月新增联系人</span>
                            </div>
                        </div>
                        <div class="quick-stat-item full-width">
                            <div class="quick-stat-icon"><el-icon><DataLine /></el-icon></div>
                            <div class="quick-stat-info">
                                <div class="health-score-row">
                                    <span class="quick-stat-value">{{ quickStats.healthScore }}%</span>
                                    <el-progress
                                        :percentage="quickStats.healthScore"
                                        :stroke-width="8"
                                        :status="quickStats.healthScore >= 80 ? 'success' : quickStats.healthScore >= 50 ? '' : 'exception'"
                                        class="health-progress"
                                    />
                                </div>
                                <span class="quick-stat-label">账号健康度</span>
                            </div>
                        </div>
                    </div>
                </div>

                <div class="feature-card-actions">
                    <el-button size="small" @click="loadQuickStats" :loading="loadingCards.stats">
                        <el-icon><Refresh /></el-icon>刷新统计
                    </el-button>
                </div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onUnmounted } from 'vue'
import {
    Refresh, Phone, ChatDotRound, UserFilled, Grid, Message,
    Promotion, Cpu, Clock, Timer, Connection, Download, Plus,
    Monitor, List, TrendCharts, CircleCheck, CircleClose, DataLine,
} from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import {
    profileApi, contactsApi, broadcastApi,
    autoreplyApi, scheduleApi, chatApi,
    whatsappApi, getClientId, setClientId,
    backendApi, broadcastReportApi, accountGetRateStats,
    accountLogout,
} from '@/api/tauri'
import { exportContacts } from '@/api/tauri'
import { useAccountsStore } from '@/stores/accounts'
import { useWhatsAppStore } from '@/stores/whatsapp'
import { useActiveAccountStore } from '@/stores/activeAccount'

defineOptions({ name: 'Dashboard' })

const accountsStore = useAccountsStore()
const whatsappStore = useWhatsAppStore()
const activeAccountStore = useActiveAccountStore()

const NEW_ACCOUNT_MARKER = '__new__'

const TEMPLATES_KEY = 'broadcast_templates'

const profile = reactive<any>({
    status: 'disconnected',
    connectedAt: null,
    name: null,
    number: null,
    avatarUrl: null,
    accountLevel: null,
    dailyStats: { sent: 0, failed: 0, dailyMax: 30 },
})

const stats = reactive({
    chatCount: 0,
    contactCount: 0,
    groupCount: 0,
    dailyStats: { sent: 0, failed: 0, dailyMax: 30 },
})

const broadcastProgress = ref<any>(null)
const broadcastTemplates = ref<any[]>([])
const selectedBroadcastTemplate = ref('')
const activeTemplate = ref<any>(null)
const autoreplyEnabled = ref(false)
const autoreplyRules = ref<any[]>([])
const scheduledTasks = ref<any[]>([])

// 新增卡片数据
const systemStatus = reactive({
    backend: 'checking' as 'alive' | 'dead' | 'checking',
    dbConnected: true,
    activeAccounts: 0,
})
const recentBroadcasts = ref<any[]>([])
const quickStats = reactive({
    weeklySent: 0,
    monthlyNewContacts: 0,
    healthScore: 0,
})
const loadingCards = reactive({
    system: false,
    activity: false,
    stats: false,
})

const newAutoreplyKeyword = ref('')
const newAutoreplyReply = ref('')
const newScheduleTime = ref('')
const newScheduleMsg = ref('')
const quickSendPhone = ref('')
const quickSendMsg = ref('')
const joinGroupLink = ref('')

const selectedAccountId = ref('')
const connecting = ref(false)
const disconnecting = ref(false)
const connectingId = ref('')
const disconnectingId = ref('')
const accountCards = ref<any[]>([])

const refreshing = ref(false)
const stoppingBroadcast = ref(false)
const startingBroadcast = ref(false)
const addingAutoreply = ref(false)
const creatingSchedule = ref(false)
const quickSending = ref(false)
const joiningGroup = ref(false)
const exportingContacts = ref(false)

let pollTimer: ReturnType<typeof setInterval> | null = null

function statusClassFor(status: string) {
    if (status === 'ready') return 'online'
    if (status === 'qr') return 'qr'
    return 'offline'
}

function statusTagTypeFor(status: string) {
    if (status === 'ready') return 'success'
    if (status === 'qr') return 'warning'
    if (status === 'authenticated') return 'primary'
    return 'info'
}

function statusLabelFor(status: string) {
    switch (status) {
        case 'ready': return '已连接'
        case 'qr': return '等待扫码'
        case 'authenticated': return '认证中'
        case 'auth_failure': return '认证失败'
        default: return '未连接'
    }
}

function avatarFallbackFor(name?: string, number?: string) {
    if (name) return name.charAt(0).toUpperCase()
    if (number) return '+' + number.slice(-3)
    return 'WA'
}

function connectedDurationFor(connectedAt?: number) {
    if (!connectedAt) return ''
    const diff = Date.now() - connectedAt
    const mins = Math.floor(diff / 60000)
    const hours = Math.floor(mins / 60)
    if (hours > 0) return `${hours} 小时 ${mins % 60} 分钟`
    if (mins > 0) return `${mins} 分钟`
    return '刚刚'
}

// 保留原有 computed 以兼容下方功能卡片对当前活跃账号的引用
const statusClass = computed(() => statusClassFor(profile.status))
const statusTagType = computed(() => statusTagTypeFor(profile.status))
const statusLabel = computed(() => statusLabelFor(profile.status))
const avatarFallback = computed(() => avatarFallbackFor(profile.name, profile.number))
const connectedDuration = computed(() => connectedDurationFor(profile.connectedAt))

const broadcastPercentage = computed(() => {
    if (!broadcastProgress.value?.total) return 0
    return Math.round((broadcastProgress.value.current / broadcastProgress.value.total) * 100)
})

const broadcastProgressStatus = computed(() => {
    if (!broadcastProgress.value?.running && broadcastProgress.value?.current >= broadcastProgress.value?.total) {
        return 'success'
    }
    return undefined
})

const nextScheduleTask = computed(() => {
    return scheduledTasks.value
        .filter((t: any) => t.enabled && t.nextRun)
        .sort((a: any, b: any) => new Date(a.nextRun).getTime() - new Date(b.nextRun).getTime())[0] || null
})

function formatNextRun(dateStr: string) {
    if (!dateStr) return ''
    const d = new Date(dateStr)
    const now = new Date()
    const diff = d.getTime() - now.getTime()
    if (diff < 0) return '已过期'
    const mins = Math.floor(diff / 60000)
    if (mins < 60) return `${mins} 分钟后`
    const hours = Math.floor(mins / 60)
    const remainingMins = mins % 60
    if (hours < 24) return `${hours} 小时 ${remainingMins} 分钟后`
    return d.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function loadBroadcastTemplates() {
    try {
        const raw = localStorage.getItem(TEMPLATES_KEY)
        broadcastTemplates.value = raw ? JSON.parse(raw) : []
    } catch {
        broadcastTemplates.value = []
    }
}

function onBroadcastTemplateChange(templateId: string) {
    if (!templateId) {
        activeTemplate.value = null
        return
    }
    activeTemplate.value = broadcastTemplates.value.find((t) => t.id === templateId) || null
}

async function handleQuickBroadcast() {
    if (!activeTemplate.value) {
        ElMessage.warning('请先选择群发模板')
        return
    }
    startingBroadcast.value = true
    try {
        const tpl = activeTemplate.value
        const fd = tpl.formData || {}
        const res: any = await broadcastApi.start({
            message: fd.messages,
            interval: fd.interval || 10000,
            randomInterval: fd.randomInterval !== false,
            randomizeMsg: fd.randomizeMsg !== false,
            lengthRandomize: fd.lengthRandomize !== false,
            simulateTyping: fd.simulateTyping !== false,
            simulateMouse: fd.simulateMouse || false,
            respectHours: fd.respectHours !== false,
            randomPause: fd.randomPause !== false,
            excludeGroups: fd.excludeGroups !== false,
            personalize: fd.personalize !== false,
            targetType: fd.targetType || 'chats',
            manualNumbers: fd.manualNumbers || '',
            accountLevel: fd.accountLevel || 'new',
        })
        if (res && res.success) {
            ElMessage.success('群发已启动')
        } else {
            ElMessage.error((res && res.error) || '启动失败')
        }
    } catch (e: any) {
        ElMessage.error('启动失败: ' + e.message)
    } finally {
        startingBroadcast.value = false
    }
}

async function handleStopBroadcast() {
    stoppingBroadcast.value = true
    try {
        await broadcastApi.stop()
        broadcastProgress.value = { ...broadcastProgress.value, running: false }
        ElMessage.success('群发已停止')
    } catch (e: any) {
        ElMessage.error('停止失败: ' + e.message)
    } finally {
        stoppingBroadcast.value = false
    }
}

async function handleToggleAutoreply(val: boolean) {
    try {
        await autoreplyApi.toggle(val)
        ElMessage.success(val ? '自动回复已开启' : '自动回复已关闭')
    } catch (e: any) {
        autoreplyEnabled.value = !val
        ElMessage.error('操作失败: ' + e.message)
    }
}

async function handleAddAutoreply() {
    addingAutoreply.value = true
    try {
        const res: any = await autoreplyApi.addRule({
            keyword: newAutoreplyKeyword.value,
            reply: newAutoreplyReply.value,
            matchType: 'keyword',
        })
        if (res && res.success) {
            ElMessage.success('规则已添加')
            newAutoreplyKeyword.value = ''
            newAutoreplyReply.value = ''
            loadAutoreplyStatus()
        } else {
            ElMessage.error((res && res.error) || '添加失败')
        }
    } catch (e: any) {
        ElMessage.error('添加失败: ' + e.message)
    } finally {
        addingAutoreply.value = false
    }
}

async function handleCreateSchedule() {
    creatingSchedule.value = true
    try {
        const res: any = await scheduleApi.createTask({
            name: '定时消息',
            type: 'daily',
            dailyTime: newScheduleTime.value,
            message: newScheduleMsg.value,
            target: 'all',
        })
        if (res && res.success) {
            ElMessage.success('定时任务已创建')
            newScheduleTime.value = ''
            newScheduleMsg.value = ''
            loadScheduleTasks()
        } else {
            ElMessage.error((res && res.error) || '创建失败')
        }
    } catch (e: any) {
        ElMessage.error('创建失败: ' + e.message)
    } finally {
        creatingSchedule.value = false
    }
}

async function handleQuickSend() {
    quickSending.value = true
    try {
        const res: any = await chatApi.send(quickSendPhone.value + '@c.us', quickSendMsg.value)
        if (res && res.success) {
            ElMessage.success('消息已发送')
            quickSendMsg.value = ''
        } else {
            ElMessage.error((res && res.error) || '发送失败')
        }
    } catch (e: any) {
        ElMessage.error('发送失败: ' + e.message)
    } finally {
        quickSending.value = false
    }
}

async function handleJoinGroup() {
    joiningGroup.value = true
    try {
        const res = await fetch(appendClientIdToUrl('http://127.0.0.1:3003/api/join-group'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ inviteCode: joinGroupLink.value }),
        })
        const data = await res.json()
        if (data.success) {
            ElMessage.success('已加入群组')
            joinGroupLink.value = ''
        } else {
            ElMessage.error(data.error || '加入失败')
        }
    } catch (e: any) {
        ElMessage.error('加入失败: ' + e.message)
    } finally {
        joiningGroup.value = false
    }
}

function appendClientIdToUrl(url: string): string {
    const clientId = getClientId()
    if (!clientId) return url
    const sep = url.includes('?') ? '&' : '?'
    return `${url}${sep}clientId=${encodeURIComponent(clientId)}`
}

async function handleOpenNewWindow(accountId?: string) {
    const targetId = accountId || selectedAccountId.value
    if (!targetId) return

    const accounts = accountsStore.accounts
    const account = Array.isArray(accounts) ? accounts.find(a => a.id === targetId) : accounts?.value?.find(a => a.id === targetId)

    const isTauri = typeof window !== 'undefined' && !!(window as any).__TAURI_INTERNALS__
    console.log('[handleOpenNewWindow] accountId:', targetId, 'isTauri:', isTauri, 'account:', account?.name)

    if (isTauri) {
        try {
            console.log('[handleOpenNewWindow] importing @tauri-apps/api/core ...')
            const { invoke } = await import('@tauri-apps/api/core')
            console.log('[handleOpenNewWindow] invoke imported, calling create_account_window ...')
            const result = await invoke('create_account_window', {
                request: { client_id: targetId, account_name: account?.name || null }
            })
            console.log('[handleOpenNewWindow] result:', result)
            ElMessage.success('已在新窗口中打开账号')
        } catch (e: any) {
            console.error('[handleOpenNewWindow] Failed to create Tauri window:', e)
            ElMessage.error('创建新窗口失败: ' + (e?.message || String(e)))
        }
        return
    }

    const baseUrl = window.location.origin + window.location.pathname
    const newUrl = `${baseUrl}?clientId=${encodeURIComponent(targetId)}`
    window.open(newUrl, `whatsapp_${targetId}`, 'width=1400,height=900')
    ElMessage.success('已在新窗口中打开账号')
}

async function handleExportContacts() {
    exportingContacts.value = true
    try {
        await exportContacts()
        ElMessage.success('通讯录已导出')
    } catch (e: any) {
        ElMessage.error('导出失败: ' + e.message)
    } finally {
        exportingContacts.value = false
    }
}

async function loadAccounts() {
    try {
        await accountsStore.fetchAccounts()
    } catch (e) {
        console.error('Failed to load accounts:', e)
    }
}

function selectAccountCard(id: string) {
    if (!id || selectedAccountId.value === id) return
    selectedAccountId.value = id
    handleAccountSelect(id)
}

async function handleConnectCard(accountId: string) {
    if (!accountId) return
    if (selectedAccountId.value !== accountId) {
        selectedAccountId.value = accountId
        syncActiveAccount()
    }
    connectingId.value = accountId
    try {
        const res: any = await whatsappApi.connect({ clientId: accountId, forceNew: false })
        if (res && res.success) {
            syncActiveAccount()
            const card = accountCards.value.find(c => c.id === accountId)
            if (card) {
                card.status = 'qr'
            }
            ElMessage.success('正在连接，请等待')
            startFastPolling()
        } else {
            ElMessage.error((res && res.error) || '连接失败')
        }
    } catch (e: any) {
        ElMessage.error('连接失败: ' + (e.message || ''))
    } finally {
        connectingId.value = ''
        await accountsStore.fetchAccounts()
        loadAllAccountCards()
    }
}

async function handleDisconnectCard(accountId: string) {
    if (!accountId) return
    const card = accountCards.value.find(c => c.id === accountId)
    if (card && card.status !== 'ready') {
        ElMessage.warning('当前未连接')
        return
    }
    disconnectingId.value = accountId
    try {
        await accountLogout(accountId)
        if (selectedAccountId.value === accountId) {
            profile.status = 'disconnected'
            profile.connectedAt = null
            setClientId(null)
            activeAccountStore.clear()
            selectedAccountId.value = ''
            stopFastPolling()
        }
        if (card) {
            card.status = 'disconnected'
            card.connectedAt = undefined
        }
        ElMessage.success('已断开连接')
    } catch (e: any) {
        ElMessage.error('断开失败: ' + (e.message || ''))
    } finally {
        disconnectingId.value = ''
        await accountsStore.fetchAccounts()
        loadAllAccountCards()
    }
}

async function loadAllAccountCards() {
    const accounts = accountsStore.accounts || []
    if (accounts.length === 0) {
        accountCards.value = []
        return
    }

    // 保留已有数据避免闪烁
    const existingMap = new Map(accountCards.value.map(c => [c.id, c]))
    accountCards.value = accounts.map((acc: any) => {
        const existing = existingMap.get(acc.id)
        const base = {
            id: acc.id,
            name: acc.name || acc.id,
            phone: acc.phone || null,
            avatarUrl: acc.avatarUrl || null,
            status: acc.status || 'offline',
            connectedAt: acc.connectedAt || null,
            accountLevel: acc.level || null,
            stats: {
                chatCount: 0,
                contactCount: 0,
                groupCount: 0,
                dailyStats: { sent: 0, failed: 0, dailyMax: 30 },
            },
            loading: false,
        }
        if (existing) {
            return {
                ...existing,
                ...base,
                stats: existing.stats || base.stats,
            }
        }
        return base
    })

    // 并行加载每个 ready 账号的详细数据
    await Promise.all(
        accountCards.value.map(async (card) => {
            if (card.status !== 'ready') return
            card.loading = true
            try {
                const [profileData, chatsRes, contactsRes, rateRes]: any[] = await Promise.all([
                    profileApi.getProfile(card.id).catch(() => null),
                    contactsApi.getChats(card.id).catch(() => null),
                    contactsApi.getContacts(card.id).catch(() => null),
                    accountGetRateStats(card.id).catch(() => null),
                ])
                if (profileData) {
                    card.name = profileData.name || card.name
                    card.phone = profileData.number || card.phone
                    card.avatarUrl = profileData.avatarUrl || card.avatarUrl
                    card.status = profileData.status || card.status
                    card.connectedAt = profileData.connectedAt || card.connectedAt
                    card.accountLevel = profileData.accountLevel || card.accountLevel
                    if (profileData.dailyStats) {
                        card.stats.dailyStats = profileData.dailyStats
                    }
                }
                if (chatsRes?.chats) {
                    card.stats.chatCount = chatsRes.chats.length
                    card.stats.groupCount = chatsRes.chats.filter((c: any) => c.isGroup).length
                }
                if (contactsRes) {
                    card.stats.contactCount = contactsRes.total || contactsRes.contacts?.length || 0
                }
                if (rateRes?.stats) {
                    const { sent = 0, failed = 0, dailyMax = 30 } = rateRes.stats
                    card.stats.dailyStats = { sent, failed, dailyMax }
                }
            } catch (e) {
                console.error(`Failed to load card for ${card.id}:`, e)
            } finally {
                card.loading = false
            }
        })
    )
}

function handleAccountSelect(val: string) {
    if (val === NEW_ACCOUNT_MARKER) {
        selectedAccountId.value = ''
        handleCreateAccount()
        return
    }
    if (!val) return
    syncActiveAccount()

    const account = accountsStore.accounts?.find(a => a.id === val)
    if (account) {
        profile.name = account.name || val
        profile.number = account.phone || null
        profile.accountLevel = account.level || null
        profile.status = 'disconnected'
        profile.connectedAt = null
        profile.avatarUrl = null
    }

    loadProfile()
    loadStats()
}

function syncActiveAccount() {
    const id = selectedAccountId.value
    if (id) {
        setClientId(id)
        const accounts = accountsStore.accounts
        const account = Array.isArray(accounts) ? accounts.find(a => a.id === id) : accounts?.value?.find(a => a.id === id)
        activeAccountStore.setActiveInfo(id, account?.name || id, account?.phone, account?.level)
    } else {
        setClientId(null)
        activeAccountStore.clear()
    }
}

async function handleCreateAccount() {
    try {
        const { value: name } = await ElMessageBox.prompt('请输入新账号名称', '新建账号', {
            confirmButtonText: '确定',
            cancelButtonText: '取消',
            inputPattern: /\S+/,
            inputErrorMessage: '名称不能为空',
        })
        if (!name) return
        connecting.value = true
        const res: any = await whatsappApi.connect({ forceNew: true, accountName: name.trim() })
        if (res && res.success) {
            ElMessage.success('新账号已创建，请扫码登录')
            selectedAccountId.value = res.clientId || ''
            loadAccounts()
            // 启动快速轮询以实时获取认证状态
            startFastPolling()
        } else {
            ElMessage.error((res && res.error) || '创建失败')
        }
    } catch (e: any) {
        if (e !== 'cancel') {
            ElMessage.error('创建失败: ' + (e.message || ''))
        }
    } finally {
        connecting.value = false
    }
}

async function handleConnect() {
    if (!selectedAccountId.value) {
        ElMessage.warning('请先选择一个账号')
        return
    }
    connecting.value = true
    try {
        const res: any = await whatsappApi.connect({
            clientId: selectedAccountId.value,
            forceNew: false,
        })
        if (res && res.success) {
            syncActiveAccount()
            ElMessage.success('正在连接，请等待')
            // 启动快速轮询以实时获取认证状态
            startFastPolling()
        } else {
            ElMessage.error((res && res.error) || '连接失败')
        }
    } catch (e: any) {
        ElMessage.error('连接失败: ' + (e.message || ''))
    } finally {
        connecting.value = false
    }
}

async function handleDisconnect() {
    if (profile.status !== 'ready') {
        ElMessage.warning('当前未连接')
        return
    }
    disconnecting.value = true
    try {
        await whatsappApi.disconnect()
        profile.status = 'disconnected'
        profile.connectedAt = null
        setClientId(null)
        activeAccountStore.clear()
        selectedAccountId.value = ''
        stopFastPolling()
        ElMessage.success('已断开连接')
    } catch (e: any) {
        ElMessage.error('断开失败: ' + (e.message || ''))
    } finally {
        disconnecting.value = false
    }
}

function formatAccountLastUsed(account: any) {
    if (!account.lastUsed) return ''
    const d = new Date(account.lastUsed)
    const now = new Date()
    const diffDays = Math.floor((now.getTime() - d.getTime()) / 86400000)
    if (diffDays === 0) return '今天'
    if (diffDays === 1) return '昨天'
    if (diffDays < 7) return `${diffDays} 天前`
    return d.toLocaleDateString('zh-CN', { month: '2-digit', day: '2-digit' })
}

async function loadProfile() {
    try {
        const data: any = await profileApi.getProfile()
        const preservedName = profile.name
        const preservedPhone = profile.number
        Object.assign(profile, data)
        if (!profile.name && preservedName) profile.name = preservedName
        if (!profile.number && preservedPhone) profile.number = preservedPhone
        // 优先使用 accountsStore 中的账号等级（实时同步账号管理系统的修改）
        const currentAccountId = selectedAccountId.value
        if (currentAccountId) {
            const account = accountsStore.accounts?.find(a => a.id === currentAccountId)
            if (account && account.level) {
                profile.accountLevel = account.level
            }
        }
        if (data.dailyStats) {
            stats.dailyStats = data.dailyStats
        }
        // 同步到 accountCards，确保卡片状态实时更新
        if (selectedAccountId.value && data.status) {
            const card = accountCards.value.find(c => c.id === selectedAccountId.value)
            if (card) {
                card.status = data.status
                if (data.connectedAt !== undefined) card.connectedAt = data.connectedAt
                if (data.name) card.name = data.name
                if (data.number) card.phone = data.number
                if (data.avatarUrl) card.avatarUrl = data.avatarUrl
                if (data.accountLevel) card.accountLevel = data.accountLevel
                if (data.dailyStats) card.stats.dailyStats = data.dailyStats
            }
        }
    } catch (e) {
        console.error('Failed to load profile:', e)
    }
}

async function loadStats() {
    try {
        const [chatsRes, contactsRes]: any[] = await Promise.all([
            contactsApi.getChats(),
            contactsApi.getContacts(),
        ])
        if (chatsRes?.chats) {
            stats.chatCount = chatsRes.chats.length
            stats.groupCount = chatsRes.chats.filter((c: any) => c.isGroup).length
        }
        if (contactsRes) {
            stats.contactCount = contactsRes.total || contactsRes.contacts?.length || 0
        }
    } catch (e) {
        console.error('Failed to load stats:', e)
    }
}

async function loadBroadcastStatus() {
    try {
        const data: any = await broadcastApi.getStatus()
        broadcastProgress.value = data
    } catch (e) {
        console.error('Failed to load broadcast status:', e)
    }
}

async function loadAutoreplyStatus() {
    try {
        const data: any = await autoreplyApi.getRules()
        autoreplyEnabled.value = data.enabled
        autoreplyRules.value = data.rules || []
    } catch (e) {
        console.error('Failed to load autoreply status:', e)
    }
}

async function loadScheduleTasks() {
    try {
        const data: any = await scheduleApi.getTasks()
        scheduledTasks.value = data.tasks || []
    } catch (e) {
        console.error('Failed to load schedule tasks:', e)
    }
}

async function refreshAll() {
    refreshing.value = true
    try {
        loadBroadcastTemplates()
        await loadAccounts()
        await Promise.all([
            loadAllAccountCards(),
            loadBroadcastStatus(),
            loadAutoreplyStatus(),
            loadScheduleTasks(),
            loadSystemStatus(),
            loadRecentActivity(),
            loadQuickStats(),
        ])
        // 如果当前有选中账号，同步其数据到全局 profile/stats（供下方功能卡片使用）
        if (selectedAccountId.value) {
            const card = accountCards.value.find(c => c.id === selectedAccountId.value)
            if (card) {
                Object.assign(profile, {
                    status: card.status,
                    connectedAt: card.connectedAt,
                    name: card.name,
                    number: card.phone,
                    avatarUrl: card.avatarUrl,
                    accountLevel: card.accountLevel,
                    dailyStats: card.stats.dailyStats,
                })
                Object.assign(stats, card.stats)
            }
        }
    } finally {
        refreshing.value = false
    }
}

async function loadSystemStatus() {
    loadingCards.system = true
    try {
        const health = await backendApi.checkHealth()
        systemStatus.backend = health
        systemStatus.dbConnected = health === 'alive'
        const readyAccounts = accountsStore.accounts?.filter((a: any) => a.status === 'ready').length || 0
        systemStatus.activeAccounts = readyAccounts
    } catch (e) {
        console.error('Failed to load system status:', e)
        systemStatus.backend = 'dead'
        systemStatus.dbConnected = false
    } finally {
        loadingCards.system = false
    }
}

async function loadRecentActivity() {
    loadingCards.activity = true
    try {
        const res: any = await broadcastReportApi.getReports({ limit: '5' })
        recentBroadcasts.value = res.reports || res.data || []
    } catch (e) {
        console.error('Failed to load recent activity:', e)
        recentBroadcasts.value = []
    } finally {
        loadingCards.activity = false
    }
}

async function loadQuickStats() {
    loadingCards.stats = true
    try {
        const accountId = selectedAccountId.value
        if (accountId) {
            try {
                const rateRes: any = await accountGetRateStats(accountId)
                if (rateRes?.stats) {
                    const { sent = 0, failed = 0 } = rateRes.stats
                    quickStats.weeklySent = sent
                    const total = sent + failed
                    quickStats.healthScore = total > 0 ? Math.round((sent / total) * 100) : 100
                }
            } catch (e) {
                console.warn('Failed to load rate stats:', e)
                quickStats.weeklySent = stats.dailyStats.sent
                const total = stats.dailyStats.sent + stats.dailyStats.failed
                quickStats.healthScore = total > 0 ? Math.round((stats.dailyStats.sent / total) * 100) : 100
            }
        } else {
            quickStats.weeklySent = stats.dailyStats.sent
            const total = stats.dailyStats.sent + stats.dailyStats.failed
            quickStats.healthScore = total > 0 ? Math.round((stats.dailyStats.sent / total) * 100) : 100
        }
        quickStats.monthlyNewContacts = stats.contactCount
    } catch (e) {
        console.error('Failed to load quick stats:', e)
    } finally {
        loadingCards.stats = false
    }
}

function formatActivityTime(dateStr: string) {
    if (!dateStr) return ''
    const d = new Date(dateStr)
    const now = new Date()
    const diff = now.getTime() - d.getTime()
    const mins = Math.floor(diff / 60000)
    if (mins < 1) return '刚刚'
    if (mins < 60) return `${mins} 分钟前`
    const hours = Math.floor(mins / 60)
    if (hours < 24) return `${hours} 小时前`
    const days = Math.floor(hours / 24)
    if (days < 7) return `${days} 天前`
    return d.toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function getActivityStatusType(status: string) {
    switch (status) {
        case 'completed': return 'success'
        case 'running': return 'warning'
        case 'failed': return 'danger'
        case 'stopped': return 'info'
        default: return 'info'
    }
}

function getActivityStatusLabel(status: string) {
    switch (status) {
        case 'completed': return '已完成'
        case 'running': return '运行中'
        case 'failed': return '失败'
        case 'stopped': return '已停止'
        default: return status || '未知'
    }
}

let fastPollTimer: ReturnType<typeof setInterval> | null = null

function startPolling() {
    stopPolling()
    pollTimer = setInterval(async () => {
        if (profile.status === 'ready') {
            loadBroadcastStatus()
        }
        loadProfile()
        loadAutoreplyStatus()
        loadScheduleTasks()
    }, 5000)
}

function startFastPolling() {
    stopFastPolling()
    // 快速轮询：连接期间每1秒检查状态
    fastPollTimer = setInterval(async () => {
        await loadProfile()
        // 一旦达到 ready 或失败状态，停止快速轮询
        if (profile.status === 'ready' || profile.status === 'auth_failure') {
            stopFastPolling()
        }
    }, 1000)
}

function stopFastPolling() {
    if (fastPollTimer) {
        clearInterval(fastPollTimer)
        fastPollTimer = null
    }
}

function stopPolling() {
    if (pollTimer) {
        clearInterval(pollTimer)
        pollTimer = null
    }
}

onMounted(async () => {
    const urlClientId = getClientId()
    if (urlClientId) {
        selectedAccountId.value = urlClientId
        console.log('[Dashboard] Loaded clientId from URL:', urlClientId)
        syncActiveAccount()
    }
    await refreshAll()
    startPolling()
})

onUnmounted(() => {
    stopPolling()
    stopFastPolling()
})
</script>

<style scoped>
.dashboard {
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

.debug-client-id {
    padding: 8px 16px;
    border-radius: 8px;
    margin-bottom: 16px;
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    font-size: 13px;
}

.account-cards-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(380px, 1fr));
    gap: 20px;
    margin-bottom: 24px;
}

@media (max-width: 800px) {
    .account-cards-grid {
        grid-template-columns: 1fr;
    }
}

.account-card {
    background: var(--card-bg);
    border-radius: 16px;
    padding: 20px;
    box-shadow: var(--shadow-md);
    border: 1px solid var(--card-border);
    cursor: pointer;
    transition: box-shadow 0.2s, border-color 0.2s;
    position: relative;
    overflow: hidden;
}

.account-card:hover {
    box-shadow: var(--shadow-lg);
}

.account-card.active {
    border-color: #409eff;
    box-shadow: 0 0 0 1px #409eff, var(--shadow-lg);
}

.account-card-header {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-bottom: 16px;
}

.avatar-wrapper {
    position: relative;
    flex-shrink: 0;
}

.status-dot {
    position: absolute;
    bottom: 2px;
    right: 2px;
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 3px solid var(--card-bg);
}

.status-dot.online { background: #67c23a; }
.status-dot.qr { background: #e6a23c; animation: pulse 1.5s infinite; }
.status-dot.offline { background: #909399; }

@keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.4; }
}

.account-info { min-width: 0; flex: 1; }

.account-name {
    font-size: 18px;
    font-weight: 700;
    color: var(--text-primary);
    margin: 0 0 4px 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.account-phone {
    font-size: 13px;
    color: var(--text-secondary);
    margin: 0 0 6px 0;
    display: flex;
    align-items: center;
    gap: 4px;
}

.account-meta {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 4px;
    flex-wrap: wrap;
}

.connected-time { font-size: 12px; color: #909399; }

.account-level { font-size: 12px; color: var(--text-secondary); margin: 0; }
.account-level strong { color: var(--accent); }

.account-actions {
    display: flex;
    flex-direction: column;
    gap: 6px;
    flex-shrink: 0;
}

.account-card-stats {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    padding-top: 14px;
    border-top: 1px solid var(--border-default);
}

.mini-stat {
    background: var(--bg-secondary, #f5f7fa);
    border-radius: 10px;
    padding: 10px 12px;
    display: flex;
    align-items: center;
    gap: 10px;
}

.mini-stat-icon {
    width: 32px;
    height: 32px;
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 16px;
    flex-shrink: 0;
}

.mini-stat-content {
    display: flex;
    flex-direction: column;
    min-width: 0;
}

.mini-stat-value {
    font-size: 18px;
    font-weight: 700;
    color: var(--text-primary);
    line-height: 1.2;
}

.mini-stat-value small { font-size: 12px; font-weight: 400; color: #909399; }
.mini-stat-label { font-size: 12px; color: #909399; margin-top: 2px; }

.chats-icon { background: #e6f7ff; color: #1890ff; }
.contacts-icon { background: #f6ffed; color: #52c41a; }
.groups-icon { background: #fff7e6; color: #fa8c16; }
.sends-icon { background: #f0f0ff; color: #722ed1; }

.add-account-card {
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 180px;
    border-style: dashed;
    border-color: var(--border-default);
    background: transparent;
}

.add-account-card:hover {
    border-color: #409eff;
    background: var(--card-bg);
}

.add-account-content {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 8px;
    color: var(--text-secondary);
    font-size: 14px;
    font-weight: 500;
}

.card-loading-overlay {
    position: absolute;
    inset: 0;
    background: rgba(255,255,255,0.7);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 2;
}

.feature-cards {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 20px;
}

@media (max-width: 800px) {
    .feature-cards { grid-template-columns: 1fr; }
}

.feature-card {
    background: var(--card-bg);
    border-radius: 16px;
    padding: 20px 24px;
    box-shadow: var(--shadow-md);
    border: 1px solid var(--card-border);
    display: flex;
    flex-direction: column;
    transition: box-shadow 0.2s;
}

.feature-card:hover { box-shadow: var(--shadow-lg); }

.feature-card-header {
    display: flex;
    align-items: center;
    gap: 14px;
    margin-bottom: 16px;
}

.feature-icon {
    width: 42px;
    height: 42px;
    border-radius: 12px;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 20px;
    flex-shrink: 0;
}

.broadcast-feature { background: #e6f7ff; color: #1890ff; }
.autoreply-feature { background: #f0f0ff; color: #722ed1; }
.schedule-feature { background: #fff7e6; color: #fa8c16; }
.quick-feature { background: #f6ffed; color: #52c41a; }
.status-feature { background: #e6f7ff; color: #1890ff; }
.activity-feature { background: #fff0f6; color: #eb2f96; }
.stats-feature { background: #f0f5ff; color: #2f54eb; }

.feature-title-group {
    display: flex;
    align-items: center;
    gap: 10px;
    flex: 1;
}

.feature-title-group h4 {
    font-size: 16px;
    font-weight: 700;
    color: var(--text-primary);
    margin: 0;
}

.template-select-full { width: 100%; margin-bottom: 8px; }

.template-preview {
    font-size: 12px;
    color: #909399;
    margin: 0 0 10px 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
}

.card-progress { margin-bottom: 8px; }
.card-progress-text {
    font-size: 12px;
    color: var(--text-secondary);
    margin: 4px 0 0 0;
    text-align: right;
}

.feature-card-body { flex: 1; }

.card-stat-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 0;
    border-bottom: 1px solid var(--border-default);
}

.card-stat-row.next-task {
    gap: 6px;
    justify-content: flex-start;
    font-size: 13px;
    color: var(--text-secondary);
}

.card-stat-row.empty-hint {
    color: #c0c4cc;
    font-size: 13px;
}

.card-stat-label { font-size: 13px; color: var(--text-secondary); }
.card-stat-value { font-size: 14px; font-weight: 600; color: var(--text-primary); }

.quick-add-form {
    display: flex;
    gap: 8px;
    margin-top: 10px;
    align-items: center;
    flex-wrap: wrap;
}

.quick-add-form .el-input { flex: 1; min-width: 100px; }

.feature-card-actions {
    display: flex;
    gap: 8px;
    margin-top: 14px;
    padding-top: 14px;
    border-top: 1px solid var(--border-default);
    flex-wrap: wrap;
}

/* 系统状态监控 */
.status-list {
    display: flex;
    flex-direction: column;
    gap: 10px;
}

.status-item {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 0;
    border-bottom: 1px solid var(--border-default);
}

.status-item:last-child {
    border-bottom: none;
}

.status-label-text {
    font-size: 13px;
    color: var(--text-secondary);
}

.status-value-text {
    font-size: 14px;
    font-weight: 600;
    color: var(--text-primary);
}

.status-badge {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 4px 10px;
    border-radius: 12px;
    font-size: 12px;
    font-weight: 500;
}

.status-badge.alive {
    background: #f6ffed;
    color: #52c41a;
}

.status-badge.dead {
    background: #fff1f0;
    color: #f5222d;
}

.status-badge.checking {
    background: #f0f0f0;
    color: #8c8c8c;
}

/* 最近活动 */
.activity-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.activity-item {
    padding: 10px 12px;
    border-radius: 10px;
    background: var(--bg-secondary, #f5f7fa);
    cursor: pointer;
    transition: background 0.2s;
}

.activity-item:hover {
    background: var(--bg-hover, #e4e7ed);
}

.activity-main {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 4px;
}

.activity-time {
    font-size: 12px;
    color: var(--text-secondary);
}

.activity-detail {
    display: flex;
    align-items: center;
    justify-content: space-between;
    font-size: 13px;
    color: var(--text-primary);
}

.activity-count {
    font-weight: 600;
    color: var(--accent);
}

/* 快捷统计 */
.quick-stats-grid {
    display: flex;
    flex-direction: column;
    gap: 12px;
}

.quick-stat-item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    border-radius: 10px;
    background: var(--bg-secondary, #f5f7fa);
}

.quick-stat-item.full-width {
    width: 100%;
}

.quick-stat-icon {
    width: 36px;
    height: 36px;
    border-radius: 10px;
    background: var(--card-bg);
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--accent);
    font-size: 16px;
    flex-shrink: 0;
}

.quick-stat-info {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
}

.quick-stat-value {
    font-size: 18px;
    font-weight: 700;
    color: var(--text-primary);
    line-height: 1.3;
}

.quick-stat-label {
    font-size: 12px;
    color: var(--text-secondary);
    margin-top: 2px;
}

.health-score-row {
    display: flex;
    align-items: center;
    gap: 10px;
}

.health-progress {
    flex: 1;
    min-width: 0;
}

.health-progress :deep(.el-progress-bar__outer) {
    border-radius: 4px;
}

.card-loading {
    padding: 8px 0;
}
</style>