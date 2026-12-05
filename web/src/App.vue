<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  AlertTriangle,
  ChevronRight,
  ExternalLink,
  LogOut,
  Server,
  ShieldCheck,
  Wrench,
  X
} from '@lucide/vue'
import { toast } from 'vue-sonner'
import DashboardView from './components/DashboardView.vue'
import NodesView from './components/NodesView.vue'
import MaintenanceView from './components/MaintenanceView.vue'
import SettingsView from './components/SettingsView.vue'
import ConnectionView from './components/ConnectionView.vue'
import ThemeToggle from './components/ThemeToggle.vue'
import GithubIcon from './components/GithubIcon.vue'
import WindowLights from './components/WindowLights.vue'
import LoginPage from './pages/LoginPage.vue'
import { Spinner } from './components/ui/spinner'
import { Sheet, SheetContent, SheetTitle } from './components/ui/sheet'
import { describeServiceStatus, formatBytes, formatUptime } from './utils'
import { NAV_PRIMARY, DEFAULT_SECTION, findNavItem, hashForSection, sectionFromHash } from './app/navigation'
import { createApiClient, isCanceledRequest } from './api/client'
import { createPanelApi } from './api/panel'
import { useClipboardFeedback } from './composables/useClipboard'
import { useMaintenanceLock } from './composables/useMaintenanceLock'
import { nodeConfigFingerprint, useNodeDraft } from './composables/useNodeDraft'
import { usePolling } from './composables/usePolling'
import { useSessionReset } from './composables/useSessionReset'
import { useTrafficHistory } from './composables/useTrafficHistory'

const view = ref('loading')
const activeTab = ref(DEFAULT_SECTION)
const password = ref('')
const error = ref('')
const notice = ref('')
const loginBusy = ref(false)
const state = ref(null)
const settingsRef = ref(null)
const nodesRef = ref(null)
const singBoxVersions = ref(null)
const singBoxLoading = ref(false)
const diagnosticReport = ref(null)
const reportInvalidated = ref(false)
let diagnosticRequest = null
const logEntries = ref([])
const logUnit = ref('sing-box')
const busy = reactive({ nodes: false, racknerd: false, bbr: false, speedtest: false, diagnostics: false, logs: false, recovery: false, updateCheck: false, updating: false, singBox: false })

const currentNavItem = computed(() => findNavItem(activeTab.value))
const coreService = computed(() => describeServiceStatus(state.value?.status?.sing_box))
let drawerTrigger = null
const editingProtocol = ref('reality')

function usageText(used, total, multiplier = 1) {
  if (used == null || !(Number(total) > 0)) return '—'
  return `${formatBytes(Number(used) * multiplier)} / ${formatBytes(Number(total) * multiplier)}`
}
function percentOf(used, total) {
  if (used == null || !Number.isFinite(Number(used)) || !(Number(total) > 0)) return null
  return Math.max(0, Math.min(100, Number(used) / Number(total) * 100))
}
const railReadings = computed(() => {
  const s = state.value?.status || {}
  const cpu = Number.isFinite(s.cpu_percent) ? s.cpu_percent : null
  return [
    { name: 'CPU', value: cpu === null ? '—' : `${cpu.toFixed(1)}%`, percent: cpu === null ? null : percentOf(cpu, 100) },
    { name: '内存', value: usageText(s.memory_used_mb, s.memory_total_mb, 1024 * 1024), percent: percentOf(s.memory_used_mb, s.memory_total_mb) },
    { name: '磁盘', value: usageText(s.disk_used_bytes, s.disk_total_bytes), percent: percentOf(s.disk_used_bytes, s.disk_total_bytes) },
    { name: '负载', value: s.load_average || '—', percent: null }
  ]
})

function openLineSettings(protocol = 'reality') {
  drawerTrigger = document.activeElement
  editingProtocol.value = ['reality', 'hysteria2'].includes(protocol) ? protocol : 'reality'
  switchTab('nodes')
}

async function focusLineSettings(event) {
  event.preventDefault()
  await nextTick()
  const heading = document.getElementById(`edit-${selectedProtocol.value}-heading`)
  heading?.focus({ preventScroll: true })
  heading?.scrollIntoView({ block: 'start', behavior: 'instant' })
}

function focusMain() {
  document.getElementById('main-content')?.focus()
}

function restoreDrawerFocus(event) {
  event.preventDefault()
  const target = drawerTrigger?.isConnected ? drawerTrigger : document.getElementById('main-content')
  target?.focus()
  drawerTrigger = null
  editingProtocol.value = 'reality'
}
const isOverview = computed(() => activeTab.value === 'overview')
const maintenanceLabel = computed(() => maintenanceBusy.value ? '维护任务运行中' : '无维护任务')
const routeAnnouncement = computed(() => `当前页面：${currentNavItem.value.title}`)
const workspaceRouteKey = computed(() => activeTab.value === 'nodes' ? 'overview' : activeTab.value)

