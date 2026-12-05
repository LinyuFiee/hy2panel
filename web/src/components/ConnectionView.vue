<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Copy,
  Cable,
  Info,
  LoaderCircle,
  Radio,
  ShieldCheck,
  Eye,
  EyeOff,
  PencilLine,
  RotateCcw,
  Stethoscope,
  Trash2
} from '@lucide/vue'
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogTitle } from './ui/alert-dialog'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './ui/dialog'
import { describeServiceStatus, formatTimestamp } from '../utils'

const props = defineProps({
  config: { type: Object, required: true },
  status: { type: Object, default: () => ({}) },
  meta: { type: Object, default: () => ({}) },
  report: { type: Object, default: null },
  diagnosing: Boolean,
  reportInvalidated: Boolean,
  subscriptionStatus: { type: Function, required: true },
  manageSubscription: { type: Function, required: true },
  session: { type: Object, required: true },
  copied: Boolean
})
const emit = defineEmits(['diagnostics', 'edit', 'copied', 'revoked'])

function endpoint(host, port) {
  if (!host || !port) return '未设置接入地址'
  return `${host.includes(':') && !host.startsWith('[') ? `[${host}]` : host}:${port}`
}

const coreService = computed(() => describeServiceStatus(props.status?.sing_box))

const protocols = computed(() => [
  {
    id: 'reality',
    name: props.meta?.reality_name || 'Reality',
    short: 'Reality',
    transport: 'TCP',
    address: endpoint(props.config.panel?.public_host, props.config.reality?.port),
    enabled: !!props.config.reality?.enabled,
    note: '本机 TLS 与 Reality 私钥承担握手'
  },
  {
    id: 'hysteria2',
    name: props.meta?.hysteria2_name || 'Hysteria2',
    short: 'Hysteria2',
    transport: 'UDP',
    address: endpoint(props.config.hysteria2?.domain, props.config.hysteria2?.port),
    enabled: !!props.config.hysteria2?.enabled,
    note: '节点域名证书与 UDP 端口承担握手'
  }
])

const enabledCount = computed(() => protocols.value.filter(protocol => protocol.enabled).length)
const anyEnabled = computed(() => enabledCount.value > 0)

/* ── 服务端检查 ── */
const checkNames = {
  config: 'sing-box 配置',
  service: '核心服务',
  'hy2-listen': 'Hysteria2 监听',
  certificate: '节点证书',
  dns: '域名解析'
}
const statusLabels = { pass: '通过', warn: '提醒', fail: '失败', info: '提示' }
const statusTones = { pass: 'pass', warn: 'warn', fail: 'fail', info: 'idle' }
const checks = computed(() => Object.entries(checkNames).map(([id, name]) => {
  const result = Array.isArray(props.report?.checks) ? props.report.checks.find(check => check.id === id) : null
  return result ? { ...result, id, name: result.name || name } : { id, name, message: '本次自检未返回此项，请重新诊断。' }
}))
const failing = computed(() => checks.value.filter(check => check.status === 'fail').length)
const attentionCount = computed(() => checks.value.filter(check => check.status !== 'pass').length)
const passedCount = computed(() => checks.value.filter(check => check.status === 'pass').length)
const reportElement = ref(null)
const reportExpanded = ref(false)
const expandedChecks = ref(new Set())
const revealedCount = ref(0)
const presenting = ref(false)
const requestFailed = ref(false)
const reducedMotion = ref(false)
let presentationTimer = null
let presentationRevision = 0
let lastPresentedReport = null
let requestStarted = false
let motionQuery = null

const reportVisible = computed(() => props.config.hysteria2?.enabled && !props.reportInvalidated &&
  (props.diagnosing || props.report || requestFailed.value))
const reportSummary = computed(() => {
  if (props.diagnosing) return '正在检查 · 等待服务端结果'
  if (presenting.value) return `正在显示检查结果 · ${revealedCount.value} / ${checks.value.length}`
  if (requestFailed.value) return '检查未完成，请重新诊断。'
  return attentionCount.value ? `${attentionCount.value} 项需关注 · ${passedCount.value} 项通过` : `${checks.value.length} 项检查通过`
})

