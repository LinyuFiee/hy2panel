<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  CircleAlert,
  ClipboardCheck,
  Info,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck
} from '@lucide/vue'
import {
  Badge,
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from '@/components/ui'

const props = defineProps({
  state: { type: Object, required: true },
  report: { type: Object, default: null },
  entries: { type: Array, default: () => [] },
  logUnit: { type: String, default: 'sing-box' },
  busy: { type: Object, required: true }
})

const emit = defineEmits(['diagnostics', 'logs', 'recovery'])

const logBox = ref(null)
const selectedLogUnit = ref(props.logUnit)
const pendingLogUnit = ref(null)
const recoveryValue = ref(Boolean(props.state.config?.recovery?.auto_port))
const pendingRecovery = ref(null)
const recoveryRequestObserved = ref(false)
const recoveryFeedback = ref('')
const openChecks = ref(new Set())
let recoveryFeedbackTimer

const logUnits = [
  { value: 'sing-box', label: 'sing-box', short: '核心' },
  { value: 'panel', label: '面板', short: '面板' },
  { value: 'watchdog', label: '看门狗', short: '守护' },
  { value: 'apply', label: '配置应用', short: '应用' }
]

const statusIcons = { pass: CheckCircle2, warn: CircleAlert, fail: AlertCircle, info: Info }
const statusText = { pass: '正常', warn: '提醒', fail: '异常', info: '说明' }
const badgeVariant = { pass: 'success', warn: 'warning', fail: 'destructive', info: 'outline' }
const reportTotal = computed(() => props.report?.checks?.length || 0)
const infoCount = computed(() => Math.max(0, reportTotal.value - Number(props.report?.pass || 0) - Number(props.report?.warn || 0) - Number(props.report?.fail || 0)))
const lastPortChange = computed(() => {
  const timestamp = props.state.config?.recovery?.last_port_change || 0
  return timestamp > 0 ? new Date(timestamp * 1000).toLocaleString() : '尚未自动切换'
})
const diagnosticTitle = computed(() => {
  if (props.busy.diagnostics) return '正在检查服务状态'
  if (!props.report) return '等待首次检查'
  if (props.report.fail > 0) return `${props.report.fail} 项需要立即处理`
  if (props.report.warn > 0) return `${props.report.warn} 项建议复核`
  return '关键检查均已通过'
})
const diagnosticTone = computed(() => {
  if (!props.report) return 'idle'
  if (props.report.fail > 0) return 'danger'
  if (props.report.warn > 0) return 'warning'
  return 'success'
})
const diagnosticIcon = computed(() => ({
  idle: ClipboardCheck,
  danger: ShieldAlert,
  warning: CircleAlert,
  success: CheckCircle2
})[diagnosticTone.value])
const sortedChecks = computed(() => {
  const order = { fail: 0, warn: 1, info: 2, pass: 3 }
  return [...(props.report?.checks || [])].sort((a, b) => (order[a.status] ?? 4) - (order[b.status] ?? 4))
})
const recoveryStatus = computed(() => {
  if (props.busy.recovery || pendingRecovery.value !== null) return { tone: 'pending', text: '正在同步策略', icon: LoaderCircle }
  if (recoveryFeedback.value === 'reverted') return { tone: 'danger', text: '保存失败，显示已回滚', icon: RotateCcw }
  if (recoveryFeedback.value === 'saved') return { tone: 'success', text: '策略已同步', icon: CheckCircle2 }
  return recoveryValue.value
    ? { tone: 'success', text: '自动换端口已启用', icon: ShieldCheck }
    : { tone: 'neutral', text: '保守恢复模式', icon: ShieldCheck }
})

function setRecoveryFeedback(value) {
  window.clearTimeout(recoveryFeedbackTimer)
  recoveryFeedback.value = value
  recoveryFeedbackTimer = window.setTimeout(() => { recoveryFeedback.value = '' }, 5000)
}

function requestRecovery(value) {
  if (props.busy.recovery) return
  const enabled = value === true
  recoveryValue.value = enabled
  pendingRecovery.value = enabled
  recoveryRequestObserved.value = false
  recoveryFeedback.value = ''
  emit('recovery', enabled)
}

function requestLogs(value) {
  if (!value || props.busy.logs || value === props.logUnit) return
  selectedLogUnit.value = value
  pendingLogUnit.value = value
  emit('logs', value)
}

function refreshLogs() {
  if (!props.busy.logs) emit('logs', props.logUnit)
}

function setLogBox(element, unit) {
  if (unit === selectedLogUnit.value) logBox.value = element
}

function checkOpen(id) {
  return openChecks.value.has(id)
}

function setCheckOpen(id, open) {
  const next = new Set(openChecks.value)
  if (open) next.add(id)
  else next.delete(id)
  openChecks.value = next
}

watch(() => props.state.config?.recovery?.auto_port, value => {
  if (pendingRecovery.value === null || value === pendingRecovery.value) recoveryValue.value = Boolean(value)
})

watch(() => props.busy.recovery, async (busy, wasBusy) => {
  if (busy && pendingRecovery.value !== null) recoveryRequestObserved.value = true
  if (!busy && wasBusy && recoveryRequestObserved.value && pendingRecovery.value !== null) {
    await nextTick()
    const persisted = Boolean(props.state.config?.recovery?.auto_port)
    const saved = persisted === pendingRecovery.value
    recoveryValue.value = persisted
    pendingRecovery.value = null
    recoveryRequestObserved.value = false
    setRecoveryFeedback(saved ? 'saved' : 'reverted')
  }
})

watch(() => props.logUnit, async value => {
  selectedLogUnit.value = value
  pendingLogUnit.value = null
  await nextTick()
  if (logBox.value) logBox.value.scrollTop = logBox.value.scrollHeight
})

watch(() => props.busy.logs, (busy, wasBusy) => {
  if (!busy && wasBusy && pendingLogUnit.value && props.logUnit !== pendingLogUnit.value) {
    selectedLogUnit.value = props.logUnit
    pendingLogUnit.value = null
  }
})

watch(() => props.entries, async () => {
  await nextTick()
  if (logBox.value) logBox.value.scrollTop = logBox.value.scrollHeight
}, { deep: true })

watch(() => props.report, report => {
  openChecks.value = new Set((report?.checks || []).filter(check => check.status === 'fail' || check.status === 'warn').map(check => check.id))
}, { immediate: true })

onBeforeUnmount(() => window.clearTimeout(recoveryFeedbackTimer))
</script>
<template>
  <div class="maint-stage">
    <header class="stage-head">
      <div>
        <h1>维护与诊断</h1>
        <p class="stage-note">检查服务状态，查看日志，并管理故障恢复。</p>
      </div>
      <dl class="stage-facts">
        <div><dt>上次自检</dt><dd class="mono">{{ report ? new Date(report.checked_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '尚未运行' }}</dd></div>
        <div><dt>异常项目</dt><dd class="mono">{{ report ? (report.fail || 0) : '—' }}</dd></div>
      </dl>
    </header>

    <section class="verdict" :data-tone="diagnosticTone" :aria-busy="busy.diagnostics" aria-labelledby="verdict-heading">
      <div class="verdict-main">
        <span class="verdict-icon" aria-hidden="true">
          <LoaderCircle v-if="busy.diagnostics" :size="24" class="spin" />
          <component :is="diagnosticIcon" v-else :size="24" />
        </span>
        <div class="verdict-copy">
          <h2 id="verdict-heading">{{ diagnosticTitle }}</h2>
          <p v-if="busy.diagnostics">正在核对配置、服务、监听与网络状态，请稍候。</p>
          <p v-else-if="!report">运行只读检查，定位配置、服务或网络异常。</p>
          <p v-else>已完成 {{ reportTotal }} 项检查。请在设备上另行测试实际连接。</p>
        </div>
        <dl class="verdict-counts" aria-label="诊断结果摘要">
          <div class="is-pass"><dt>正常</dt><dd>{{ report ? (report.pass || 0) : '—' }}</dd></div>
          <div class="is-warn"><dt>提醒</dt><dd>{{ report ? (report.warn || 0) : '—' }}</dd></div>
          <div class="is-fail"><dt>异常</dt><dd>{{ report ? (report.fail || 0) : '—' }}</dd></div>
          <div class="is-info"><dt>说明</dt><dd>{{ report ? infoCount : '—' }}</dd></div>
        </dl>
        <Button class="run-button" :disabled="busy.diagnostics" @click="emit('diagnostics')">
          <LoaderCircle v-if="busy.diagnostics" :size="15" class="spin" />
          <Activity v-else :size="15" />
          {{ busy.diagnostics ? '正在逐项检查…' : report ? '重新自检' : '开始自检' }}
        </Button>
      </div>
    </section>

    <div class="operations-grid">
      <div class="operations-main">
        <section class="checklist group-panel" aria-labelledby="checklist-heading">
          <header class="panel-heading">
            <h2 id="checklist-heading">检查清单</h2>
            <span>{{ report ? `${reportTotal} 项 · 异常优先` : '配置、服务与网络' }}</span>
          </header>
          <div v-if="report" class="diagnostic-list work-surface">
            <Collapsible v-for="check in sortedChecks" :key="check.id" :open="checkOpen(check.id)" class="diagnostic-item" :data-status="check.status" @update:open="setCheckOpen(check.id, $event)">
              <CollapsibleTrigger class="diagnostic-trigger">
                <span class="check-icon"><component :is="statusIcons[check.status] || Info" :size="16" /></span>
                <span class="check-summary">
                  <span class="check-title"><strong>{{ check.name }}</strong><Badge :variant="badgeVariant[check.status] || 'outline'">{{ statusText[check.status] || check.status }}</Badge></span>
                  <span class="check-message">{{ check.message }}</span>
                </span>
                <ChevronDown :size="15" class="chevron" />
              </CollapsibleTrigger>
              <CollapsibleContent class="diagnostic-details">
                <div><span>检查结论</span><p>{{ check.message }}</p></div>
                <div><span>建议操作</span><p>{{ check.suggestion || '无需处理，保持当前配置并继续观察。' }}</p></div>
              </CollapsibleContent>
            </Collapsible>
          </div>
          <div v-else class="check-preview work-surface" :aria-busy="busy.diagnostics">
            <p class="preview-note">{{ busy.diagnostics ? '检查进行中，完成后会显示逐项结果。' : '尚未运行自检。检查只读取本机状态，不改动节点配置。' }}</p>
            <dl>
              <div><dt>配置与服务</dt><dd>语法校验、核心状态与端口监听</dd><span>{{ busy.diagnostics ? '检查中' : '待检查' }}</span></div>
              <div><dt>证书与网络</dt><dd>节点证书、DNS 与网络优化</dd><span>{{ busy.diagnostics ? '检查中' : '待检查' }}</span></div>
              <div><dt>设备连接</dt><dd>需在客户端选择线路后实际测试</dd><span>未测试</span></div>
            </dl>
          </div>
        </section>

        <section class="logs group-panel" aria-labelledby="logs-heading">
          <header class="panel-heading"><h2 id="logs-heading">运行日志</h2><span>最近 150 行 · 凭据已脱敏</span></header>
          <Tabs :model-value="selectedLogUnit" activation-mode="manual" class="log-tabs-root work-surface" @update:model-value="requestLogs">
            <div class="log-toolbar">
              <TabsList class="log-tabs" aria-label="日志单元">
                <TabsTrigger v-for="unit in logUnits" :key="unit.value" :value="unit.value" :disabled="busy.logs" class="log-tab"><span class="tab-full">{{ unit.label }}</span><span class="tab-short">{{ unit.short }}</span></TabsTrigger>
              </TabsList>
              <Button variant="outline" size="sm" class="refresh-button" :disabled="busy.logs" @click="refreshLogs"><RefreshCw :size="13" :class="{ spin: busy.logs }" /><span>{{ busy.logs ? '读取中' : '刷新' }}</span></Button>
            </div>
            <TabsContent v-for="unit in logUnits" :key="unit.value" :value="unit.value" class="log-panel">
              <div class="terminal-shell">
                <div class="terminal-bar" aria-hidden="true"><span>{{ unit.label }} 日志</span><em>{{ busy.logs ? '读取中' : unit.value === logUnit ? `${entries.length} 行` : '待加载' }}</em></div>
                <pre :ref="element => setLogBox(element, unit.value)" class="log-viewer" tabindex="0" role="log" aria-live="polite" :aria-busy="busy.logs" :aria-label="`${unit.label} 运行日志，可聚焦后滚动查看`"><template v-if="busy.logs"><span class="log-empty"><LoaderCircle :size="14" class="spin" />正在读取 {{ unit.label }} 日志…</span></template><template v-else-if="unit.value !== logUnit"><span class="log-empty">按 Enter 或空格加载此单元日志。</span></template><template v-else-if="!entries.length"><span class="log-empty">当前单元暂无日志。</span></template><template v-else><code><span v-for="(entry, index) in entries" :key="`${logUnit}-${index}`" class="log-line"><span class="line-number" aria-hidden="true">{{ String(index + 1).padStart(3, '0') }}</span>{{ entry }}<br /></span></code></template></pre>
              </div>
            </TabsContent>
          </Tabs>
        </section>
      </div>

      <aside class="operations-side" aria-label="恢复策略与维护说明">
        <section class="recovery group-panel" aria-labelledby="recovery-heading">
          <header class="panel-heading"><h2 id="recovery-heading">故障恢复</h2><ShieldCheck :size="17" aria-hidden="true" /></header>
          <div class="recovery-body work-surface">
            <Badge variant="outline" class="state-badge" :data-tone="recoveryStatus.tone" role="status" aria-live="polite"><component :is="recoveryStatus.icon" :size="12" :class="{ spin: recoveryStatus.tone === 'pending' }" />{{ recoveryStatus.text }}</Badge>
            <div class="recovery-row">
              <div class="recovery-title"><strong>进程崩溃自动重启</strong><Badge variant="success">始终启用</Badge></div>
              <p>systemd 自动拉起服务，看门狗每分钟复核实际监听。</p>
            </div>
            <div class="recovery-row">
              <div class="recovery-title">
                <label for="auto-port-recovery">连续异常后自动换端口</label>
                <Switch id="auto-port-recovery" class="policy-toggle" :model-value="recoveryValue" :disabled="busy.recovery" aria-label="连续异常后自动换端口" aria-describedby="recovery-boundary" @update:model-value="requestRecovery" />
              </div>
              <p>连续 3 次监听失败才触发，24 小时内最多一次。换端口后请刷新订阅，或重新导入客户端链接。</p>
              <span class="recovery-last">{{ lastPortChange === '尚未自动切换' ? lastPortChange : `上次切换：${lastPortChange}` }}</span>
            </div>
            <p id="recovery-boundary" class="boundary-note"><Info :size="14" aria-hidden="true" /><span>本机只能发现服务和监听异常；网络封堵需客户端或外部探测复核。</span></p>
          </div>
        </section>

        <section class="operator-notes group-panel" aria-labelledby="operator-heading">
          <header class="panel-heading"><h2 id="operator-heading">维护说明</h2><Info :size="17" aria-hidden="true" /></header>
          <div class="operator-body work-surface">
            <p>核心版本和面板更新在「设置」中操作。以下操作需登录服务器执行。</p>
            <dl class="command-list">
              <div><dt>备份配置</dt><dd><code>hy2 backup</code></dd></div>
              <div><dt>恢复备份</dt><dd><code>hy2 restore &lt;文件&gt;</code></dd></div>
              <div><dt>修改管理员密码</dt><dd><code>hy2 passwd</code></dd></div>
            </dl>
            <p class="command-note">备份包含连接凭据，请加密保存到服务器以外的位置。</p>
          </div>
        </section>
      </aside>
    </div>
  </div>
</template>
<style scoped>
.maint-stage { display: flex; flex-direction: column; gap: 1.4rem; font-size: 0.875rem; }
.stage-head { display: flex; align-items: center; justify-content: space-between; gap: 1rem 2rem; padding-block: 0.25rem; }
.stage-head h1 { font-size: 1.5rem; font-weight: 650; letter-spacing: -0.025em; line-height: 1.35; }
.stage-note { margin: 0.4rem 0 0; color: var(--ink-soft); font-size: 0.8125rem; line-height: 1.7; }
.stage-facts { display: flex; flex-shrink: 0; gap: 1.5rem; margin: 0; }
.stage-facts dt { color: var(--ink-faint); font-size: 0.75rem; }
.stage-facts dd { margin: 0.35rem 0 0; color: var(--ink); font-size: 0.8125rem; }
.verdict { border: 1px solid var(--panel-border, var(--rule)); border-radius: 20px; background: var(--panel-bg); box-shadow: var(--surface-shadow); }
.verdict-main { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: center; gap: 1.2rem; padding: 1.25rem 1.35rem; }
.verdict-icon { display: grid; place-items: center; width: 2.8rem; height: 2.8rem; border: 1px solid var(--surface-border, var(--rule)); border-radius: 12px; background: var(--control-bg, var(--paper-sunk)); color: var(--ink-soft); }
.verdict[data-tone="success"] .verdict-icon { color: var(--seal); background: var(--seal-wash); }
.verdict[data-tone="danger"] .verdict-icon { color: var(--stamp); background: var(--stamp-wash); }
.verdict[data-tone="warning"] .verdict-icon { color: var(--amber-ink); background: var(--amber-wash); }
.verdict-copy h2 { font-size: 1rem; font-weight: 600; letter-spacing: -0.01em; }
.verdict-copy p { max-width: 45ch; margin: 0.35rem 0 0; color: var(--ink-soft); font-size: 0.75rem; line-height: 1.7; }
.verdict-counts { display: flex; gap: 1.15rem; margin: 0; padding-inline: 1.25rem; border-left: 1px solid var(--rule); }
.verdict-counts > div { display: grid; gap: 0.3rem; min-width: 2rem; text-align: center; }
.verdict-counts dt { color: var(--ink-faint); font-size: 0.75rem; }
.verdict-counts dd { margin: 0; font-size: 1.15rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.verdict-counts .is-fail dd { color: var(--stamp); }
.verdict-counts .is-warn dd { color: var(--amber-ink); }
.verdict-counts .is-pass dd { color: var(--seal); }
.run-button { min-height: 2.5rem; }
.operations-grid { display: grid; grid-template-columns: minmax(0, 1.9fr) minmax(18rem, 1fr); gap: 1.25rem; align-items: start; }
.operations-main, .operations-side { display: grid; gap: 1.25rem; min-width: 0; }
.group-panel { min-width: 0; padding: 0.45rem; border: 1px solid var(--panel-border, var(--rule)); border-radius: 20px; background: var(--panel-bg, var(--paper-sunk)); box-shadow: var(--surface-shadow); }
.panel-heading { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem 1rem; min-height: 3.15rem; padding: 0.6rem 0.85rem 0.95rem; }
.panel-heading h2 { font-size: 0.875rem; font-weight: 600; letter-spacing: 0; }
.panel-heading > span, .panel-heading > svg { color: var(--ink-faint); font-size: 0.75rem; }
.work-surface { min-width: 0; border: 1px solid var(--surface-border, var(--rule)); border-radius: 16px; background: var(--paper-raised); }
.diagnostic-item + .diagnostic-item { border-top: 1px solid var(--rule); }
.diagnostic-trigger { display: grid; grid-template-columns: 1.25rem minmax(0, 1fr) 1rem; align-items: start; gap: 0.75rem; width: 100%; padding: 0.9rem 1.1rem; border: 0; background: transparent; text-align: left; transition: background 160ms ease; }
.diagnostic-trigger:hover { background: var(--mark); }
.diagnostic-item:first-child .diagnostic-trigger { border-radius: 15px 15px 0 0; }
.diagnostic-item:last-child[data-state="closed"] .diagnostic-trigger { border-radius: 0 0 15px 15px; }
.diagnostic-item:only-child[data-state="closed"] .diagnostic-trigger { border-radius: 15px; }
.check-icon { display: inline-flex; justify-content: center; margin-top: 0.2rem; color: var(--ink-faint); }
.diagnostic-item[data-status="pass"] .check-icon { color: var(--seal); }
.diagnostic-item[data-status="fail"] .check-icon { color: var(--stamp); }
.diagnostic-item[data-status="warn"] .check-icon { color: var(--amber-ink); }
.check-title { display: flex; align-items: center; flex-wrap: wrap; gap: 0.65rem; }
.check-title strong { color: var(--ink); font-size: 0.8125rem; font-weight: 600; }
.check-message { display: block; margin-top: 0.3rem; color: var(--ink-soft); font-size: 0.75rem; line-height: 1.65; overflow-wrap: anywhere; }
.chevron { margin-top: 0.2rem; color: var(--ink-faint); transition: transform 160ms ease; }
.diagnostic-item[data-state="open"] .chevron { transform: rotate(180deg); }
.diagnostic-details { display: grid; gap: 0.6rem; padding: 0 1.1rem 1rem 3.1rem; }
.diagnostic-details > div { display: grid; grid-template-columns: 4rem minmax(0, 1fr); gap: 0.75rem; }
.diagnostic-details span { color: var(--ink-faint); font-size: 0.75rem; line-height: 1.7; }
.diagnostic-details p { margin: 0; color: var(--ink-soft); font-size: 0.75rem; line-height: 1.7; overflow-wrap: anywhere; }
.check-preview { padding: 1.1rem 1.2rem; }
.preview-note { margin: 0 0 0.8rem; color: var(--ink-soft); font-size: 0.8125rem; line-height: 1.7; }
.check-preview dl { margin: 0; }
.check-preview dl > div { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0.3rem 1rem; padding: 0.8rem 0; }
.check-preview dl > div + div { border-top: 1px solid var(--rule); }
.check-preview dt { font-size: 0.8125rem; font-weight: 500; }
.check-preview dd { grid-column: 1; margin: 0; color: var(--ink-faint); font-size: 0.75rem; line-height: 1.65; }
.check-preview dl span { grid-column: 2; grid-row: 1 / span 2; align-self: center; color: var(--ink-faint); font-size: 0.75rem; }
.recovery-body, .operator-body { padding: 1.15rem 1.2rem; }
.state-badge { background: var(--control-bg, var(--paper-sunk)); }
.state-badge[data-tone="success"] { color: var(--seal); }
.state-badge[data-tone="danger"] { color: var(--stamp); }
.recovery-row { padding: 1rem 0; }
.recovery-row + .recovery-row { border-top: 1px solid var(--rule); }
.recovery-title { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.65rem; }
.recovery-title strong, .recovery-title label { font-size: 0.8125rem; font-weight: 600; }
.recovery-title :deep(button) { flex-shrink: 0; }
.recovery-row p, .operator-body > p { margin: 0.55rem 0 0; color: var(--ink-soft); font-size: 0.75rem; line-height: 1.8; }
.recovery-last { display: block; margin-top: 0.65rem; color: var(--ink-faint); font-size: 0.75rem; line-height: 1.65; }
.boundary-note { display: flex; align-items: flex-start; gap: 0.5rem; margin: 0; padding-top: 1rem; border-top: 1px solid var(--rule); color: var(--ink-faint); font-size: 0.75rem; line-height: 1.8; }
.boundary-note > svg { flex-shrink: 0; margin-top: 0.2rem; }
.operator-body > p:first-child { margin-top: 0; }
.command-list { margin: 0.85rem 0 0; }
.command-list > div { padding: 0.75rem 0; }
.command-list > div + div { border-top: 1px solid var(--rule); }
.command-list dt { color: var(--ink-soft); font-size: 0.75rem; }
.command-list dd { margin: 0.3rem 0 0; font-size: 0.75rem; overflow-wrap: anywhere; }
.command-list code { color: var(--ink); font-family: var(--font-mono); }
.operator-body .command-note { margin-top: 0.8rem; color: var(--ink-faint); }
.log-tabs-root { padding: 0.9rem; }
.log-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 0.6rem; margin-bottom: 0.9rem; }
.log-tabs { display: inline-flex; min-height: 2.3rem; height: auto; padding: 3px; border: 1px solid var(--surface-border, var(--rule)); border-radius: 10px; background: var(--control-bg, var(--paper-sunk)); }
.log-tab { min-height: 2rem; padding: 0.35rem 0.65rem; border: 0; border-radius: 6px; color: var(--ink-soft); font-size: 0.75rem; }
.log-tab[data-state="active"] { background: var(--mark); color: var(--ink); box-shadow: inset 0 0 0 1px var(--surface-border, var(--rule)); font-weight: 600; }
.tab-short { display: none; }
.log-panel { margin: 0; }
.refresh-button { min-height: 2.3rem; }
.terminal-shell { overflow: hidden; border: 1px solid var(--surface-border, var(--rule)); border-radius: 11px; background: var(--control-bg, var(--paper-sunk)); }
.terminal-bar { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 0.7rem 0.9rem; border-bottom: 1px solid var(--rule); color: var(--ink-soft); font-size: 0.75rem; }
.terminal-bar em { color: var(--ink-faint); font-style: normal; }
.log-viewer { min-height: 14rem; max-height: 25rem; overflow: auto; margin: 0; padding: 1rem 0.9rem; color: var(--ink-soft); font-family: var(--font-mono); font-size: 0.75rem; line-height: 1.9; white-space: pre-wrap; overflow-wrap: anywhere; tab-size: 2; }
.log-viewer:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }
.line-number { display: inline-block; width: 1.8rem; margin-right: 0.65rem; color: var(--ink-faint); user-select: none; }
.log-empty { display: inline-flex; align-items: center; gap: 0.5rem; color: var(--ink-faint); }
.spin { animation: spin 900ms linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (max-width: 1050px) {
  .verdict-main { grid-template-columns: auto minmax(0, 1fr) auto; gap: 1rem; }
  .verdict-counts { grid-column: 2; grid-row: 2; justify-content: flex-start; padding: 0; border-left: 0; }
  .run-button { grid-column: 3; grid-row: 1 / span 2; }
  .operations-grid { grid-template-columns: minmax(0, 1.65fr) minmax(17rem, 1fr); gap: 1rem; }
  .tab-full { display: none; }
  .tab-short { display: inline; }
}
@media (max-width: 800px) {
  .operations-grid { grid-template-columns: minmax(0, 1fr); }
  .operations-side { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
}
@media (max-width: 560px) {
  .stage-head { align-items: flex-start; flex-direction: column; gap: 0.8rem; }
  .stage-facts { gap: 1.2rem; }
  .stage-facts > div { display: flex; align-items: baseline; gap: 0.5rem; }
  .stage-facts dd { margin: 0; }
  .verdict-main { grid-template-columns: auto minmax(0, 1fr); padding: 1.15rem; gap: 0.85rem; }
  .verdict-counts { grid-column: 1 / -1; grid-row: auto; justify-content: space-around; padding-top: 0.5rem; }
  .run-button { grid-column: 1 / -1; grid-row: auto; width: 100%; }
  .operations-side { grid-template-columns: minmax(0, 1fr); }
  .panel-heading { padding-inline: 0.6rem; }
  .diagnostic-trigger { padding: 0.9rem; gap: 0.55rem; }
  .diagnostic-details { padding: 0 0.9rem 0.9rem 2.7rem; }
  .diagnostic-details > div { grid-template-columns: minmax(0, 1fr); gap: 0.15rem; }
  .check-preview, .recovery-body, .operator-body { padding: 1rem; }
  .log-tabs-root { padding: 0.8rem; }
  .log-toolbar { flex-wrap: wrap; }
  .log-tab { padding-inline: 0.55rem; }
  .log-viewer { padding: 0.75rem; }
}
@media (prefers-reduced-motion: reduce) {
  .spin { animation: none; }
  .chevron, .diagnostic-trigger { transition: none; }
}
</style>