const nodeDraft = useNodeDraft()
const { form, conflict: nodeDraftConflict } = nodeDraft
const selectedProtocol = computed(() => editingProtocol.value)

async function focusIncompleteHysteriaDraft() {
  editingProtocol.value = 'hysteria2'
  await nextTick()
  nodesRef.value?.focusMissingRate()
}
const clipboard = useClipboardFeedback()
const { copied } = clipboard
const polling = usePolling()
const session = useSessionReset()
let noticeTimer
let stateRefreshing = false
let systemRefreshing = false
let singBoxRefreshing = false
let authStopped = false
let resettingSession = false

const apiClient = createApiClient({ onUnauthorized: handleUnauthorized })
const api = createPanelApi(apiClient)
const traffic = useTrafficHistory({
  api,
  canRequest: () => !authStopped && view.value === 'app',
  reportError: message => { error.value = message }
})
const {
  networkSamples,
  trafficLive,
  trafficHistory,
  trafficHistoryRange,
  trafficHistoryLoading,
  refreshTrafficLive,
  loadTrafficHistory,
  setTrafficHistoryRange
} = traffic
const maintenance = useMaintenanceLock({ busy, state, singBoxVersions })
const maintenanceBusy = maintenance.locked

function clearBusy() {
  for (const key of Object.keys(busy)) busy[key] = false
}

function resetSensitiveState() {
  state.value = null
  singBoxVersions.value = null
  invalidateDiagnostics(false)
  logEntries.value = []
  logUnit.value = 'sing-box'
  password.value = ''
  settingsRef.value?.clearCredentials()
  nodeDraft.reset()
  traffic.reset()
  clipboard.reset()
  singBoxLoading.value = false
  clearBusy()
}

session.register(() => {
  polling.stop()
  apiClient.resetSession()
  stateRefreshing = false
  systemRefreshing = false
  singBoxRefreshing = false
  traffic.stop()
})
session.register(resetSensitiveState)

function resetSession(reason) {
  if (resettingSession) return
  resettingSession = true
  authStopped = true
  session.reset(reason)
  resettingSession = false
}

function ensureSectionHash(section = activeTab.value, { replace = false } = {}) {
  const target = hashForSection(section)
  if (window.location.hash === target) return
  if (replace) window.history.replaceState(null, '', target)
  else window.location.hash = target
}

function syncSectionFromHash({ replaceInvalid = false } = {}) {
  const requested = sectionFromHash(window.location.hash)
  const normalizedHash = hashForSection(requested)
  activeTab.value = requested
  if (replaceInvalid && window.location.hash !== normalizedHash) {
    window.history.replaceState(null, '', normalizedHash)
  }
}

function handleHashChange() {
  if (view.value !== 'app') return
  const section = sectionFromHash(window.location.hash)
  switchTab(section, { updateHash: false })
  if (window.location.hash !== hashForSection(section)) {
    window.history.replaceState(null, '', hashForSection(section))
  }
}

function handleUnauthorized() {
  resetSession('unauthorized')
  error.value = ''
  notice.value = ''
  activeTab.value = DEFAULT_SECTION
  view.value = 'login'
}

function applyState(payload, { syncDraft = false } = {}) {
  const previousStatus = state.value?.status
  if ((diagnosticRequest || diagnosticReport.value) && nodeConfigFingerprint(state.value?.config) !== nodeConfigFingerprint(payload.config)) {
    invalidateDiagnostics(true)
  }
  state.value = payload
  if (syncDraft) nodeDraft.accept(payload.config)
  else nodeDraft.reconcile(payload.config)
  if (!previousStatus && payload.status) traffic.sample(payload.status)
}

async function refresh(sync = false, showError = false) {
  if (stateRefreshing || authStopped) return false
  stateRefreshing = true
  try {
    applyState(await api.state(), { syncDraft: sync })
    view.value = 'app'
    return true
  } catch (failure) {
    if (showError && failure.status !== 401 && !isCanceledRequest(failure)) error.value = failure.message
    if (!isCanceledRequest(failure) && view.value !== 'login' && !state.value) view.value = 'login'
    return false
  } finally {
    stateRefreshing = false
  }
}

async function refreshSystemStatus(showError = false) {
  if (systemRefreshing || authStopped || view.value !== 'app') return false
  systemRefreshing = true
  try {
    const payload = await api.systemStatus()
    if (!state.value) return false
    state.value = { ...state.value, status: payload.status, speedtest: payload.speedtest }
    traffic.sample(payload.status)
    return true
  } catch (failure) {
    if (showError && failure.status !== 401 && !isCanceledRequest(failure)) error.value = failure.message
    return false
  } finally {
    systemRefreshing = false
  }
}