async function requestDiagnostics() {
  if (props.diagnosing || presenting.value || !props.config.hysteria2?.enabled || scope.signal.aborted) return
  emit('diagnostics')
  await nextTick()
  if (!scope.signal.aborted && reportVisible.value) {
    reportElement.value?.scrollIntoView({ block: 'nearest', behavior: reducedMotion.value ? 'instant' : 'smooth' })
  }
}

function cancelPresentation() {
  presentationRevision += 1
  if (presentationTimer !== null) clearTimeout(presentationTimer)
  presentationTimer = null
  presenting.value = false
}

function resetDiagnostics() {
  cancelPresentation()
  lastPresentedReport = null
  requestStarted = false
  requestFailed.value = false
  reportExpanded.value = false
  revealedCount.value = 0
  expandedChecks.value = new Set()
}

function finishPresentation() {
  cancelPresentation()
  revealedCount.value = checks.value.length
  reportExpanded.value = attentionCount.value > 0
}

function showReport(report, animate) {
  cancelPresentation()
  lastPresentedReport = report
  requestFailed.value = false
  revealedCount.value = 0
  expandedChecks.value = new Set(checks.value.filter(check => check.status !== 'pass').map(check => check.id))
  reportExpanded.value = true
  if (!animate || reducedMotion.value) {
    finishPresentation()
    return
  }
  presenting.value = true
  const revision = presentationRevision
  const revealNext = () => {
    if (revision !== presentationRevision || scope.signal.aborted || props.report !== report || props.reportInvalidated) return
    revealedCount.value += 1
    if (revealedCount.value >= checks.value.length) {
      presentationTimer = setTimeout(() => {
        if (revision === presentationRevision && !scope.signal.aborted && props.report === report && !props.reportInvalidated) finishPresentation()
      }, 180)
      return
    }
    presentationTimer = setTimeout(revealNext, 120)
  }
  presentationTimer = setTimeout(revealNext, 120)
}

function toggleCheck(id) {
  const expanded = new Set(expandedChecks.value)
  if (expanded.has(id)) expanded.delete(id)
  else expanded.add(id)
  expandedChecks.value = expanded
}

function syncMotionPreference() {
  reducedMotion.value = motionQuery?.matches || false
  if (reducedMotion.value && presenting.value) finishPresentation()
}

/* ── 订阅 ── */
const enabled = ref(null)
const pending = ref('')
const error = ref('')
const confirm = ref('')
const manualAddress = ref('')
const managing = ref(false)
const field = ref(null)
const scope = new AbortController()
const unregister = props.session.register(dispose)

const buttonLabel = computed(() => {
  if (pending.value === 'status') return '正在读取'
  if (pending.value) return '正在处理'
  if (enabled.value === null) return '重试订阅状态'
  if (enabled.value && props.copied) return '已复制'
  return enabled.value ? '复制订阅' : '创建并复制订阅'
})

function dispose() {
  scope.abort()
  resetDiagnostics()
  manualAddress.value = ''
  confirm.value = ''
  managing.value = false
  enabled.value = null
}

async function request(action) {
  if (pending.value || scope.signal.aborted) return
  confirm.value = ''
  error.value = ''
  pending.value = action
  try {
    const result = action === 'status'
      ? await props.subscriptionStatus(scope.signal)
      : await props.manageSubscription(action, scope.signal)
    if (scope.signal.aborted) return
    if (typeof result.enabled !== 'boolean') throw new Error()
    enabled.value = result.enabled
    if (action === 'status') return
    if (action === 'revoke') {
      emit('revoked')
      return
    }
    if (!result.enabled || typeof result.url !== 'string' || !result.url) throw new Error()
    try {
      await navigator.clipboard.writeText(result.url)
      if (!scope.signal.aborted) emit('copied')
    } catch {
      if (!scope.signal.aborted) manualAddress.value = result.url
    }
  } catch {
    if (!scope.signal.aborted) {
      enabled.value = null
      error.value = action === 'status' ? '未能读取订阅状态，请重试。' : '未能确认订阅操作结果，请重新读取状态。'
    }
  } finally {
    pending.value = ''
  }
}

function selectAddress(event) {
  event.preventDefault()
  field.value?.focus()
  field.value?.select()
}

