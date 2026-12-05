<script setup>
import { computed, ref, watch } from 'vue'
import {
  Check,
  Circle,
  CircleAlert,
  Database,
  Download,
  ExternalLink,
  Gauge,
  KeyRound,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Trash2,
  XCircle
} from '@lucide/vue'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Badge,
  Button,
  Field,
  FieldDescription,
  FieldLabel,
  Input,
  NativeSelect,
  NativeSelectOption,
  Progress,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger
} from '@/components/ui'
import ThemeToggle from './ThemeToggle.vue'
import { formatBytes } from '../utils'

const props = defineProps({
  state: { type: Object, required: true },
  busy: { type: Object, required: true },
  singBox: { type: Object, default: null },
  singBoxLoading: { type: Boolean, default: false }
})

const emit = defineEmits([
  'save-racknerd',
  'clear-racknerd',
  'apply-bbr',
  'check-update',
  'apply-update',
  'switch-sing-box',
  'rollback-sing-box'
])

const apiKey = ref('')
const apiHash = ref('')
const activeCategory = ref('version')
const categories = [
  { value: 'version', label: '版本与更新', icon: RefreshCw },
  { value: 'network', label: '网络', icon: Gauge },
  { value: 'vendor', label: '供应商', icon: Database },
  { value: 'security', label: '安全与外观', icon: ShieldCheck }
]
const selectedVersion = ref('')
const versions = computed(() => props.singBox?.versions || [])
const operation = computed(() => props.singBox?.operation || {})
const operationStatus = computed(() => operation.value.status || 'idle')
const operationRunning = computed(() => operationStatus.value === 'running')
const selectedRelease = computed(() => versions.value.find(entry => entry.version === selectedVersion.value) || null)
const coreControlsDisabled = computed(() => props.singBoxLoading || props.busy.singBox || operationRunning.value)

const switchDisabledReason = computed(() => {
  if (props.singBoxLoading) return '正在读取兼容版本，请稍候。'
  if (props.busy.updating || props.state.update?.updating) return '面板更新正在运行，请等待完成。'
  if (props.busy.singBox) return '请求正在提交，请勿重复操作。'
  if (operationRunning.value) return '已有核心版本任务运行中。'
  if (!versions.value.length) return '兼容版本清单暂不可用。'
  if (!selectedVersion.value) return '请先选择目标版本。'
  if (selectedVersion.value === props.singBox?.current_version) return '所选版本已经在运行。'
  return ''
})
const rollbackDisabledReason = computed(() => {
  if (props.singBoxLoading) return '正在读取核心状态，请稍候。'
  if (props.busy.updating || props.state.update?.updating) return '面板更新正在运行，请等待完成。'
  if (props.busy.singBox) return '请求正在提交，请勿重复操作。'
  if (operationRunning.value) return '已有核心版本任务运行中。'
  if (!props.singBox?.can_rollback || !props.singBox?.previous_version) return '尚无可恢复的上一版本。'
  return ''
})
const bbrDisabledReason = computed(() => {
  if (props.busy.bbr) return ''
  if (operationRunning.value || props.busy.singBox) return 'sing-box 核心版本任务正在运行。'
  if (props.busy.updating || props.state.update?.updating) return '面板更新正在运行。'
  return ''
})
const updateDisabledReason = computed(() => {
  if (operationRunning.value || props.busy.singBox) return 'sing-box 核心版本任务正在运行。'
  return ''
})
const maintenanceLocked = computed(() => Boolean(
  operationRunning.value ||
  props.busy.singBox ||
  props.busy.updating ||
  props.state.update?.updating
))