async function loadSingBoxVersions(showError = false) {
  if (singBoxRefreshing || authStopped || view.value !== 'app') return false
  singBoxRefreshing = true
  singBoxLoading.value = true
  try {
    singBoxVersions.value = await api.singBoxVersions()
    return true
  } catch (failure) {
    if (showError && failure.status !== 401 && !isCanceledRequest(failure)) error.value = failure.message
    return false
  } finally {
    singBoxRefreshing = false
    singBoxLoading.value = false
  }
}

async function initializeAuthenticatedSession() {
  activeTab.value = sectionFromHash(window.location.hash)
  const authenticated = await refresh(true, true)
  if (!authenticated || view.value !== 'app') return false
  syncSectionFromHash({ replaceInvalid: true })
  const initialRequests = [refreshSystemStatus()]
  if (activeTab.value === 'traffic') {
    initialRequests.push(refreshTrafficLive(), loadTrafficHistory(trafficHistoryRange.value))
  }
  await Promise.all(initialRequests)
  if (activeTab.value === 'maintenance' && !logEntries.value.length) loadLogs()
  if (activeTab.value === 'settings') loadSingBoxVersions()
  if (!authStopped && view.value === 'app') startPolling()
  return true
}

async function login() {
  if (loginBusy.value) return
  loginBusy.value = true
  error.value = ''
  try {
    await api.login(password.value)
    apiClient.resetSession()
    authStopped = false
    password.value = ''
    activeTab.value = sectionFromHash(window.location.hash)
    await initializeAuthenticatedSession()
  } catch (failure) {
    if (!isCanceledRequest(failure)) error.value = failure.message
  } finally {
    loginBusy.value = false
  }
}

async function logout() {
  if (authStopped) return
  view.value = 'leaving'
  resetSession('logout')
  try {
    await api.logout()
  } catch {
  } finally {
    error.value = ''
    notice.value = ''
    activeTab.value = DEFAULT_SECTION
    view.value = 'login'
  }
}

function switchTab(tab, { updateHash = true } = {}) {
  const section = findNavItem(tab).id
  activeTab.value = section
  window.scrollTo({ top: 0, left: 0, behavior: 'auto' })
  error.value = ''
  notice.value = ''
  if (updateHash) ensureSectionHash(section)
  if (section === 'traffic') {
    refreshSystemStatus()
    refreshTrafficLive()
    loadTrafficHistory(trafficHistoryRange.value)
  }
  if (section === 'maintenance' && !logEntries.value.length) loadLogs()
  if (section === 'settings') loadSingBoxVersions()
}

async function openVendorSettings() {
  switchTab('settings')
  await nextTick()
  settingsRef.value?.showVendorSettings()
}

function showNotice(message, copyKey = '') {
  if (copyKey) copied.value = copyKey
  notice.value = message
  toast.success(message)
  window.clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => {
    notice.value = ''
    if (copyKey && copied.value === copyKey) clipboard.reset()
  }, 4000)
}

async function saveNodes() {
  const lockMessage = maintenance.guard('核心或面板正在维护，请等待完成后再保存节点配置')
  if (lockMessage) {
    error.value = lockMessage
    return
  }
  if (nodeDraftConflict.value) {
    error.value = '节点配置已在其他会话中更新，请重新登录或刷新页面后再修改'
    return
  }
  busy.nodes = true
  error.value = ''
  try {
    applyState(await api.saveNodes(nodeDraft.payload()), { syncDraft: true })
    showNotice('节点配置已校验并应用')
  } catch (failure) {
    if (!isCanceledRequest(failure)) error.value = failure.message
  } finally {
    busy.nodes = false
  }
}

async function saveRackNerd({ apiKey, apiHash }) {
  busy.racknerd = true
  error.value = ''
  try {
    applyState(await api.saveRackNerd({ apiKey, apiHash }))
    settingsRef.value?.clearCredentials()
    showNotice('RackNerd 配置已保存')
  } catch (failure) {
    if (!isCanceledRequest(failure)) error.value = failure.message
  } finally {
    busy.racknerd = false
  }
}

async function clearRackNerd() {
  busy.racknerd = true
  error.value = ''
  try {
    applyState(await api.clearRackNerd())
    settingsRef.value?.clearCredentials()
    showNotice('RackNerd 凭据已清除')
  } catch (failure) {
    if (!isCanceledRequest(failure)) error.value = failure.message
  } finally {
    busy.racknerd = false
  }
}