watch(
  () => [props.report, props.diagnosing, props.reportInvalidated, props.config.hysteria2?.enabled],
  ([report, diagnosing, invalidated, protocolEnabled]) => {
    if (scope.signal.aborted || invalidated || !protocolEnabled) {
      resetDiagnostics()
      return
    }
    if (diagnosing) {
      if (!requestStarted) {
        resetDiagnostics()
        requestStarted = true
        reportExpanded.value = true
      }
      return
    }
    if (report) {
      if (report !== lastPresentedReport) showReport(report, requestStarted)
      requestStarted = false
      return
    }
    if (requestStarted) {
      cancelPresentation()
      requestStarted = false
      requestFailed.value = true
      reportExpanded.value = true
    } else if (lastPresentedReport) resetDiagnostics()
  },
  { immediate: true }
)

onMounted(() => {
  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  syncMotionPreference()
  motionQuery.addEventListener('change', syncMotionPreference)
  request('status')
})
onBeforeUnmount(() => {
  motionQuery?.removeEventListener('change', syncMotionPreference)
  unregister()
  dispose()
})
</script>
<template>
  <div class="access-stage">
    <section class="access-group" aria-labelledby="access-heading">
      <header class="stage-head">
        <div>
          <h1 id="access-heading">设备接入</h1>
          <p class="stage-note">将订阅导入客户端，然后选择线路测试连接。</p>
        </div>
        <button type="button" class="secondary-action" :disabled="!config.hysteria2?.enabled || diagnosing || presenting" @click="requestDiagnostics">
          <Stethoscope :size="15" aria-hidden="true" />{{ diagnosing ? '正在诊断' : presenting ? '正在显示结果' : '诊断 HY2' }}
        </button>
      </header>

      <div class="connection-grid">
        <section class="subscription-panel" aria-labelledby="subscription-heading">
          <div class="subscription-main">
            <div class="section-title">
              <h2 id="subscription-heading">客户端订阅</h2>
              <span class="stamp" :data-tone="enabled === true ? 'pass' : 'idle'">
                {{ enabled === null ? (pending === 'status' ? '正在读取' : '状态未知') : enabled ? '已创建' : '未创建' }}
              </span>
            </div>
            <p class="subscription-description">
              <template v-if="anyEnabled">一个地址，包含已启用的接入线路。复制后添加为 sing-box 的远程配置。</template>
              <template v-else>当前没有启用的线路。先编辑线路参数并启用，再创建订阅。</template>
            </p>
            <div class="subscription-actions">
              <button
                type="button"
                class="primary-action"
                :disabled="!!pending || (!anyEnabled && enabled !== null)"
                @click="request(enabled === null ? 'status' : enabled ? 'copy' : 'create')"
              >
                <Check v-if="copied && enabled" class="copy-confirmation" :size="16" aria-hidden="true" />
                <Copy v-else :size="16" aria-hidden="true" />
                {{ buttonLabel }}
              </button>
              <button
                v-if="enabled"
                type="button"
                class="secondary-action"
                :aria-expanded="managing"
                aria-controls="subscription-management"
                @click="managing = !managing"
              >
                <component :is="managing ? EyeOff : Eye" :size="15" aria-hidden="true" />订阅管理
              </button>
            </div>
            <p v-if="error" class="field-error" role="alert">{{ error }}</p>
          </div>
          <dl class="subscription-details">
            <div><dt>配置格式</dt><dd>sing-box 原生 JSON</dd></div>
            <div><dt>客户端核心</dt><dd class="mono">1.14.x</dd></div>
            <div><dt>包含线路</dt><dd>{{ protocols.filter(p => p.enabled).map(p => p.short).join(' / ') || '无已启用线路' }}</dd></div>
          </dl>
          <p class="credential-note"><ShieldCheck :size="15" aria-hidden="true" /><span>地址包含连接凭据。<br />请只在受信任的设备上使用。</span></p>
          <div v-if="managing" id="subscription-management" class="subscription-manage">
            <p>重置或撤销会让旧地址立即失效，设备上已下载的配置不会因此删除。</p>
            <div class="manage-actions">
              <button type="button" class="secondary-action" :disabled="!!pending" @click="confirm = 'rotate'"><RotateCcw :size="14" aria-hidden="true" />重置地址</button>
              <button type="button" class="secondary-action danger" :disabled="!!pending" @click="confirm = 'revoke'"><Trash2 :size="14" aria-hidden="true" />撤销地址</button>
            </div>
          </div>
        </section>

        <section class="lanes" aria-labelledby="lines-heading">
          <header class="lanes-head">
            <h2 id="lines-heading">接入线路</h2>
            <span class="line-count">{{ enabledCount }} / 2 已启用</span>
          </header>
          <div class="line-list">
            <article v-for="protocol in protocols" :key="protocol.id" class="lane" :class="{ inactive: !protocol.enabled }">
              <div class="lane-main">
                <div class="lane-title">
                  <component :is="protocol.id === 'reality' ? Cable : Radio" :size="18" aria-hidden="true" />
                  <h3>{{ protocol.short }}</h3>
                  <span class="transport">{{ protocol.transport }}</span>
                </div>
                <p class="lane-address mono">{{ protocol.address }}</p>
              </div>
              <button type="button" class="edit-action" @click="emit('edit', protocol.id)"><PencilLine :size="14" aria-hidden="true" /><span>编辑参数</span></button>
              <dl class="lane-states">
                <div>
                  <dt>服务端</dt>
                  <dd class="server-state" :data-tone="!protocol.enabled ? 'idle' : coreService.tone">
                    <span class="status-dot" aria-hidden="true"></span>
                    {{ !protocol.enabled ? '已停用' : coreService.tone === 'ok' ? '已启用' : coreService.label }}
                  </dd>
                </div>
                <div>
                  <dt>设备连接</dt>
                  <dd><span class="stamp" data-tone="idle">{{ protocol.enabled ? '未测试' : '未启用' }}</span></dd>
                </div>
              </dl>
              <div class="lane-foot">
                <span class="lane-note">{{ protocol.note }}</span>
              </div>
            </article>
          </div>
        </section>
      </div>
      <div class="device-note">
        <Info :size="15" aria-hidden="true" />
        <p><strong>设备连接未测试。</strong>服务运行和订阅可下载，不能确认设备已连通。请在客户端分别选择 Reality 和 Hysteria2 测试。</p>
      </div>
    </section>

    <section v-if="reportVisible" ref="reportElement" class="report-group" aria-labelledby="report-heading" :data-presenting="presenting || undefined">
      <header class="report-head">
        <div class="report-heading">
          <h2 id="report-heading">HY2 服务端检查</h2>
          <p class="report-summary" role="status" aria-live="polite" aria-atomic="true">
            <LoaderCircle v-if="diagnosing || presenting" class="check-spinner" :size="14" aria-hidden="true" />
            <Check v-else-if="report && !attentionCount" :size="14" aria-hidden="true" />
            <AlertTriangle v-else :size="14" aria-hidden="true" />
            {{ reportSummary }}
          </p>
        </div>
        <div class="report-actions">
          <time v-if="report?.checked_at" class="mono" :datetime="report.checked_at">{{ formatTimestamp(report.checked_at, true) }}</time>
          <button v-if="report && !diagnosing && !presenting" type="button" class="report-toggle secondary-action" :aria-expanded="reportExpanded" aria-controls="hy2-check-results" @click="reportExpanded = !reportExpanded">
            {{ reportExpanded ? '收起结果' : '查看结果' }}<ChevronDown :size="14" :class="{ open: reportExpanded }" aria-hidden="true" />
          </button>
        </div>
      </header>
      <div v-show="reportExpanded" id="hy2-check-results" class="report-body">
        <p v-if="requestFailed" class="field-error">未能获取检查结果。请点击「诊断 HY2」重试。</p>
        <ol v-else class="checks" :aria-busy="diagnosing || presenting">
          <li v-for="(check, index) in checks" :key="check.id" :data-status="index < revealedCount ? check.status || 'unknown' : 'pending'" :class="{ 'check-current': presenting && index === revealedCount, 'check-revealed': presenting && index < revealedCount }">
            <button type="button" class="check-toggle" :disabled="diagnosing || presenting || index >= revealedCount" :aria-expanded="index < revealedCount && expandedChecks.has(check.id)" :aria-controls="`hy2-check-detail-${check.id}`" @click="toggleCheck(check.id)">
              <span class="check-mark" aria-hidden="true">
                <LoaderCircle v-if="presenting && index === revealedCount" class="check-spinner" :size="15" />
                <span v-else-if="index >= revealedCount" class="check-pending"></span>
                <Check v-else-if="check.status === 'pass'" :size="15" />
                <AlertTriangle v-else-if="check.status === 'fail' || check.status === 'warn'" :size="15" />
                <Info v-else :size="15" />
              </span>
              <span class="check-name">{{ check.name }}</span>
              <span class="stamp" :data-tone="index < revealedCount ? statusTones[check.status] || 'idle' : 'idle'">{{ index < revealedCount ? statusLabels[check.status] || '未返回' : diagnosing ? '等待结果' : presenting && index === revealedCount ? '显示结果' : '待显示' }}</span>
              <ChevronDown v-if="index < revealedCount" class="check-chevron" :class="{ open: expandedChecks.has(check.id) }" :size="14" aria-hidden="true" />
            </button>
            <div v-show="index < revealedCount && expandedChecks.has(check.id)" :id="`hy2-check-detail-${check.id}`" class="check-detail">{{ check.message }}<span v-if="check.suggestion" class="check-hint">建议：{{ check.suggestion }}</span></div>
          </li>
        </ol>
        <p v-if="report && !presenting" class="report-note" :data-tone="failing ? 'bad' : 'idle'">
          <template v-if="failing">{{ failing }} 项未通过。请按建议修正后重新检查。</template>
          <template v-else-if="attentionCount">请展开需关注的项目核对详情，再重新诊断。</template>
          <template v-else>服务端检查已通过，设备连接仍需在客户端验证。</template>
        </p>
      </div>
    </section>
    <p v-else-if="reportInvalidated && config.hysteria2?.enabled" class="report-stale" role="status">节点配置已更改，请重新诊断。</p>
    <AlertDialog :open="!!confirm" @update:open="open => { if (!open) confirm = '' }">
      <AlertDialogContent>
        <AlertDialogTitle>{{ confirm === 'rotate' ? '重置订阅地址？' : '撤销订阅地址？' }}</AlertDialogTitle>
        <AlertDialogDescription>{{ confirm === 'rotate' ? '旧地址会立即失效。请在各设备上替换为新地址。' : '旧地址会立即失效，设备将无法再用它更新配置。' }}</AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <button type="button" class="primary-action danger" @click="request(confirm)">{{ confirm === 'rotate' ? '确认重置' : '确认撤销' }}</button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    <Dialog v-if="manualAddress" :open="true" @update:open="open => { if (!open) manualAddress = '' }">
      <DialogContent :show-close-button="false" @open-auto-focus="selectAddress">
        <DialogTitle>手动复制订阅</DialogTitle>
        <DialogDescription>浏览器没能写入剪贴板。请复制下方地址，只在自己的设备上使用。</DialogDescription>
        <textarea ref="field" class="manual-address" aria-label="订阅地址" readonly spellcheck="false" autocomplete="off" rows="3" :value="manualAddress" @focus="$event.target.select()" />
        <button type="button" class="primary-action justify-self-end" @click="manualAddress = ''">关闭</button>
      </DialogContent>
    </Dialog>
  </div>