const coreSteps = [
  { id: 'requested', label: '提交任务' },
  { id: 'downloading', label: '下载校验' },
  { id: 'preflight', label: '兼容检查' },
  { id: 'switching', label: '切换重启' },
  { id: 'committed', label: '健康确认' }
]
const phaseAliases = {
  verifying: 'downloading',
  installing: 'downloading',
  restarting: 'switching',
  restarting_core: 'switching',
  healthcheck: 'committed',
  health_check: 'committed',
  completed: 'committed',
  rollback: 'rolling_back'
}
const normalizedPhase = computed(() => phaseAliases[operation.value.phase] || operation.value.phase || 'requested')
const operationSucceeded = computed(() => ['succeeded', 'completed', 'success'].includes(operationStatus.value))
const rollbackSucceeded = computed(() => operationStatus.value === 'failed_rolled_back' || normalizedPhase.value === 'rolled_back' || operation.value.rollback?.succeeded === true)
const rollbackFailed = computed(() => operationStatus.value === 'rollback_failed' || normalizedPhase.value === 'rollback_failed')
const operationFailed = computed(() => !operationRunning.value && !operationSucceeded.value && operationStatus.value !== 'idle' && !rollbackSucceeded.value)
const hasOperation = computed(() => Boolean(operation.value.id || operation.value.status || operation.value.phase || operation.value.message))
const timelineSteps = computed(() => {
  const steps = coreSteps.map(step => ({ ...step }))
  if (rollbackSucceeded.value || rollbackFailed.value || ['rolling_back', 'rolled_back', 'rollback_failed'].includes(normalizedPhase.value)) {
    steps.push({ id: 'rollback', label: '自动回滚' })
  }
  return steps
})
const operationActiveIndex = computed(() => {
  if (['rolling_back', 'rolled_back', 'rollback_failed'].includes(normalizedPhase.value)) return timelineSteps.value.length - 1
  const index = coreSteps.findIndex(step => step.id === normalizedPhase.value)
  return Math.max(0, index)
})
const operationProgress = computed(() => {
  if (operationSucceeded.value || operationFailed.value || rollbackSucceeded.value || rollbackFailed.value) return 100
  return ((operationActiveIndex.value + 0.55) / Math.max(1, timelineSteps.value.length)) * 100
})
const operationVisual = computed(() => {
  if (rollbackFailed.value) return { tone: 'danger', label: '回滚失败', icon: XCircle }
  if (rollbackSucceeded.value) return { tone: 'rollback', label: '失败后已恢复', icon: RotateCcw }
  if (operationFailed.value) return { tone: 'danger', label: '任务失败', icon: XCircle }
  if (operationSucceeded.value) return { tone: 'success', label: '任务完成', icon: ShieldCheck }
  if (operationRunning.value) return { tone: 'running', label: '任务运行中', icon: LoaderCircle }
  return { tone: 'idle', label: '暂无任务', icon: Circle }
})

const updateChecking = computed(() => Boolean(props.busy.updateCheck || props.state.update?.checking))
const updateRunning = computed(() => Boolean(props.busy.updating || props.state.update?.updating))
const updateStatusText = computed(() => {
  if (updateRunning.value) return '正在安装面板更新'
  if (updateChecking.value) return '正在检查 Release'
  if (props.state.update?.error) return '最近操作失败'
  if (props.state.update?.available) return `v${props.state.update.latest_version} 可用`
  if (props.state.update?.latest_version) return '当前已是最新版本'
  return '尚未检查更新'
})

watch(() => [props.singBox?.recommended_version, props.singBox?.current_version, versions.value.length], () => {
  if (!versions.value.some(entry => entry.version === selectedVersion.value)) {
    selectedVersion.value = props.singBox?.recommended_version || props.singBox?.current_version || versions.value[0]?.version || ''
  }
}, { immediate: true })

function timelineStepState(index, step) {
  if (!hasOperation.value) return 'idle'
  if (step.id === 'rollback') {
    if (rollbackFailed.value) return 'failed'
    if (rollbackSucceeded.value) return 'rollback-success'
    return 'active'
  }
  if (rollbackSucceeded.value || rollbackFailed.value) return 'done'
  if ((operationFailed.value || operationRunning.value) && index === operationActiveIndex.value) return operationFailed.value ? 'failed' : 'active'
  if (operationSucceeded.value || index < operationActiveIndex.value) return 'done'
  return 'pending'
}

function timelineStepIcon(value) {
  if (value === 'done' || value === 'rollback-success') return Check
  if (value === 'failed') return XCircle
  if (value === 'active') return LoaderCircle
  return Circle
}

function saveRackNerd() {
  emit('save-racknerd', { apiKey: apiKey.value, apiHash: apiHash.value })
}

function clearCredentials() {
  apiKey.value = ''
  apiHash.value = ''
}

function showVendorSettings() {
  activeCategory.value = 'vendor'
}