async function applyBBR() {
  const lockMessage = maintenance.guard('维护任务正在运行，请稍后再应用 BBR')
  if (lockMessage) {
    error.value = lockMessage
    return
  }
  busy.bbr = true
  error.value = ''
  try {
    applyState(await api.applyBBR())
    showNotice('BBR + fq 已应用')
  } catch (failure) {
    if (!isCanceledRequest(failure)) error.value = failure.message
  } finally {
    busy.bbr = false
  }
}

async function startSpeedTest() {
  busy.speedtest = true
  error.value = ''
  try {
    const speedtest = await api.startSpeedTest()
    if (state.value) state.value = { ...state.value, speedtest }
    showNotice('测速已开始，通常需要半分钟左右')
  } catch (failure) {
    if (!isCanceledRequest(failure)) error.value = failure.message
  } finally {
    busy.speedtest = false
  }
}

function invalidateDiagnostics(changed) {
  diagnosticRequest?.abort()
  diagnosticRequest = null
  busy.diagnostics = false
  diagnosticReport.value = null
  reportInvalidated.value = changed
}

async function runDiagnostics() {
  if (diagnosticRequest || authStopped) return
  const request = new AbortController()
  diagnosticRequest = request
  diagnosticReport.value = null
  reportInvalidated.value = false
  busy.diagnostics = true
  error.value = ''
  try {
    const report = await api.diagnostics(request.signal)
    if (request.signal.aborted) return
    diagnosticReport.value = report
    if (activeTab.value === 'maintenance') showNotice('服务端自检已完成')
  } catch (failure) {
    if (!request.signal.aborted && !isCanceledRequest(failure)) error.value = failure.message
  } finally {
    if (diagnosticRequest === request) {
      diagnosticRequest = null
      busy.diagnostics = false
    }
  }
}

async function loadLogs(unit = logUnit.value) {
  busy.logs = true
  error.value = ''
  try {
    const payload = await api.logs(unit)
    logUnit.value = unit
    logEntries.value = payload.entries
  } catch (failure) {
    if (!isCanceledRequest(failure)) error.value = failure.message
  } finally {
    busy.logs = false
  }
}

async function updateRecovery(autoPort) {
  busy.recovery = true
  error.value = ''
  try {
    applyState(await api.updateRecovery(autoPort))
    showNotice(autoPort ? '已启用保守自动换端口' : '已关闭自动换端口，自动重启仍然有效')
  } catch (failure) {
    if (!isCanceledRequest(failure)) error.value = failure.message
  } finally {
    busy.recovery = false
  }
}

async function switchSingBox(version) {
  if (!version || maintenanceBusy.value) return
  busy.singBox = true
  error.value = ''
  try {
    const operation = await api.switchSingBox(version)
    if (singBoxVersions.value) singBoxVersions.value = { ...singBoxVersions.value, operation }
    showNotice(`sing-box v${version} 切换任务已提交`)
  } catch (failure) {
    if (!isCanceledRequest(failure)) error.value = failure.message
    if (failure.status === 409 && !authStopped) await loadSingBoxVersions()
  } finally {
    busy.singBox = false
  }
}

async function rollbackSingBox() {
  if (maintenanceBusy.value || !singBoxVersions.value?.can_rollback) return
  busy.singBox = true
  error.value = ''
  try {
    const operation = await api.rollbackSingBox()
    singBoxVersions.value = { ...singBoxVersions.value, operation }
    showNotice('sing-box 回滚任务已提交')
  } catch (failure) {
    if (!isCanceledRequest(failure)) error.value = failure.message
    if (failure.status === 409 && !authStopped) await loadSingBoxVersions()
  } finally {
    busy.singBox = false
  }
}

async function checkUpdates() {
  busy.updateCheck = true
  error.value = ''
  try {
    const update = await api.checkUpdates()
    if (state.value) state.value = { ...state.value, update }
    showNotice(update.available ? `发现新版本 v${update.latest_version}` : '当前已经是最新版本')
  } catch (failure) {
    if (!isCanceledRequest(failure)) error.value = failure.message
  } finally {
    busy.updateCheck = false
  }
}

async function applyUpdate() {
  const lockMessage = maintenance.guard('sing-box 或面板维护任务正在运行')
  if (lockMessage) {
    error.value = lockMessage
    return
  }
  busy.updating = true
  error.value = ''
  try {
    const update = await api.applyUpdate()
    if (state.value) state.value = { ...state.value, update }
    showNotice('更新已开始，完成后请刷新页面')
  } catch (failure) {
    if (!isCanceledRequest(failure)) error.value = failure.message
  } finally {
    busy.updating = false
  }
}

async function copyLink(name) {
  await clipboard.copy(name, state.value?.links?.[name])
}