</template>

<style scoped>
.access-stage { display: grid; gap: 24px; }
.access-group, .report-group { min-width: 0; padding: 8px; border: 1px solid var(--panel-border, var(--rule)); border-radius: 20px; background: var(--panel-bg, var(--paper-sunk)); box-shadow: var(--surface-shadow); }
.report-group { scroll-margin-block: 20px; }
.stage-head, .report-head { display: flex; align-items: center; justify-content: space-between; gap: 20px; padding: 18px 20px 23px; }
.stage-head h1 { font-size: 24px; line-height: 1.35; font-weight: 650; letter-spacing: -0.02em; }
.stage-note { margin: 7px 0 0; color: var(--ink-soft); font-size: 13px; line-height: 1.7; }
.stage-head > .secondary-action { flex-shrink: 0; background: var(--control-bg, var(--paper-sunk)); border-color: var(--surface-border, var(--rule)); }
.connection-grid { display: grid; grid-template-columns: minmax(0, 0.82fr) minmax(0, 1.18fr); gap: 12px; }
.subscription-panel, .lanes { min-width: 0; background: var(--paper-raised); border: 1px solid var(--surface-border, var(--rule)); border-radius: 16px; box-shadow: var(--surface-shadow); }
.subscription-panel { display: flex; flex-direction: column; padding: 26px 28px 24px; }
.section-title { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 10px; }
h2 { font-size: 16px; font-weight: 600; letter-spacing: -0.01em; }
.subscription-description { max-width: 34em; margin: 20px 0 0; color: var(--ink-soft); font-size: 13px; line-height: 1.85; }
.subscription-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 22px; }
.subscription-actions .primary-action { min-height: 40px; }
.subscription-details { display: grid; gap: 13px; margin: 26px 0 0; padding-top: 22px; border-top: 1px solid var(--rule-soft); }
.subscription-details > div { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 12px; align-items: baseline; }
.subscription-details dt { color: var(--ink-faint); font-size: 12px; }
.subscription-details dd { margin: 0; color: var(--ink); font-size: 13px; overflow-wrap: anywhere; }
.credential-note { display: flex; align-items: flex-start; gap: 9px; margin: auto 0 0; padding-top: 26px; color: var(--ink-faint); font-size: 12px; line-height: 1.75; }
.credential-note svg { flex-shrink: 0; margin-top: 3px; }
.subscription-manage { margin-top: 20px; padding-top: 18px; border-top: 1px solid var(--rule); }
.subscription-manage { animation: management-reveal 220ms cubic-bezier(.16, 1, .3, 1); }
.copy-confirmation { animation: copy-receipt 260ms cubic-bezier(.16, 1, .3, 1); }
@keyframes management-reveal { from { opacity: .65; clip-path: inset(0 0 22% 0); transform: translateY(-4px); } to { opacity: 1; clip-path: inset(0); transform: translateY(0); } }
@keyframes copy-receipt { from { opacity: .4; transform: scale(.65); } to { opacity: 1; transform: scale(1); } }
.subscription-manage p { margin: 0 0 12px; font-size: 12px; line-height: 1.7; }
.manage-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.lanes { overflow: hidden; }
.lanes-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 26px 28px 12px; }
.line-count { color: var(--ink-faint); font-size: 12px; white-space: nowrap; }
.line-list { padding: 0 28px; }
.lane { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 15px 16px; padding: 20px 0; }
.lane + .lane { border-top: 1px solid var(--rule-soft); }
.lane-main { min-width: 0; }
.lane-title { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.lane-title > svg { color: var(--ink-soft); flex-shrink: 0; }
.lane-title h3 { font-size: 16px; font-weight: 600; letter-spacing: 0; }
.transport { padding: 2px 6px; border-radius: 5px; color: var(--ink-faint); background: var(--paper-sunk); font-size: 12px; line-height: 1.5; }
.lane-address { margin: 10px 0 0; color: var(--ink); font-size: 13px; line-height: 1.5; overflow-wrap: anywhere; }
.lane-states { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 12px 28px; margin: 0; }
.lane-states > div { display: flex; align-items: center; gap: 9px; }
.lane-states dt { font-size: 12px; color: var(--ink-faint); }
.lane-states dd { display: flex; align-items: center; margin: 0; font-size: 12px; min-height: 24px; }
.server-state { display: inline-flex; align-items: center; gap: 5px; color: var(--ink-faint); white-space: nowrap; }
.server-state[data-tone='ok'] { color: var(--seal); }
.server-state[data-tone='bad'] { color: var(--stamp); }
.status-dot { width: 5px; height: 5px; flex-shrink: 0; border-radius: 50%; background: currentColor; }
.lane-foot { grid-column: 1 / -1; display: flex; justify-content: space-between; align-items: center; gap: 8px 16px; }
.lane-note { color: var(--ink-faint); font-size: 12px; line-height: 1.7; }
.primary-action, .secondary-action, .edit-action { display: inline-flex; align-items: center; justify-content: center; gap: 7px; font-family: var(--font-ui); font-size: 13px; font-weight: 500; white-space: nowrap; border-radius: 8px; transition: color 160ms ease, background-color 160ms ease, border-color 160ms ease; }
.primary-action { min-height: 36px; padding: 8px 14px; border: 1px solid var(--primary); background: var(--primary); color: var(--primary-foreground); }
.primary-action:hover:not(:disabled) { background: var(--primary-hover, color-mix(in srgb, var(--primary) 88%, var(--ink))); border-color: var(--primary-hover, color-mix(in srgb, var(--primary) 88%, var(--ink))); }
.secondary-action, .edit-action { min-height: 36px; padding: 7px 11px; border: 1px solid var(--surface-border, var(--rule)); background: var(--control-bg, var(--paper-sunk)); color: var(--ink-soft); }
.edit-action { align-self: start; }
.secondary-action:hover:not(:disabled), .edit-action:hover { background: var(--paper-sunk); color: var(--ink); border-color: var(--input); }
.primary-action:disabled, .secondary-action:disabled { background: var(--paper-sunk); color: var(--ink-faint); border-color: var(--rule); cursor: not-allowed; }
.secondary-action.danger { color: var(--stamp); }
.primary-action.danger { background: var(--stamp); border-color: var(--stamp); color: var(--destructive-foreground); }
.stamp { display: inline-flex; align-items: center; min-height: 24px; padding: 3px 7px; border: 1px solid var(--surface-border, var(--rule)); border-radius: 6px; box-shadow: none; background: var(--control-bg, var(--paper-sunk)); color: var(--ink-soft); font-family: var(--font-ui); font-size: 12px; font-weight: 500; letter-spacing: 0; text-indent: 0; line-height: 1.4; transform: none; animation: none; white-space: nowrap; }
.stamp[data-tone='pass'] { background: var(--seal-wash); color: var(--seal); }
.stamp[data-tone='fail'] { background: var(--stamp-wash); color: var(--stamp); }
.stamp[data-tone='warn'] { background: var(--amber-wash); color: var(--amber-ink); }
.device-note { display: flex; align-items: flex-start; gap: 8px; padding: 15px 16px 8px; color: var(--ink-faint); }
.device-note svg { flex-shrink: 0; margin-top: 2px; }
.device-note p { margin: 0; font-size: 12px; line-height: 1.8; color: var(--ink-faint); }
.device-note strong { font-weight: 500; color: var(--ink-soft); }
.report-head h2 { font-size: 16px; }
.report-heading { min-width: 0; }
.report-summary { display: flex; align-items: center; gap: 6px; margin: 7px 0 0; font-size: 12px; line-height: 1.6; color: var(--ink-soft); }
.report-summary svg { flex-shrink: 0; }
.report-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 10px 14px; }
.report-head time { font-size: 12px; color: var(--ink-faint); white-space: nowrap; }
.report-toggle svg, .check-chevron { transition: transform 180ms ease; }
.report-toggle svg.open, .check-chevron.open { transform: rotate(180deg); }
.report-body { border: 1px solid var(--surface-border, var(--rule)); border-radius: 16px; background: var(--paper-raised); padding: 8px 24px 20px; box-shadow: var(--surface-shadow); }
.checks { list-style: none; padding: 0; margin: 0; }
.checks li { border-bottom: 1px solid var(--rule-soft); font-size: 12px; }
.check-toggle { display: grid; grid-template-columns: 16px minmax(0, 1fr) auto 14px; align-items: center; gap: 10px; width: 100%; min-height: 52px; padding: 10px 0; border: 0; border-radius: 5px; background: transparent; font: inherit; text-align: left; color: var(--ink-soft); cursor: pointer; transition: background-color 160ms ease; }
.check-toggle:hover:not(:disabled) { background: var(--paper-sunk); }
.check-toggle:focus-visible { outline-offset: 2px; }
.check-toggle:disabled { cursor: default; }
.check-mark { display: inline-flex; align-items: center; justify-content: center; color: var(--ink-faint); }
.check-pending { width: 8px; height: 8px; border: 1px solid var(--ink-faint); border-radius: 50%; opacity: .6; }
.check-current .check-mark { color: var(--primary); }
.checks li[data-status='pass'] .check-mark { color: var(--seal); }
.checks li[data-status='fail'] .check-mark { color: var(--stamp); }
.checks li[data-status='warn'] .check-mark { color: var(--amber-ink); }
.check-name { color: var(--ink); font-weight: 500; overflow-wrap: anywhere; }
.checks li[data-status='pending'] .check-name { color: var(--ink-faint); }
.check-chevron { color: var(--ink-faint); }
.check-detail { padding: 0 24px 15px 26px; color: var(--ink-soft); overflow-wrap: anywhere; line-height: 1.8; }
.check-hint { display: block; margin-top: 3px; color: var(--ink-faint); }
.check-spinner { animation: check-spin 900ms linear infinite; }
.check-revealed .check-mark, .check-revealed .stamp { animation: check-reveal 160ms ease-out both; }
@keyframes check-spin { to { transform: rotate(360deg); } }
@keyframes check-reveal { from { opacity: .3; transform: translateY(3px); } to { opacity: 1; transform: translateY(0); } }
.report-note { margin: 15px 0 0; color: var(--ink-faint); font-size: 12px; line-height: 1.8; }
.report-note[data-tone='bad'], .field-error, .report-stale { color: var(--stamp); }
.field-error { margin: 10px 0 0; font-size: 12px; }
.report-stale { margin: 0; padding: 16px; background: var(--stamp-wash); border-radius: 12px; font-size: 12px; }
.manual-address { width: 100%; border: 1px solid var(--input); border-radius: 8px; padding: 12px; color: var(--ink); background: var(--control-bg, var(--paper-sunk)); font-family: var(--font-mono); font-size: 13px; resize: vertical; }
@media (max-width: 900px) {
  .connection-grid { grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr); }
  .subscription-panel { padding: 22px; }
  .lanes-head { padding: 22px 22px 10px; }
  .line-list { padding-inline: 22px; }
  .lane-states { gap: 8px 16px; }
  .lane-foot { align-items: flex-start; flex-direction: column; gap: 5px; }
  .subscription-details > div { grid-template-columns: minmax(0, 1fr); gap: 4px; }
}
@media (max-width: 700px) {
  .connection-grid { grid-template-columns: minmax(0, 1fr); }
  .subscription-details { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
  .subscription-details > div:last-child { grid-column: 1 / -1; }
  .credential-note { padding-top: 18px; }
  .credential-note br { display: none; }
  .lane-foot { align-items: center; flex-direction: row; }
}
@media (max-width: 460px) {
  .access-stage { gap: 16px; }
  .access-group, .report-group { padding: 6px; border-radius: 18px; }
  .stage-head { padding: 12px 10px 16px; align-items: flex-start; gap: 10px; }
  .stage-head h1 { font-size: 20px; }
  .stage-note { font-size: 12px; }
  .stage-head > .secondary-action { min-height: 32px; padding-inline: 8px; gap: 5px; }
  .subscription-panel { padding: 22px 16px; border-radius: 15px; }
  .subscription-description { margin-top: 14px; }
  .subscription-actions { margin-top: 18px; }
  .subscription-details { margin-top: 22px; padding-top: 18px; }
  .lanes { border-radius: 15px; }
  .lanes-head { padding: 22px 18px 7px; }
  .line-list { padding-inline: 18px; }
  .lane { gap: 14px 10px; }
  .lane-title { gap: 6px; }
  .lane-title > svg { display: none; }
  .lane-title h3 { font-size: 15px; }
  .edit-action { min-height: 31px; font-size: 12px; padding: 5px 8px; gap: 5px; }
  .lane-states { gap: 8px 14px; }
  .lane-states > div { gap: 6px; }
  .lane-foot { align-items: flex-start; flex-direction: column; gap: 4px; }
  .device-note { padding: 12px 10px 6px; }
  .report-head { flex-direction: column; align-items: flex-start; padding: 14px 12px 18px; gap: 8px; }
  .report-actions { width: 100%; justify-content: space-between; gap: 8px; }
  .report-body { padding-inline: 16px; border-radius: 15px; }
  .check-toggle { grid-template-columns: 16px minmax(0, 1fr) auto 12px; gap: 7px; }
  .check-detail { padding-left: 23px; padding-right: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .check-spinner, .check-revealed .check-mark, .check-revealed .stamp { animation: none; }
  .report-toggle svg, .check-chevron { transition: none; }
}
</style>