defineExpose({ clearCredentials, showVendorSettings })
</script>
<template>
  <div class="settings-stage">
    <header class="stage-head">
      <div>
        <h1>设置</h1>
        <p class="stage-note">管理核心版本、网络优化、供应商连接和界面外观。</p>
      </div>
      <dl class="stage-facts">
        <div>
          <dt>核心</dt>
          <dd class="mono">{{ singBox?.current_version ? `v${singBox.current_version}` : '读取中' }}</dd>
        </div>
        <div>
          <dt>面板</dt>
          <dd class="mono">{{ state.update?.current_version ? `v${state.update.current_version}` : '—' }}</dd>
        </div>
      </dl>
    </header>

    <Tabs v-model="activeCategory" :unmount-on-hide="false" class="settings-shell">
      <TabsList class="settings-tabs" aria-label="设置分类">
        <TabsTrigger v-for="category in categories" :key="category.value" :value="category.value" class="settings-tab">
          <component :is="category.icon" :size="16" aria-hidden="true" />{{ category.label }}
        </TabsTrigger>
      </TabsList>

      <p v-if="maintenanceLocked" class="maintenance-lock-note" role="status">当前有维护任务执行中；相互冲突的版本、网络或面板操作会保持禁用，直至任务完成。</p>

      <TabsContent value="version" class="settings-panel">
        <section id="version" class="setting-section version-section" aria-labelledby="version-heading">
          <header class="section-head">
            <h2 id="version-heading">版本与更新</h2>
            <span>核心切换会短暂中断代理连接</span>
          </header>

          <div class="version-grid">
          <article class="card core-card" data-testid="sing-box-version-card">
            <header class="card-head">
              <div class="card-title">
                <h3>sing-box 核心</h3>
                <small>选择经过兼容验证的官方版本，支持切换与回滚。</small>
              </div>
              <Badge :variant="operationRunning ? 'warning' : state.status?.sing_box === 'active' ? 'success' : 'outline'">{{ operationRunning ? '维护中' : state.status?.sing_box === 'active' ? '运行中' : '未运行' }}</Badge>
            </header>

            <div class="card-body core-body">
              <template v-if="singBox">
                <div class="version-tiles">
                  <div class="tile">
                    <span>当前运行版本</span>
                    <strong class="tnum">{{ singBox.current_version ? `v${singBox.current_version}` : '未知' }}</strong>
                    <small>服务器当前使用</small>
                  </div>
                  <div class="tile">
                    <span>上一版本</span>
                    <strong class="tnum">{{ singBox.previous_version ? `v${singBox.previous_version}` : '暂无' }}</strong>
                    <small>{{ singBox.can_rollback ? '可用于手动回滚' : '没有回滚快照' }}</small>
                  </div>
                  <div class="tile">
                    <span>推荐版本</span>
                    <strong class="tnum">{{ singBox.recommended_version ? `v${singBox.recommended_version}` : '未知' }}</strong>
                    <small>兼容清单推荐</small>
                  </div>
                </div>

                <div class="version-workbench">
                  <div class="version-field">
                    <label for="sing-box-version">目标版本</label>
                    <NativeSelect
                      id="sing-box-version"
                      v-model="selectedVersion"
                      class="version-select"
                      :disabled="coreControlsDisabled || !versions.length"
                      aria-describedby="version-help"
                    >
                      <NativeSelectOption v-for="entry in versions" :key="entry.version" :value="entry.version">
                        v{{ entry.version }}{{ entry.status === 'recommended' ? ' · 推荐' : '' }}{{ entry.version === singBox.current_version ? ' · 当前' : '' }}
                      </NativeSelectOption>
                    </NativeSelect>
                    <p id="version-help" class="control-reason">{{ switchDisabledReason || '切换会重启 sing-box；健康检查失败时服务器自动恢复上一版本。' }}</p>
                  </div>
                  <details class="release-meta">
                    <summary>下载与校验详情</summary>
                    <div>
                      <span>官方资产</span>
                      <strong>{{ selectedRelease?.asset_name || '正在读取兼容版本…' }}</strong>
                      <small v-if="selectedRelease" class="tnum">{{ formatBytes(selectedRelease.size) }} · SHA-256 固定校验</small>
                    </div>
                    <a v-if="selectedRelease?.release_url" :href="selectedRelease.release_url" target="_blank" rel="noopener noreferrer">Release <ExternalLink :size="13" /></a>
                  </details>
                </div>

                <div class="action-row">
                  <AlertDialog>
                    <AlertDialogTrigger as-child>
                      <Button :disabled="Boolean(switchDisabledReason)">
                        <RefreshCw :size="15" :class="{ spin: operationRunning && operation.action === 'switch' }" />
                        {{ operationRunning && operation.action === 'switch' ? '正在切换…' : '切换核心' }}
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>切换到 sing-box v{{ selectedVersion }}？</AlertDialogTitle>
                        <AlertDialogDescription>代理连接会短暂中断。服务器将下载并校验官方资产，执行兼容检查、重启与健康确认；失败时自动尝试恢复当前版本。</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>取消</AlertDialogCancel>
                        <AlertDialogAction @click="emit('switch-sing-box', selectedVersion)">确认切换</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>

                  <AlertDialog>
                    <AlertDialogTrigger as-child>
                      <Button variant="outline" :disabled="Boolean(rollbackDisabledReason)">
                        <RotateCcw :size="15" :class="{ spin: operationRunning && operation.action === 'rollback' }" />
                        {{ operationRunning && operation.action === 'rollback' ? '正在回滚…' : '回滚上一版本' }}
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>回滚到 v{{ singBox.previous_version }}？</AlertDialogTitle>
                        <AlertDialogDescription>当前连接会短暂中断。回滚仍会经过服务重启与健康检查，完成后当前版本与上一版本记录会交换。</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>取消</AlertDialogCancel>
                        <AlertDialogAction class="destructive-dialog-action" @click="emit('rollback-sing-box')">确认回滚</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
                <p v-if="rollbackDisabledReason" class="disabled-reason">回滚不可用：{{ rollbackDisabledReason }}</p>

                <div v-if="hasOperation" class="operation-timeline" :data-tone="operationVisual.tone" role="status" aria-live="polite">
                  <div class="timeline-header">
                    <div class="timeline-state">
                      <component :is="operationVisual.icon" :size="16" :class="{ spin: operationRunning }" />
                      <div><span>核心版本任务</span><strong>{{ operationVisual.label }}</strong></div>
                    </div>
                    <Badge variant="outline">{{ operation.action === 'rollback' ? '手动回滚' : operation.target_version ? `目标 v${operation.target_version}` : '版本维护' }}</Badge>
                  </div>
                  <div class="timeline-track" aria-label="任务进度">
                    <Progress :model-value="operationProgress" class="timeline-progress" />
                    <ol :class="{ 'has-rollback': timelineSteps.length > 5 }">
                      <li v-for="(step, index) in timelineSteps" :key="step.id" :data-state="timelineStepState(index, step)">
                        <span><component :is="timelineStepIcon(timelineStepState(index, step))" :size="12" :class="{ spin: timelineStepState(index, step) === 'active' }" /></span>
                        <em>{{ step.label }}</em>
                      </li>
                    </ol>
                  </div>
                  <div class="timeline-message">
                    <CircleAlert v-if="operationVisual.tone === 'danger'" :size="15" />
                    <RotateCcw v-else-if="operationVisual.tone === 'rollback'" :size="15" />
                    <ShieldCheck v-else :size="15" />
                    <p>{{ operation.message || '核心维护任务正在处理。' }}</p>
                  </div>
                </div>
              </template>

              <div v-else class="core-empty" :aria-busy="singBoxLoading" role="status">
                <div v-if="singBoxLoading" class="version-skeleton" aria-hidden="true"><i></i><i></i><i></i></div>
                <strong>{{ singBoxLoading ? '正在读取核心版本' : '核心版本信息暂不可用' }}</strong>
                <span>{{ singBoxLoading ? '正在同步兼容清单与最近任务。' : '稍后重新进入此页面以重试。' }}</span>
              </div>
            </div>
          </article>

          <article class="card panel-update-card">
            <header class="card-head">
              <div class="card-title">
                <h3>面板更新</h3>
                <small>从官方 Release 检测，安装前强制校验 SHA-256。</small>
              </div>
              <Badge v-if="state.update?.available" variant="success">发现新版本</Badge><Badge v-else :variant="state.update?.error ? 'destructive' : 'outline'">{{ updateRunning ? '更新中' : updateChecking ? '检测中' : state.update?.error ? '操作失败' : state.update?.latest_version ? '已是最新' : '未检测' }}</Badge>
            </header>
            <div class="card-body stack">
              <div class="update-summary">
                <div><span>当前版本</span><strong class="tnum">v{{ state.update?.current_version || '未知' }}</strong></div>
                <div><span>最新版本</span><strong class="tnum">{{ state.update?.latest_version ? `v${state.update.latest_version}` : '尚未检测' }}</strong></div>
                <div class="operation-readout"><span>操作状态</span><strong>{{ updateStatusText }}</strong></div>
              </div>
              <div class="action-row">
                <Button variant="outline" :disabled="updateChecking || updateRunning" @click="emit('check-update')"><RefreshCw :size="15" :class="{ spin: updateChecking }" />{{ updateChecking ? '正在检测…' : '检测更新' }}</Button>
                <AlertDialog v-if="state.update?.available">
                  <AlertDialogTrigger as-child><Button :disabled="updateRunning || Boolean(updateDisabledReason)"><Download :size="15" />{{ updateRunning ? '正在更新…' : '立即更新' }}</Button></AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader><AlertDialogTitle>更新面板到 v{{ state.update.latest_version }}？</AlertDialogTitle><AlertDialogDescription>面板会短暂重启，但节点配置会保留。服务器将在安装前校验升级包，失败时自动尝试回滚到当前版本。</AlertDialogDescription></AlertDialogHeader>
                    <AlertDialogFooter><AlertDialogCancel>取消</AlertDialogCancel><AlertDialogAction @click="emit('apply-update')">确认更新</AlertDialogAction></AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
                <Button as="a" variant="outline" href="https://github.com/LinyuFiee/hy2panel" target="_blank" rel="noopener noreferrer">GitHub <ExternalLink :size="14" /></Button>
                <Button v-if="state.update?.release_url" as="a" variant="ghost" :href="state.update.release_url" target="_blank" rel="noopener noreferrer">Release <ExternalLink :size="14" /></Button>
              </div>
              <p v-if="updateDisabledReason && state.update?.available" class="disabled-reason">更新不可用：{{ updateDisabledReason }}</p>
              <p v-if="state.update?.message" class="operation-message" :data-tone="state.update?.error ? 'danger' : updateRunning ? 'pending' : 'success'" role="status"><LoaderCircle v-if="updateRunning" :size="14" class="spin" /><CircleAlert v-else-if="state.update?.error" :size="14" /><ShieldCheck v-else :size="14" />{{ state.update.message }}</p>
              <p v-if="state.update?.error" class="error-message" role="status">{{ state.update.error }}</p>
              <div class="update-guidance">
                <ShieldCheck :size="17" aria-hidden="true" />
                <div><strong>配置保留，安装前校验</strong><p>更新不会覆盖节点配置。核心和面板可能短暂重启，请等待任务完成后再操作。</p></div>
              </div>
            </div>
          </article>
          </div>
        </section>
      </TabsContent>

      <TabsContent value="network" class="settings-panel">
        <section id="network" class="setting-section focused-section" aria-labelledby="network-heading">
          <header class="section-head">
            <h2 id="network-heading">网络</h2>
            <span>服务器 TCP 拥塞控制</span>
          </header>
          <article class="card">
            <header class="card-head">
              <div class="card-title">
                <h3>BBR 网络优化</h3>
                <small>应用 BBR + fq 网络参数，优化 TCP 连接。</small>
              </div>
              <Badge :variant="state.status.bbr_enabled ? 'success' : 'warning'">{{ state.status.bbr_enabled ? '已启用' : '待处理' }}</Badge>
            </header>
            <div class="card-body stack">
              <div class="readout-grid">
                <div><span>拥塞控制</span><strong>{{ state.status.congestion_control || '未知' }}</strong></div>
                <div><span>队列规则</span><strong>{{ state.status.default_qdisc || '未知' }}</strong></div>
              </div>
              <p class="network-note"><Gauge :size="14" /><span>BBR 主要优化 TCP；Hysteria2 使用 QUIC 自有拥塞控制，不会被 BBR 直接加速。</span></p>
              <AlertDialog>
                <AlertDialogTrigger as-child><Button variant="outline" class="fit-action" :disabled="busy.bbr || Boolean(bbrDisabledReason)"><RotateCcw :size="15" :class="{ spin: busy.bbr }" />{{ busy.bbr ? '正在应用…' : '应用 BBR + fq' }}</Button></AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader><AlertDialogTitle>应用 BBR + fq 模板？</AlertDialogTitle><AlertDialogDescription>系统将写入并立即加载 BBR + fq 内核网络参数。此操作影响服务器的 TCP 连接，节点协议配置会保留。</AlertDialogDescription></AlertDialogHeader>
                  <AlertDialogFooter><AlertDialogCancel>取消</AlertDialogCancel><AlertDialogAction @click="emit('apply-bbr')">确认应用</AlertDialogAction></AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
              <p v-if="bbrDisabledReason" class="disabled-reason">当前不可用：{{ bbrDisabledReason }}</p>
            </div>
          </article>
        </section>
      </TabsContent>

      <TabsContent value="vendor" class="settings-panel">
        <section id="vendor" class="setting-section focused-section" aria-labelledby="vendor-heading">
          <header class="section-head">
            <h2 id="vendor-heading">供应商</h2>
            <span>连接套餐流量数据</span>
          </header>
          <article class="card">
            <header class="card-head">
              <div class="card-title">
                <h3>RackNerd 官方流量</h3>
                <small>读取这台 VPS 的套餐用量，与代理流量分开显示。</small>
              </div>
              <Badge v-if="state.racknerd?.configured" variant="success"><ShieldCheck :size="13" />已配置</Badge>
              <Badge v-else variant="outline">未配置</Badge>
            </header>
            <div class="card-body stack">
              <form class="credential-form" @submit.prevent="saveRackNerd">
                <div class="credential-fields">
                  <Field>
                    <FieldLabel for="racknerd-api-key">API Key</FieldLabel>
                    <Input id="racknerd-api-key" v-model="apiKey" type="password" autocomplete="off" :disabled="busy.racknerd" :placeholder="state.racknerd?.configured ? '已保存；输入新 Key 可替换' : '输入该 VPS 的 API Key'" />
                  </Field>
                  <Field>
                    <FieldLabel for="racknerd-api-hash">API Hash</FieldLabel>
                    <Input id="racknerd-api-hash" v-model="apiHash" type="password" autocomplete="off" :disabled="busy.racknerd" :placeholder="state.racknerd?.configured ? '已保存；输入新 Hash 可替换' : '输入 API Hash'" />
                  </Field>
                </div>
                <FieldDescription class="field-help">凭据保存在服务器，不会再次显示。已配置时，留空字段会保留原值。</FieldDescription>
                <div class="action-row">
                  <Button type="submit" :disabled="busy.racknerd"><KeyRound :size="15" />{{ busy.racknerd ? '正在验证…' : '保存并获取流量' }}</Button>
                  <AlertDialog v-if="state.racknerd?.configured">
                    <AlertDialogTrigger as-child><Button type="button" variant="outline" class="danger-outline" :disabled="busy.racknerd"><Trash2 :size="15" />清除凭据</Button></AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader><AlertDialogTitle>清除 RackNerd 凭据？</AlertDialogTitle><AlertDialogDescription>清除后面板将停止拉取官方套餐流量；节点和代理服务不会受到影响。需要再次显示套餐流量时必须重新输入 Key 与 Hash。</AlertDialogDescription></AlertDialogHeader>
                      <AlertDialogFooter><AlertDialogCancel>取消</AlertDialogCancel><AlertDialogAction class="destructive-dialog-action" @click="emit('clear-racknerd')">确认清除</AlertDialogAction></AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </form>
              <p v-if="state.racknerd?.error" class="error-message" role="status">{{ state.racknerd.error }}</p>
            </div>
          </article>
        </section>
      </TabsContent>

      <TabsContent value="security" class="settings-panel">
        <section id="security" class="setting-section security-section" aria-labelledby="security-heading">
          <header class="section-head">
            <h2 id="security-heading">安全与外观</h2>
            <span>访问保护与本机偏好</span>
          </header>
          <article class="card">
            <div class="card-body">
              <div class="safety-layout">
                <section aria-label="访问安全">
                  <ul class="security-list">
                    <li><ShieldCheck :size="15" /><span>公网入口<strong>仅通过 HTTPS 访问</strong></span></li>
                    <li><ShieldCheck :size="15" /><span>登录防护<strong>按来源限制登录尝试速率</strong></span></li>
                    <li><ShieldCheck :size="15" /><span>安全会话<strong>HttpOnly · SameSite Strict</strong></span></li>
                    <li><Database :size="15" /><span>敏感配置<strong>仅 root / hy2panel 可读取</strong></span></li>
                  </ul>
                </section>
                <section aria-label="外观主题" class="theme-section">
                  <ThemeToggle label="界面主题" />
                  <p class="theme-note">跟随系统会根据设备偏好自动选择浅色或深色，不会同步到服务器。</p>
                </section>
              </div>
            </div>
          </article>
        </section>
      </TabsContent>
    </Tabs>
  </div>