function startPolling() {
  authStopped = false
  polling.start([
    { id: 'state', interval: 3000, when: () => view.value === 'app' && !document.hidden, run: () => refresh(false, false) },
    {
      id: 'live',
      interval: 2500,
      when: () => view.value === 'app' && activeTab.value === 'traffic' && !document.hidden,
      run: () => {
        refreshSystemStatus()
        refreshTrafficLive()
      }
    },
    { id: 'history', interval: 60000, when: () => view.value === 'app' && activeTab.value === 'traffic' && !document.hidden, run: () => loadTrafficHistory(trafficHistoryRange.value) },
    { id: 'sing-box', interval: 3000, when: () => view.value === 'app' && activeTab.value === 'settings' && !document.hidden, run: () => loadSingBoxVersions() }
  ])
}

function handleVisibilityChange() {
  if (document.hidden || authStopped || view.value !== 'app') return
  refresh(false, false)
  refreshSystemStatus()
  if (activeTab.value === 'traffic') {
    refreshTrafficLive()
    loadTrafficHistory(trafficHistoryRange.value)
  }
  if (activeTab.value === 'settings') loadSingBoxVersions()
}

watch(error, message => {
  if (message && view.value === 'app') toast.error(message)
})

onMounted(async () => {
  authStopped = false
  window.addEventListener('hashchange', handleHashChange)
  await initializeAuthenticatedSession()
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onBeforeUnmount(() => {
  resetSession('unmount')
  window.clearTimeout(noticeTimer)
  window.removeEventListener('hashchange', handleHashChange)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})
</script>
<template>
  <a class="skip-link" href="#main-content" @click.prevent="focusMain">跳到主要内容</a>

  <main v-if="view === 'loading' || view === 'leaving'" id="main-content" class="boot" tabindex="-1" aria-live="polite">
    <img class="boot-logo" src="/logo.png" alt="" />
    <Spinner :label="view === 'leaving' ? '正在退出登录' : '正在读取面板'" />
    <p>{{ view === 'leaving' ? '正在退出登录' : '正在读取面板' }}</p>
  </main>

  <LoginPage
    v-else-if="view === 'login'"
    v-model:password="password"
    :error="error"
    :busy="loginBusy"
    @submit="login"
  />

  <div v-else class="desk">
    <header class="desk-head">
      <div class="topbar">
        <div class="window-brand">
          <WindowLights />
          <a class="desk-brand" :href="hashForSection('overview')" @click.prevent="switchTab('overview')"><span>hy2panel</span></a>
        </div>
        <nav class="workspace-nav" aria-label="工作模式">
          <a v-for="item in NAV_PRIMARY" :key="item.id" :href="hashForSection(item.id)"
            class="workspace-tab" :class="{ active: activeTab === item.id || (activeTab === 'nodes' && item.id === 'overview') }"
            :aria-current="activeTab === item.id || (activeTab === 'nodes' && item.id === 'overview') ? 'page' : undefined"
            @click.prevent="switchTab(item.id)">
            <component :is="item.icon" :size="16" aria-hidden="true" />{{ item.label }}
          </a>
        </nav>
        <div class="desk-actions">
          <ThemeToggle compact />
          <button class="desk-tool" type="button" title="退出登录" aria-label="退出登录" @click="logout"><LogOut :size="16" aria-hidden="true" /></button>
        </div>
      </div>
    </header>

    <main id="main-content" class="stage" tabindex="-1">
      <section class="host-summary" aria-label="主机资源">
        <div class="host-identity">
          <span class="host-icon" aria-hidden="true"><Server :size="19" /></span>
          <div><span class="host-address mono">{{ state.config?.panel?.public_host || '地址未知' }}</span>
            <span class="service-state" :data-tone="coreService.tone"><i aria-hidden="true"></i>sing-box {{ coreService.label }}</span>
          </div>
        </div>
        <dl class="host-readings">
          <div v-for="reading in railReadings" :key="reading.name" :data-resource="reading.name">
            <dt>{{ reading.name }}</dt><dd class="mono">{{ reading.value }}</dd>
            <dd v-if="reading.percent !== null" class="resource-meter" aria-hidden="true"><i :style="{ width: `${reading.percent}%` }"></i></dd>
          </div>
          <div class="host-uptime"><dt>运行时长</dt><dd class="mono">{{ state.status?.uptime_seconds != null ? formatUptime(state.status.uptime_seconds) : '—' }}</dd></div>
        </dl>
      </section>
      <button v-if="maintenanceBusy" type="button" class="maintenance-notice" @click="switchTab('maintenance')"><Wrench :size="14" aria-hidden="true" />维护任务进行中<ChevronRight :size="14" aria-hidden="true" /></button>
        <div class="route-announcement sr-only" aria-live="polite">{{ routeAnnouncement }}</div>

        <div v-if="error" class="notice" data-tone="bad" role="alert">
          <AlertTriangle :size="15" aria-hidden="true" />
          <div><strong>操作未完成</strong><p>{{ error }}</p></div>
        </div>
        <div v-if="notice && !isOverview" class="notice" data-tone="ok" role="status">
          <ShieldCheck :size="15" aria-hidden="true" />
          <div><strong>操作已完成</strong><p>{{ notice }}</p></div>
        </div>

        <div :key="workspaceRouteKey" class="view" :data-section="activeTab">
          <ConnectionView
            v-if="activeTab === 'overview' || activeTab === 'nodes'"
            :config="state.config"
            :status="state.status || {}"
            :meta="state.node_meta || {}"
            :report="diagnosticReport"
            :diagnosing="busy.diagnostics"
            :report-invalidated="reportInvalidated"
            :subscription-status="api.subscriptionStatus"
            :manage-subscription="api.manageSubscription"
            :session="session"
            :copied="copied === 'subscription' && notice === '订阅地址已复制'"
            @diagnostics="runDiagnostics"
            @edit="openLineSettings"
            @copied="showNotice('订阅地址已复制', 'subscription')"
            @revoked="showNotice('订阅地址已撤销')"
          />
          <DashboardView
            v-else-if="activeTab === 'traffic'"
            :state="state"
            :samples="networkSamples"
            :starting="busy.speedtest"
            :traffic="trafficLive"
            :history="trafficHistory"
            :history-range="trafficHistoryRange"
            :history-loading="trafficHistoryLoading"
            @speedtest="startSpeedTest"
            @settings="openVendorSettings"
            @history-range="setTrafficHistoryRange"
          />
          <MaintenanceView
            v-else-if="activeTab === 'maintenance'"
            :state="state"
            :report="diagnosticReport"
            :entries="logEntries"
            :log-unit="logUnit"
            :busy="busy"
            @diagnostics="runDiagnostics"
            @logs="loadLogs"
            @recovery="updateRecovery"
          />
          <SettingsView
            v-else
            ref="settingsRef"
            :state="state"
            :busy="busy"
            :sing-box="singBoxVersions"
            :sing-box-loading="singBoxLoading"
            @save-racknerd="saveRackNerd"
            @clear-racknerd="clearRackNerd"
            @apply-bbr="applyBBR"
            @check-update="checkUpdates"
            @apply-update="applyUpdate"
            @switch-sing-box="switchSingBox"
            @rollback-sing-box="rollbackSingBox"
          />
        </div>
    </main>
    <footer class="desk-footer">
      <span>hy2panel <span class="mono">{{ state.update?.current_version ? `v${state.update.current_version}` : '' }}</span></span>
      <span>单机管理 · 运行状态以服务端为准</span>
      <a href="https://github.com/LinyuFiee/hy2panel" target="_blank" rel="noopener noreferrer"><GithubIcon /><span>GitHub</span><ExternalLink :size="12" aria-hidden="true" /></a>
    </footer>

    <Sheet :open="activeTab === 'nodes'" @update:open="open => { if (!open) switchTab('overview') }">
      <SheetContent class="node-drawer" :show-close-button="false" :aria-describedby="undefined" @open-auto-focus="focusLineSettings" @close-auto-focus="restoreDrawerFocus">
        <header class="drawer-head">
          <SheetTitle>线路设置</SheetTitle>
          <button type="button" class="drawer-close" aria-label="关闭线路设置" @click="switchTab('overview')">
            <X :size="18" aria-hidden="true" />
          </button>
        </header>
        <div class="drawer-body">
          <NodesView
            :key="selectedProtocol"
            ref="nodesRef"
            :protocol="selectedProtocol"
            :form="form"
            :links="state.links"
            :meta="state.node_meta"
            :saving="busy.nodes"
            :dirty="nodeDraft.dirty.value"
            :conflict="nodeDraftConflict"
            :copied="copied"
            embedded
            @save="saveNodes"
            @copy="copyLink"
            @back="switchTab('overview')"
            @incomplete-hysteria="focusIncompleteHysteriaDraft"
          />
        </div>
      </SheetContent>
    </Sheet>
  </div>
</template>

<style scoped>
.skip-link { position: fixed; z-index: 1000; top: 8px; left: 8px; transform: translateY(-180%); padding: 10px 16px; border-radius: 8px; background: var(--primary); color: var(--primary-foreground); text-decoration: none; }
.skip-link:focus { transform: translateY(0); }
.boot { min-height: 100svh; display: grid; place-items: center; align-content: center; gap: 14px; color: var(--ink-faint); }
.boot-logo { width: 40px; height: 40px; }
.boot p { margin: 0; font-size: 14px; }
.boot:focus, .stage:focus { outline: none; }
.desk { min-height: calc(100svh - 56px); display: flex; flex-direction: column; width: calc(100% - 64px); max-width: 1280px; margin: 28px auto; border: 1px solid var(--panel-border); border-radius: 22px; background: var(--window-bg); box-shadow: var(--window-shadow); backdrop-filter: blur(30px) saturate(1.05); -webkit-backdrop-filter: blur(30px) saturate(1.05); }
.desk-head { border-bottom: 1px solid var(--rule-soft); border-radius: 21px 21px 0 0; background: var(--window-head); }
.topbar { max-width: 1216px; min-height: 68px; margin: 0 auto; padding: 12px 28px; display: flex; align-items: center; gap: 36px; }
.window-brand { display: flex; align-items: center; gap: 18px; flex: 0 0 auto; }
.window-brand > .window-lights { transform: translateX(-16px); }
.desk-brand { display: inline-flex; align-items: center; gap: 10px; text-decoration: none; color: var(--ink); font-family: var(--font-mono); font-size: 17px; font-weight: 650; letter-spacing: -0.035em; flex-shrink: 0; }
.brand-symbol { display: grid; place-items: center; width: 31px; height: 31px; border: 1px solid var(--surface-border); background: var(--control-bg); color: var(--ink-soft); border-radius: 9px; }
.workspace-nav { display: flex; gap: 5px; padding: 3px; border: 1px solid var(--rule-soft); border-radius: 10px; background: var(--paper-sunk); }
.workspace-tab { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 33px; padding: 6px 17px; border: 1px solid transparent; border-radius: 7px; color: var(--ink-soft); text-decoration: none; font-size: 13px; font-weight: 500; transition: color 150ms ease, background-color 150ms ease; }
.workspace-tab:hover { background: var(--mark); color: var(--ink); }
.workspace-tab.active { border-color: var(--panel-border); background: var(--mark); color: var(--ink); }
.desk-actions { display: flex; align-items: center; gap: 7px; margin-left: auto; }
.desk-tool { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 8px; color: var(--ink-faint); }
.desk-tool:hover { background: var(--paper-sunk); color: var(--ink); }
.workspace-tab > svg { transition: transform 180ms cubic-bezier(.16, 1, .3, 1); }
.workspace-tab:hover > svg { transform: translateY(-2px); }
.workspace-tab.active > svg { transform: none; }
.view { animation: workspace-arrive 220ms cubic-bezier(.16, 1, .3, 1); }
@keyframes workspace-arrive { from { opacity: .74; transform: translateY(5px); } to { opacity: 1; transform: translateY(0); } }
.stage { flex: 1; min-width: 0; width: 100%; max-width: 1216px; margin: 0 auto; padding: 24px 28px 30px; }
.host-summary { display: flex; align-items: center; gap: 22px; min-width: 0; margin-bottom: 26px; padding: 16px 20px; border: 1px solid var(--surface-border); border-radius: 16px; background: var(--paper-raised); }
.host-identity { display: flex; align-items: center; gap: 11px; min-width: 155px; }
.host-icon { width: 34px; height: 34px; display: grid; place-items: center; border-radius: 10px; background: var(--control-bg); color: var(--ink-soft); }
.host-address { display: block; color: var(--ink); font-size: 13px; font-weight: 600; overflow-wrap: anywhere; }
.service-state { display: flex; align-items: center; gap: 5px; margin-top: 3px; color: var(--ink-faint); font-size: 12px; }
.service-state[data-tone='ok'] { color: var(--seal); }
.service-state[data-tone='bad'] { color: var(--stamp); }
.service-state i { width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
.host-readings { flex: 1; min-width: 0; margin: 0; display: grid; grid-template-columns: .7fr 1.2fr 1.2fr 1fr .9fr; gap: 18px; padding-left: 22px; border-left: 1px solid var(--rule); }
.host-readings > div { min-width: 0; }
.host-readings dt { color: var(--ink-faint); font-size: 12px; }
.host-readings dd { margin: 5px 0 0; font-size: 12px; font-weight: 500; color: var(--ink); white-space: nowrap; }
.host-readings .resource-meter { max-width: 92px; height: 3px; margin-top: 7px; overflow: hidden; border-radius: 2px; background: var(--paper-sunk); }
.resource-meter i { display: block; height: 100%; border-radius: 2px; background: var(--chart-1); opacity: .9; }
.maintenance-notice { display: flex; align-items: center; gap: 8px; margin: -12px 0 20px; padding: 10px 14px; width: 100%; border-radius: 9px; background: var(--amber-wash); color: var(--amber-ink); font-size: 13px; }
.maintenance-notice svg:last-child { margin-left: auto; }
.notice { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 20px; padding: 12px 16px; border: 1px solid var(--rule); border-radius: 12px; background: var(--paper-raised); font-size: 13px; }
.notice[data-tone='bad'] { color: var(--stamp); background: var(--stamp-wash); border-color: color-mix(in srgb, var(--stamp) 24%, var(--rule)); }
.notice[data-tone='ok'] { color: var(--seal); background: var(--seal-wash); }
.notice strong { display: block; font-weight: 600; }
.notice p { margin: 3px 0 0; color: var(--ink-soft); }
.desk-footer { display: flex; justify-content: space-between; align-items: center; gap: 16px; width: calc(100% - 56px); max-width: 1160px; margin: 0 auto; padding: 16px 0 20px; border-top: 1px solid var(--rule-soft); color: var(--ink-faint); font-size: 12px; }
.desk-footer > span:first-child .mono { margin-left: 6px; }
.desk-footer a { display: inline-flex; align-items: center; gap: 6px; text-decoration: none; }
.desk-footer a:hover { color: var(--primary); }
.desk-footer a svg { width: 13px; height: 13px; }
:global(.node-drawer) { width: min(560px, 100vw); max-width: none; padding: 0; gap: 0; border-left: 1px solid var(--panel-border); background: var(--overlay-bg); box-shadow: var(--shadow-float); animation-duration: 180ms !important; }
@media (prefers-reduced-motion: reduce) {
  :global(.node-drawer) { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
}
.drawer-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 14px 24px; border-bottom: 1px solid var(--rule-soft); background: var(--overlay-bg); }
.drawer-head h2 { font-size: 20px; font-weight: 650; letter-spacing: -0.02em; }
.drawer-close { display: grid; place-items: center; width: 34px; height: 34px; flex: 0 0 auto; border: 1px solid var(--rule); border-radius: 8px; color: var(--ink-soft); }
.drawer-close:hover { background: var(--paper-sunk); }
.drawer-body { flex: 1; min-height: 0; overflow: hidden; }
@media (max-width: 1050px) {
  .desk { width: calc(100% - 36px); margin-block: 18px; min-height: calc(100svh - 36px); }
  .topbar { gap: 24px; }
  .workspace-tab { padding-inline: 12px; }
  .host-summary { flex-direction: column; align-items: stretch; gap: 14px; }
  .host-identity { gap: 9px; }
  .host-identity > div { display: flex; align-items: center; gap: 14px; }
  .service-state { margin: 0; }
  .host-icon { width: 28px; height: 28px; border-radius: 7px; }
  .host-readings { padding: 12px 0 0; border-left: 0; border-top: 1px solid var(--rule-soft); }
}
@media (max-width: 760px) {
  .desk { width: calc(100% - 24px); margin-block: 12px; min-height: calc(100svh - 24px); border-radius: 18px; }
  .desk-head { border-radius: 17px 17px 0 0; }
  .topbar { display: grid; grid-template-columns: 1fr auto; gap: 14px 10px; padding: 16px 20px 14px; }
  .window-brand > .window-lights { transform: translateX(-8px); }
  .workspace-nav { grid-row: 2; grid-column: 1 / -1; }
  .workspace-tab { flex: 1; min-height: 40px; }
  .stage { padding: 20px 20px 30px; }
  .host-summary { margin-bottom: 24px; padding: 16px; }
  .host-readings { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
  .desk-footer { width: calc(100% - 40px); }
  .desk-footer > span:nth-child(2) { display: none; }
}
@media (max-width: 420px) {
  .desk { width: 100%; min-height: 100svh; margin: 0; border: 0; border-radius: 0; }
  .desk-head { border-radius: 0; }
  .topbar { padding: 14px 14px 12px; }
  .desk-brand { font-size: 17px; gap: 8px; }
  .window-brand { gap: 10px; }
  .window-brand > .window-lights { transform: translateX(-4px); }
  .brand-symbol { width: 29px; height: 29px; }
  .desk-actions { gap: 3px; }
  .desk-tool { width: 30px; }
  .workspace-tab { gap: 6px; padding: 8px 6px; }
  .stage { padding: 18px 12px 28px; }
  .host-summary { border-radius: 14px; padding: 14px; }
  .host-identity > div { gap: 10px; }
  .host-address { font-size: 12px; }
  .host-readings { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 16px; }
  .host-readings > div:first-child { grid-column: 1 / -1; display: flex; align-items: center; gap: 12px; }
  .host-readings > div:first-child dd { margin: 0; }
  .host-readings > div:first-child .resource-meter { flex: 1; max-width: none; }
  .host-readings dd { white-space: normal; font-size: 12px; }
  .desk-footer { width: calc(100% - 28px); }
  .drawer-head { padding: 12px 16px; }
}
</style>