</template>

<style scoped>
.settings-stage { display: flex; flex-direction: column; gap: 1.4rem; font-size: 0.875rem; }
.stage-head { display: flex; align-items: center; justify-content: space-between; gap: 1rem 2rem; padding-block: 0.25rem; }
.stage-head h1 { font-size: 1.5rem; font-weight: 650; letter-spacing: -0.025em; line-height: 1.35; }
.stage-note { margin: 0.4rem 0 0; color: var(--ink-soft); font-size: 0.8125rem; line-height: 1.7; }
.stage-facts { display: flex; flex-shrink: 0; gap: 1.5rem; margin: 0; }
.stage-facts dt { color: var(--ink-faint); font-size: 0.75rem; }
.stage-facts dd { margin: 0.35rem 0 0; color: var(--ink); font-size: 0.8125rem; }
.settings-shell { display: grid; gap: 1rem; min-width: 0; }
.settings-tabs { height: auto; max-width: 100%; gap: 4px; padding: 3px; border-color: var(--rule-soft); border-radius: 10px; background: var(--paper-sunk); }
.settings-tab { flex: 0 1 auto; height: auto; min-height: 36px; gap: 7px; padding: 7px 16px; border-radius: 7px; font-family: var(--font-pixel); font-size: 12px; font-weight: 400; font-synthesis: none; color: var(--ink-soft); transition: color 150ms ease, background-color 150ms ease; }
.settings-tab:hover, .settings-tab[data-state='active'] { background: var(--mark); color: var(--ink); }
.settings-tab[data-state='active'] { border-color: var(--panel-border); box-shadow: none; }
.settings-tab:focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; }
.settings-panel { min-width: 0; }
.settings-panel[hidden] { display: none; }
.settings-panel:focus-visible { outline: 2px solid var(--ring); outline-offset: 4px; border-radius: 16px; }
.setting-section { display: flex; flex-direction: column; min-width: 0; padding: 0.45rem; border: 1px solid var(--panel-border, var(--rule)); border-radius: 20px; background: var(--panel-bg, var(--paper-sunk)); box-shadow: var(--surface-shadow); }
.focused-section { max-width: 52rem; }
.section-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.5rem 1rem; min-height: 3.15rem; padding: 0.6rem 0.85rem 0.95rem; }
.section-head h2 { font-size: 0.875rem; font-weight: 600; letter-spacing: 0; }
.section-head > span { color: var(--ink-faint); font-size: 0.75rem; }
.version-grid { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 0.75rem; align-items: stretch; }
.card { min-width: 0; border: 1px solid var(--surface-border, var(--rule)); border-radius: 16px; background: var(--paper-raised); }
.setting-section > .card { flex: 1; }
.card-head { display: flex; align-items: flex-start; justify-content: space-between; flex-wrap: wrap; gap: 0.75rem; padding: 1.15rem 1.2rem 1rem; border-bottom: 1px solid var(--rule); }
.card-title { min-width: 0; }
.card-title h3 { font-size: 0.9375rem; font-weight: 600; letter-spacing: 0; }
.card-title small { display: block; max-width: 54ch; margin-top: 0.4rem; color: var(--ink-soft); font-size: 0.75rem; line-height: 1.65; }
.card-body { padding: 1.15rem 1.2rem; }
.core-body > * + *, .card-body.stack > * + * { margin-top: 1.05rem; }
.version-tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.85rem; padding-bottom: 1.15rem; border-bottom: 1px solid var(--rule); }
.tile span { display: block; color: var(--ink-soft); font-size: 0.75rem; }
.tile strong { display: block; margin-top: 0.4rem; font-size: 1.125rem; font-weight: 600; letter-spacing: -0.02em; }
.tile small { display: block; margin-top: 0.35rem; color: var(--ink-faint); font-size: 0.75rem; line-height: 1.6; }
.version-workbench { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.85rem; }
.version-field label { display: block; margin-bottom: 0.5rem; color: var(--ink); font-size: 0.8125rem; font-weight: 500; }
.version-select { width: 100%; min-height: 2.5rem; background: var(--control-bg, var(--paper-sunk)); }
.control-reason { margin: 0.5rem 0 0; }
.release-meta { padding: 0.65rem 0.8rem; border: 1px solid var(--surface-border, var(--rule)); border-radius: 10px; background: var(--control-bg, var(--paper-sunk)); font-size: 0.75rem; color: var(--ink-soft); }
.release-meta summary { width: fit-content; padding: 0.1rem 0; color: var(--ink-soft); cursor: pointer; }
.release-meta summary:hover { color: var(--ink); }
.release-meta > div { margin-top: 0.65rem; }
.release-meta > div span { display: block; color: var(--ink-faint); font-size: 0.75rem; }
.release-meta strong { display: block; margin-top: 0.25rem; color: var(--ink-soft); font-family: var(--font-mono); font-size: 0.75rem; font-weight: 400; line-height: 1.6; overflow-wrap: anywhere; }
.release-meta small { display: block; margin-top: 0.25rem; color: var(--ink-faint); font-size: 0.75rem; }
.release-meta a { display: inline-flex; align-items: center; gap: 0.3rem; min-height: 1.75rem; margin-top: 0.35rem; color: var(--primary); font-size: 0.75rem; text-decoration: underline; text-underline-offset: 3px; }
.action-row { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; }
.action-row :deep(button), .fit-action { min-height: 2.5rem; }
.control-reason, .disabled-reason, .field-help, .network-note, .theme-note, .maintenance-lock-note { color: var(--ink-faint); font-size: 0.75rem; line-height: 1.7; }
.disabled-reason { color: var(--amber-ink); }
.error-message, .operation-message { display: flex; align-items: flex-start; gap: 0.5rem; margin: 0; padding: 0.75rem 0.85rem; border: 1px solid var(--rule); border-radius: 8px; font-size: 0.75rem; line-height: 1.7; overflow-wrap: anywhere; }
.error-message, .operation-message[data-tone="danger"] { color: var(--stamp); background: var(--stamp-wash); }
.operation-message[data-tone="success"] { color: var(--seal); background: var(--seal-wash); }
.operation-message[data-tone="pending"] { color: var(--ink-soft); background: var(--control-bg, var(--paper-sunk)); }
.operation-message svg { flex-shrink: 0; margin-top: 0.2rem; }
.update-summary { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.25rem; }
.update-summary .operation-readout { grid-column: 1 / -1; padding-top: 1rem; border-top: 1px solid var(--rule); }
.readout-grid { display: flex; flex-wrap: wrap; gap: 1.5rem 3rem; }
.update-summary span, .readout-grid span { display: block; color: var(--ink-faint); font-size: 0.75rem; }
.update-summary strong, .readout-grid strong { display: block; margin-top: 0.4rem; color: var(--ink); font-size: 1.125rem; font-weight: 500; overflow-wrap: anywhere; }
.update-summary .operation-readout strong { font-size: 0.8125rem; }
.readout-grid strong { font-family: var(--font-mono); font-size: 1rem; }
.update-guidance { display: flex; align-items: flex-start; gap: 0.65rem; padding-top: 1.15rem; border-top: 1px solid var(--rule); }
.update-guidance > svg { flex-shrink: 0; margin-top: 0.15rem; color: var(--ink-soft); }
.update-guidance strong { font-size: 0.8125rem; font-weight: 500; }
.update-guidance p { max-width: 52ch; margin: 0.4rem 0 0; color: var(--ink-faint); font-size: 0.75rem; line-height: 1.8; }
.operation-timeline { padding-top: 1.15rem; border-top: 1px solid var(--rule); }
.timeline-header { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0.75rem; }
.timeline-state { display: flex; align-items: center; gap: 0.65rem; color: var(--ink-soft); }
.timeline-state span { color: var(--ink-faint); font-size: 0.75rem; }
.timeline-state strong { display: block; margin-top: 0.15rem; color: var(--ink); font-size: 0.875rem; font-weight: 600; }
.operation-timeline[data-tone="danger"] .timeline-state { color: var(--stamp); }
.operation-timeline[data-tone="success"] .timeline-state, .operation-timeline[data-tone="rollback"] .timeline-state { color: var(--seal); }
.timeline-track { margin-top: 0.9rem; }
.timeline-progress { height: 4px; border-radius: 4px; }
.timeline-track ol { display: flex; flex-wrap: wrap; gap: 0.65rem 1rem; margin: 0.8rem 0 0; padding: 0; list-style: none; }
.timeline-track li { display: inline-flex; align-items: center; gap: 0.35rem; color: var(--ink-faint); font-size: 0.75rem; }
.timeline-track li > span { display: inline-flex; }
.timeline-track li em { font-style: normal; }
.timeline-track li[data-state="active"] { color: var(--ink); font-weight: 600; }
.timeline-track li[data-state="done"], .timeline-track li[data-state="rollback-success"] { color: var(--seal); }
.timeline-track li[data-state="failed"] { color: var(--stamp); }
.timeline-message { display: flex; align-items: flex-start; gap: 0.5rem; margin-top: 0.9rem; color: var(--ink-soft); font-size: 0.75rem; line-height: 1.7; }
.timeline-message > svg { flex-shrink: 0; margin-top: 0.2rem; }
.timeline-message p { margin: 0; }
.operation-timeline[data-tone="danger"] .timeline-message, .operation-timeline[data-tone="danger"] .timeline-message p { color: var(--stamp); }
.core-empty { display: grid; gap: 0.5rem; padding-block: 0.5rem; color: var(--ink-soft); font-size: 0.8125rem; }
.core-empty strong { color: var(--ink); font-size: 0.875rem; font-weight: 500; }
.core-empty span { color: var(--ink-faint); }
.version-skeleton { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; margin-bottom: 0.75rem; }
.version-skeleton i { height: 3.5rem; border-radius: 8px; background: var(--control-bg, var(--paper-sunk)); }
.credential-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
.credential-fields > * { min-width: 0; }
.credential-form > * + * { margin-top: 1rem; }
.credential-form :deep(input) { min-height: 2.5rem; min-width: 0; background: var(--control-bg, var(--paper-sunk)); }
.danger-outline { color: var(--stamp); }
.network-note { display: flex; align-items: flex-start; gap: 0.55rem; margin: 0; }
.network-note svg { flex-shrink: 0; margin-top: 0.2rem; }
.safety-layout { display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(17rem, 1fr); gap: 1.75rem; }
.security-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.1rem 1rem; margin: 0; padding: 0; list-style: none; }
.security-list li { display: flex; align-items: flex-start; gap: 0.6rem; }
.security-list li > svg { flex-shrink: 0; margin-top: 0.2rem; color: var(--ink-soft); }
.security-list span { color: var(--ink-faint); font-size: 0.75rem; }
.security-list span strong { display: block; margin-top: 0.35rem; color: var(--ink); font-size: 0.8125rem; font-weight: 500; }
.theme-section { align-self: stretch; display: flex; flex-direction: column; justify-content: center; min-width: 0; padding-left: 1.75rem; border-left: 1px solid var(--rule); }
.theme-note { margin: 0.65rem 0 0; }
.maintenance-lock-note { margin: 0; padding: 1rem 1.25rem; border: 1px solid var(--rule); border-radius: 10px; color: var(--amber-ink); background: var(--amber-wash); }
.spin { animation: spin 900ms linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (max-width: 900px) {
  .version-grid { grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); }
  .credential-fields { grid-template-columns: minmax(0, 1fr); }
  .safety-layout { grid-template-columns: minmax(0, 1fr); gap: 1.25rem; }
  .theme-section { padding-top: 1.25rem; padding-left: 0; border-top: 1px solid var(--rule); border-left: 0; }
  .version-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 700px) {
  .version-grid { grid-template-columns: minmax(0, 1fr); }
  .version-grid { gap: 0.75rem; }
  .version-tiles { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}
@media (max-width: 560px) {
  .stage-head { align-items: flex-start; flex-direction: column; gap: 0.8rem; }
  .stage-facts { gap: 1.2rem; }
  .stage-facts > div { display: flex; align-items: baseline; gap: 0.5rem; }
  .stage-facts dd { margin: 0; }
  .settings-tabs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); width: 100%; }
  .settings-tab { min-height: 40px; padding-inline: 10px; }
  .section-head { padding-inline: 0.6rem; }
  .card-head, .card-body { padding: 1rem; }
  .version-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
  .tile strong { font-size: 1.0625rem; }
  .update-summary { gap: 1rem; }
  .security-list { grid-template-columns: minmax(0, 1fr); gap: 1.15rem; }
  .action-row { gap: 0.5rem; }
  .action-row :deep(button) { max-width: 100%; }
}
@media (prefers-reduced-motion: reduce) {
  .spin { animation: none; }
  .settings-tab { transition: none; }
}
</style>
