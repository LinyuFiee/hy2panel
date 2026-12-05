<script setup>
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { hysteriaToggleHistory, missingRate } from '@/composables/useNodeDraft'
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  Clipboard,
  Eye,
  EyeOff,
  Link2,
  QrCode,
  Save,
  ShieldAlert
} from '@lucide/vue'
import QRCodeGenerator from 'qrcode'
import TicketPrint from '@/components/TicketPrint.vue'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '@/components/ui/alert-dialog'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger
} from '@/components/ui/collapsible'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Spinner } from '@/components/ui/spinner'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'

const props = defineProps({
  protocol: { type: String, default: 'reality', validator: value => ['reality', 'hysteria2'].includes(value) },
  form: { type: Object, required: true },
  links: { type: Object, default: () => ({}) },
  meta: { type: Object, default: () => ({}) },
  saving: { type: Boolean, default: false },
  dirty: { type: Boolean, default: undefined },
  conflict: { type: Boolean, default: false },
  copied: { type: String, default: '' },
  embedded: { type: Boolean, default: false }
})

const emit = defineEmits(['save', 'copy', 'back', 'incomplete-hysteria'])

const realityAdvancedOpen = ref(false)
const hysteriaAdvancedOpen = ref(false)
const showRealityPrivateKey = ref(false)
const showHysteriaPassword = ref(false)
const showObfsPassword = ref(false)
const disableDialogOpen = ref(false)
const pendingDisable = ref('')
const credentialDialogOpen = ref(false)
const credentialProtocol = ref('')
const qrDataUrl = ref('')
const qrLoading = ref(false)
const qrError = ref('')
const receiptPrinted = ref(false)
const incompleteOtherDraft = ref(false)
const formElement = ref(null)
let focusFrame = null
let qrRevision = 0

const realityName = computed(() => props.meta?.reality_name || 'VLESS Reality')
const hysteria2Name = computed(() => props.meta?.hysteria2_name || 'Hysteria2')
const dirtyKnown = computed(() => typeof props.dirty === 'boolean')
const history = computed(() => hysteriaToggleHistory(props.form))
const conflict = computed(() => props.conflict || history.value.conflict.value)
const saveDisabled = computed(() => props.saving || conflict.value || props.dirty === false)
const credentialLink = computed(() => credentialProtocol.value ? (props.links?.[credentialProtocol.value] || '') : '')
const credentialName = computed(() => credentialProtocol.value === 'reality' ? realityName.value : hysteria2Name.value)
const credentialEndpoint = computed(() => {
  try {
    return new URL(credentialLink.value).host || '—'
  } catch {
    return '—'
  }
})
const pendingDisableName = computed(() => pendingDisable.value === 'reality' ? 'Reality' : 'Hysteria2')

const saveState = computed(() => {
  if (conflict.value) return { tone: 'danger', title: '检测到配置冲突', detail: '远端配置已更新，当前草稿不会覆盖新配置。' }
  if (props.saving) return { tone: 'progress', title: '正在校验并应用', detail: '启动失败时服务端会自动恢复上一版配置。' }
  if (dirtyKnown.value && !props.dirty) return { tone: 'clean', title: '配置已同步', detail: '修改后即可保存并应用。' }
  if (props.dirty) return { tone: 'dirty', title: '有未保存的修改', detail: '保存后会校验配置并重启节点服务。' }
  return { tone: 'neutral', title: '保存当前配置', detail: '应用前由服务端校验。' }
})

function trimField(target, key) {
  if (typeof target?.[key] === 'string') target[key] = target[key].trim()
}

function updateNumber(target, key, value) {
  const text = String(value ?? '').trim()
  target[key] = text === '' ? '' : Number(text)
}

const rateFields = [
  { key: 'up_mbps', id: 'hysteria-up', label: '服务器上传 Mbps', hint: '0 表示不限速。' },
  { key: 'down_mbps', id: 'hysteria-down', label: '服务器下载 Mbps', hint: '填略高于实测链路的值，过大会加剧拥塞。' }
]
const unlimitedBandwidth = computed(() => props.form.hysteria2.up_mbps === 0 && props.form.hysteria2.down_mbps === 0)

function setUnlimitedBandwidth(unlimited) {
  const hysteria = props.form.hysteria2
  if (unlimited) {
    history.value.limitedRates = { up_mbps: hysteria.up_mbps, down_mbps: hysteria.down_mbps }
    hysteria.up_mbps = 0
    hysteria.down_mbps = 0
  } else {
    Object.assign(hysteria, history.value.limitedRates ?? { up_mbps: 100, down_mbps: 100 })
    history.value.limitedRates = null
  }
}

function randomObfsPassword() {
  const bytes = new Uint8Array(18)
  crypto.getRandomValues(bytes)
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
}

function setObfsType(value) {
  const hysteria = props.form.hysteria2
  const passwords = history.value.passwords
  const previous = hysteria.obfs_type
  if (previous) passwords.set(previous, hysteria.obfs_password)
  const password = passwords.get(value) || (previous && hysteria.obfs_password)
  hysteria.obfs_type = value
  hysteria.obfs_password = value ? password || randomObfsPassword() : ''
  showObfsPassword.value = false
}

function requestProtocolToggle(protocol, nextValue) {
  const enabled = nextValue === true
  if (!enabled && props.form?.[protocol]?.enabled) {
    pendingDisable.value = protocol
    disableDialogOpen.value = true
    return
  }
  props.form[protocol].enabled = enabled
}

function confirmDisable() {
  if (pendingDisable.value && props.form?.[pendingDisable.value]) {
    props.form[pendingDisable.value].enabled = false
  }
  disableDialogOpen.value = false
}

function invalidateQr() {
  qrRevision += 1
  qrLoading.value = false
  qrDataUrl.value = ''
  qrError.value = ''
}

async function generateQr() {
  const protocol = credentialProtocol.value
  const link = props.links?.[protocol] || ''
  const revision = ++qrRevision
  qrLoading.value = true
  qrDataUrl.value = ''
  qrError.value = ''

  if (!link) {
    qrLoading.value = false
    return
  }

  try {
    const dataUrl = await QRCodeGenerator.toDataURL(link, {
      width: 320,
      margin: 4,
      errorCorrectionLevel: 'M',
      color: { dark: '#1d1d1f', light: '#ffffff' }
    })
    if (
      revision !== qrRevision ||
      !credentialDialogOpen.value ||
      credentialProtocol.value !== protocol ||
      props.links?.[protocol] !== link
    ) return
    qrDataUrl.value = dataUrl
  } catch {
    if (revision !== qrRevision || !credentialDialogOpen.value) return
    qrError.value = '二维码生成失败，请改用复制链接导入。'
  } finally {
    if (revision === qrRevision) qrLoading.value = false
  }
}

function openCredentials(protocol) {
  if (!props.links?.[protocol]) return
  if (credentialDialogOpen.value && credentialProtocol.value === protocol) return
  invalidateQr()
  receiptPrinted.value = false
  credentialProtocol.value = protocol
  credentialDialogOpen.value = true
}

function handleCredentialDialog(open) {
  if (credentialDialogOpen.value === open) return
  credentialDialogOpen.value = open
  if (open) return
  invalidateQr()
  credentialProtocol.value = ''
  receiptPrinted.value = false
}

function focusCredentialTitle(event) {
  event.preventDefault()
  document.querySelector('.credential-title')?.focus({ preventScroll: true })
}

async function focusMissingRate() {
  const missing = rateFields.find(field => missingRate(props.form.hysteria2, field.key))
  if (!missing) return
  hysteriaAdvancedOpen.value = true
  await nextTick()
  // Reka makes the collapsible fields focusable on its next layout frame.
  if (focusFrame !== null) cancelAnimationFrame(focusFrame)
  focusFrame = requestAnimationFrame(() => {
    focusFrame = null
    formElement.value?.elements.namedItem(missing.id)?.focus()
  })
}

defineExpose({ focusMissingRate })

function handleSubmit() {
  if (saveDisabled.value) return
  const missing = rateFields.find(field => missingRate(props.form.hysteria2, field.key))
  if (missing) {
    if (props.protocol === 'hysteria2') void focusMissingRate()
    else incompleteOtherDraft.value = true
    return
  }
  showRealityPrivateKey.value = false
  showHysteriaPassword.value = false
  showObfsPassword.value = false
  emit('save')
}

watch([credentialDialogOpen, credentialLink], ([open, link]) => {
  if (!open) return
  if (!link) {
    handleCredentialDialog(false)
    return
  }
  void generateQr()
})

watch(realityAdvancedOpen, open => {
  if (!open) showRealityPrivateKey.value = false
})

watch(hysteriaAdvancedOpen, open => {
  if (!open) {
    showHysteriaPassword.value = false
    showObfsPassword.value = false
  }
})

watch(() => props.saving, saving => {
  if (!saving) return
  showRealityPrivateKey.value = false
  showHysteriaPassword.value = false
  showObfsPassword.value = false
  if (credentialDialogOpen.value) handleCredentialDialog(false)
})

onBeforeUnmount(() => {
  invalidateQr()
  if (focusFrame !== null) cancelAnimationFrame(focusFrame)
})
</script>

<template>
  <form ref="formElement" class="nodes" @submit.prevent="handleSubmit">
    <div class="node-fields">
    <header v-if="!embedded" class="page-head">
      <button type="button" class="back-link" @click="emit('back')">← 返回设备接入</button>
      <h1>线路设置</h1>
      <p class="page-note">修改当前线路的接入参数。</p>
    </header>

    <Alert v-if="conflict" variant="destructive" class="nodes-alert">
      <AlertTriangle />
      <AlertTitle>节点配置已在其他会话中更新</AlertTitle>
      <AlertDescription>请刷新页面确认最新设置后再修改，当前草稿不会覆盖远端配置。</AlertDescription>
    </Alert>

      <section v-if="protocol === 'reality'" class="protocol-settings" aria-labelledby="edit-reality-heading">
          <header class="proto-head">
            <div class="proto-title">
              <h3 id="edit-reality-heading" tabindex="-1">{{ realityName }}</h3>
              <small class="tnum">TCP · 端口 {{ form.reality.port || '—' }}</small>
            </div>
            <div class="proto-state">
              <Badge :variant="form.reality.enabled ? 'success' : 'secondary'">
                {{ form.reality.enabled ? '已启用' : '已停用' }}
              </Badge>
              <Switch
                id="reality-enabled"
                :model-value="form.reality.enabled"
                :disabled="saving"
                aria-label="启用 Reality"
                @update:model-value="requestProtocolToggle('reality', $event)"
              />
            </div>
          </header>

          <div class="proto-body">
            <Field class="field">
              <FieldLabel for="node-public-host">节点公网地址</FieldLabel>
              <Input
                id="node-public-host"
                v-model="form.public_host"
                autocomplete="off"
                spellcheck="false"
                placeholder="203.0.113.10 或 node.example.com"
                aria-label="节点公网地址"
                :disabled="saving"
                required
                @blur="trimField(form, 'public_host')"
              />
              <FieldDescription>Reality 客户端连接此地址。只填主机名或 IP，不带协议和端口。</FieldDescription>
            </Field>
            <Field class="field">
              <FieldLabel for="reality-port">TCP 端口</FieldLabel>
              <Input id="reality-port" :model-value="form.reality.port" type="number" min="1" max="65535" inputmode="numeric" aria-label="TCP 端口" :disabled="saving" :required="form.reality.enabled" @update:model-value="updateNumber(form.reality, 'port', $event)" />
              <FieldDescription>1–65535，不能与面板端口冲突。</FieldDescription>
            </Field>
            <Field class="field">
              <FieldLabel for="reality-sni">伪装 SNI</FieldLabel>
              <Input id="reality-sni" v-model="form.reality.server_name" autocomplete="off" spellcheck="false" aria-label="伪装 SNI" :disabled="saving" :required="form.reality.enabled" @blur="trimField(form.reality, 'server_name')" />
              <FieldDescription>Reality 握手使用的有效域名。</FieldDescription>
            </Field>

            <Collapsible v-model:open="realityAdvancedOpen" class="advanced">
              <CollapsibleTrigger as-child>
                <Button type="button" variant="ghost" class="advanced-trigger">
                  <span class="advanced-copy"><strong>高级密钥与身份</strong><small>UUID、Reality 密钥与 Short ID</small></span>
                  <ChevronDown class="advanced-chevron" :class="{ open: realityAdvancedOpen }" />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div class="advanced-content">
                  <Field class="field">
                    <FieldLabel for="reality-uuid">UUID</FieldLabel>
                    <Input id="reality-uuid" v-model="form.reality.uuid" class="mono" autocomplete="off" spellcheck="false" aria-label="UUID" :disabled="saving" :required="form.reality.enabled" @blur="trimField(form.reality, 'uuid')" />
                  </Field>
                  <Field class="field">
                    <FieldLabel for="reality-private-key">Reality 私钥</FieldLabel>
                    <div class="secret-wrap">
                      <Input id="reality-private-key" v-model="form.reality.private_key" class="mono" :type="showRealityPrivateKey ? 'text' : 'password'" autocomplete="off" spellcheck="false" aria-label="Reality 私钥" :disabled="saving" :required="form.reality.enabled" @blur="trimField(form.reality, 'private_key')" />
                      <Button type="button" variant="ghost" size="sm" class="secret-toggle" :aria-label="showRealityPrivateKey ? '隐藏 Reality 私钥' : '显示 Reality 私钥'" :aria-pressed="showRealityPrivateKey" :disabled="saving" @click="showRealityPrivateKey = !showRealityPrivateKey">
                        <EyeOff v-if="showRealityPrivateKey" /><Eye v-else />{{ showRealityPrivateKey ? '隐藏' : '显示' }}
                      </Button>
                    </div>
                    <FieldDescription class="danger-help">私钥只保存在此节点，不要复制给客户端。</FieldDescription>
                  </Field>
                  <Field class="field">
                    <FieldLabel for="reality-public-key">Reality 公钥</FieldLabel>
                    <Input id="reality-public-key" v-model="form.reality.public_key" class="mono" aria-label="Reality 公钥" readonly :required="form.reality.enabled" />
                    <FieldDescription>由私钥派生，客户端链接使用此公钥。</FieldDescription>
                  </Field>
                  <Field class="field">
                    <FieldLabel for="reality-short-id">Short ID</FieldLabel>
                    <Input id="reality-short-id" v-model="form.reality.short_id" class="mono" autocomplete="off" spellcheck="false" aria-label="Short ID" :disabled="saving" :required="form.reality.enabled" @blur="trimField(form.reality, 'short_id')" />
                    <FieldDescription>1–16 字节十六进制字符串。</FieldDescription>
                  </Field>
                </div>
              </CollapsibleContent>
            </Collapsible>
          </div>

          <footer class="proto-foot">
            <span class="foot-copy">
              <strong>客户端凭据</strong>
              <small>{{ links?.reality ? '按需显示，不在页面常驻' : '保存并启用协议后生成' }}</small>
            </span>
            <Button type="button" variant="outline" size="sm" :disabled="saving || !links?.reality" :aria-label="`打开 ${realityName} 客户端凭据`" @click="openCredentials('reality')">
              <QrCode />{{ links?.reality ? '打开凭据' : '暂无凭据' }}
            </Button>
          </footer>
      </section>

      <section v-else class="protocol-settings" aria-labelledby="edit-hysteria2-heading">
          <header class="proto-head">
            <div class="proto-title">
              <h3 id="edit-hysteria2-heading" tabindex="-1">{{ hysteria2Name }}</h3>
              <small class="tnum">UDP · 端口 {{ form.hysteria2.port || '—' }}</small>
            </div>
            <div class="proto-state">
              <Badge :variant="form.hysteria2.enabled ? 'success' : 'secondary'">
                {{ form.hysteria2.enabled ? '已启用' : '已停用' }}
              </Badge>
              <Switch
                id="hysteria2-enabled"
                :model-value="form.hysteria2.enabled"
                :disabled="saving"
                aria-label="启用 Hysteria2"
                @update:model-value="requestProtocolToggle('hysteria2', $event)"
              />
            </div>
          </header>

          <div class="proto-body">
            <Field class="field">
              <FieldLabel for="hysteria-port">UDP 端口</FieldLabel>
              <Input id="hysteria-port" :model-value="form.hysteria2.port" type="number" min="1" max="65535" inputmode="numeric" aria-label="UDP 端口" :disabled="saving" :required="form.hysteria2.enabled" @update:model-value="updateNumber(form.hysteria2, 'port', $event)" />
              <FieldDescription>1–65535，可与 TCP 端口使用相同数字。</FieldDescription>
            </Field>
            <Field class="field">
              <FieldLabel for="hysteria-domain">证书域名</FieldLabel>
              <Input id="hysteria-domain" v-model="form.hysteria2.domain" aria-label="证书域名" readonly />
              <FieldDescription>由安装时签发的 TLS 证书决定。</FieldDescription>
            </Field>

            <Collapsible v-model:open="hysteriaAdvancedOpen" class="advanced">
              <CollapsibleTrigger as-child>
                <Button type="button" variant="ghost" class="advanced-trigger">
                  <span class="advanced-copy"><strong>高级认证与带宽</strong><small>连接密码与服务端带宽</small></span>
                  <ChevronDown class="advanced-chevron" :class="{ open: hysteriaAdvancedOpen }" />
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <div class="advanced-content">
                  <Field class="field">
                    <FieldLabel for="hysteria-password">连接密码</FieldLabel>
                    <div class="secret-wrap">
                      <Input id="hysteria-password" v-model="form.hysteria2.password" class="mono" :type="showHysteriaPassword ? 'text' : 'password'" autocomplete="off" spellcheck="false" aria-label="连接密码" :disabled="saving" :required="form.hysteria2.enabled" @blur="trimField(form.hysteria2, 'password')" />
                      <Button type="button" variant="ghost" size="sm" class="secret-toggle" :aria-label="showHysteriaPassword ? '隐藏 Hysteria2 连接密码' : '显示 Hysteria2 连接密码'" :aria-pressed="showHysteriaPassword" :disabled="saving" @click="showHysteriaPassword = !showHysteriaPassword">
                        <EyeOff v-if="showHysteriaPassword" /><Eye v-else />{{ showHysteriaPassword ? '隐藏' : '显示' }}
                      </Button>
                    </div>
                    <FieldDescription class="danger-help">密码会进入客户端链接，只分享给受信任设备。</FieldDescription>
                  </Field>
                  <Field class="field">
                    <FieldLabel for="hysteria-unlimited">不限速</FieldLabel>
                    <Switch id="hysteria-unlimited" :model-value="unlimitedBandwidth" :disabled="saving || conflict || !form.hysteria2.enabled" aria-label="Hysteria2 不限速" @update:model-value="setUnlimitedBandwidth" />
                    <FieldDescription>开启后不声明带宽，由客户端拥塞控制自行探测；关闭时按填写的 Mbps 作为上限提示。</FieldDescription>
                  </Field>
                  <Field v-for="field in rateFields" :key="field.key" class="field">
                    <FieldLabel :for="field.id">{{ field.label }}</FieldLabel>
                    <Input
                      :id="field.id" :model-value="form.hysteria2[field.key]" type="number" min="0" max="10000" inputmode="numeric"
                      :disabled="saving || unlimitedBandwidth" :required="hysteriaAdvancedOpen && form.hysteria2.enabled && !unlimitedBandwidth"
                      :aria-invalid="missingRate(form.hysteria2, field.key) || undefined" :aria-describedby="`${field.id}-help`"
                      @update:model-value="updateNumber(form.hysteria2, field.key, $event)"
                    />
                    <FieldError v-if="missingRate(form.hysteria2, field.key)" :id="`${field.id}-help`">请填写带宽；不限速请填 0。</FieldError>
                    <FieldDescription v-else :id="`${field.id}-help`">{{ field.hint }}</FieldDescription>
                  </Field>
                  <Field class="field">
                    <FieldLabel for="hysteria-bbr">BBR 拥塞档位</FieldLabel>
                    <NativeSelect id="hysteria-bbr" :model-value="form.hysteria2.bbr_profile" :disabled="saving" aria-label="Hysteria2 BBR 拥塞档位" @update:model-value="form.hysteria2.bbr_profile = $event">
                      <NativeSelectOption value="conservative">conservative（保守）</NativeSelectOption>
                      <NativeSelectOption value="standard">standard（默认）</NativeSelectOption>
                      <NativeSelectOption value="aggressive">aggressive（激进）</NativeSelectOption>
                    </NativeSelect>
                    <FieldDescription>高丢包链路可试 aggressive，代价是更容易加剧拥塞。</FieldDescription>
                  </Field>
                  <Field class="field">
                    <FieldLabel for="hysteria-obfs">QUIC 混淆</FieldLabel>
                    <NativeSelect id="hysteria-obfs" :model-value="form.hysteria2.obfs_type" :disabled="saving || conflict" aria-label="Hysteria2 QUIC 混淆" @update:model-value="setObfsType">
                      <NativeSelectOption value="">关闭</NativeSelectOption>
                      <NativeSelectOption value="salamander">salamander</NativeSelectOption>
                      <NativeSelectOption value="gecko">gecko</NativeSelectOption>
                    </NativeSelect>
                    <FieldDescription>把 QUIC 伪装成随机 UDP，可缓解运营商对 UDP 的限速；客户端必须填同样的混淆密码。</FieldDescription>
                  </Field>
                  <Field v-if="form.hysteria2.obfs_type" class="field">
                    <FieldLabel for="hysteria-obfs-password">混淆密码</FieldLabel>
                    <div class="secret-wrap">
                      <Input id="hysteria-obfs-password" v-model="form.hysteria2.obfs_password" class="mono" :type="showObfsPassword ? 'text' : 'password'" autocomplete="off" spellcheck="false" aria-label="混淆密码" :disabled="saving" :required="form.hysteria2.enabled" @blur="trimField(form.hysteria2, 'obfs_password')" />
                      <Button type="button" variant="ghost" size="sm" class="secret-toggle" :aria-label="showObfsPassword ? '隐藏混淆密码' : '显示混淆密码'" :aria-pressed="showObfsPassword" :disabled="saving" @click="showObfsPassword = !showObfsPassword">
                        <EyeOff v-if="showObfsPassword" /><Eye v-else />{{ showObfsPassword ? '隐藏' : '显示' }}
                      </Button>
                    </div>
                    <FieldDescription class="danger-help">开启后旧客户端立即断连，需重新导入链接；密码会进入客户端链接。</FieldDescription>
                  </Field>
                </div>
              </CollapsibleContent>
            </Collapsible>
          </div>

          <footer class="proto-foot">
            <span class="foot-copy">
              <strong>客户端凭据</strong>
              <small>{{ links?.hysteria2 ? '按需显示，不在页面常驻' : '保存并启用协议后生成' }}</small>
            </span>
            <Button type="button" variant="outline" size="sm" :disabled="saving || !links?.hysteria2" :aria-label="`打开 ${hysteria2Name} 客户端凭据`" @click="openCredentials('hysteria2')">
              <QrCode />{{ links?.hysteria2 ? '打开凭据' : '暂无凭据' }}
            </Button>
          </footer>
      </section>

    <Alert v-if="incompleteOtherDraft" variant="warning" class="nodes-alert">
      <AlertTriangle />
      <AlertTitle>Hysteria2 草稿有未填写的带宽</AlertTitle>
      <AlertDescription>
        两条线路的修改都会保留，补全带宽后再保存。
        <Button type="button" variant="link" class="draft-repair" @click="emit('incomplete-hysteria')">补全 Hysteria2 草稿</Button>
      </AlertDescription>
    </Alert>
    </div>

    <div class="save-bar" :data-tone="saveState.tone" role="region" aria-label="保存节点配置">
      <span class="save-icon" aria-hidden="true"><Spinner v-if="saving" label="正在保存节点配置" /><AlertTriangle v-else-if="conflict" /><CheckCircle2 v-else-if="dirtyKnown && !dirty" /><Save v-else /></span>
      <span class="save-copy" aria-live="polite"><strong>{{ saveState.title }}</strong><small>{{ saveState.detail }}</small></span>
      <Button type="submit" class="save-button" :disabled="saveDisabled"><Spinner v-if="saving" label="正在保存并应用" /><Save v-else />{{ saving ? '正在应用…' : conflict ? '存在冲突' : '保存并应用' }}</Button>
    </div>
  </form>

  <AlertDialog :open="disableDialogOpen" @update:open="disableDialogOpen = $event">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>停用 {{ pendingDisableName }}？</AlertDialogTitle>
        <AlertDialogDescription>保存后会停止该协议监听，现有连接中断、客户端链接失效。可在保存前重新启用。</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>保持启用</AlertDialogCancel>
        <AlertDialogAction class="bg-destructive text-destructive-foreground hover:bg-destructive/90" @click="confirmDisable">确认停用</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>

  <Dialog :open="credentialDialogOpen" @update:open="handleCredentialDialog">
    <DialogContent v-if="credentialDialogOpen && credentialProtocol" class="credential-dialog" @open-auto-focus="focusCredentialTitle">
      <DialogHeader>
        <DialogTitle class="credential-title" tabindex="-1">{{ credentialName }} 客户端凭据</DialogTitle>
        <DialogDescription class="credential-description">在受信任的客户端中扫码，或复制链接导入。</DialogDescription>
      </DialogHeader>
      <div class="credential-grid">
        <section class="credential-paper">
          <div v-if="qrLoading" class="qr-state" role="status"><Spinner label="正在生成客户端二维码" /><span>正在本地生成…</span></div>
          <div v-else-if="qrError" class="qr-state qr-error" role="status"><QrCode /><span>{{ qrError }}</span></div>
          <TicketPrint
            v-else-if="qrDataUrl"
            :src="qrDataUrl"
            :name="credentialName"
            :protocol="credentialProtocol === 'reality' ? 'VLESS Reality' : 'Hysteria2'"
            :endpoint="credentialEndpoint"
            :animate="!receiptPrinted"
            @ready="receiptPrinted = true"
          />
          <div v-else class="qr-state" role="status"><QrCode /><span>暂无二维码</span></div>
        </section>
        <section class="link-panel">
          <div class="link-heading"><Link2 aria-hidden="true" /><strong>导入链接</strong></div>
          <Textarea :model-value="credentialLink" readonly rows="3" class="credential-link" :aria-label="`${credentialName} 客户端链接`" @focus="$event.target.select()" />
          <Button type="button" class="copy-button" @click="emit('copy', credentialProtocol)"><Check v-if="copied === credentialProtocol" /><Clipboard v-else />{{ copied === credentialProtocol ? '已复制' : '复制链接' }}</Button>
        </section>
      </div>
      <Alert variant="warning" class="credential-warning"><ShieldAlert /><AlertTitle>链接视同密码</AlertTitle><AlertDescription>请勿截图或公开分享；用完即关。</AlertDescription></Alert>
      <DialogFooter><DialogClose as-child><Button type="button" variant="outline">关闭</Button></DialogClose></DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<style scoped>
.nodes {
  display: grid;
  min-width: 0;
  min-height: 0;
  height: 100%;
  grid-template-rows: minmax(0, 1fr) auto;
  font-size: 14px;
}

.node-fields {
  display: grid;
  align-content: start;
  min-height: 0;
  gap: 18px;
  overflow-y: auto;
  padding: 24px;
  scroll-padding-block: 24px;
}

.nodes-alert {
  margin: 0;
}

.protocol-settings {
  min-width: 0;
}

.field {
  min-width: 0;
  gap: 0.38rem;
}

.field :deep([data-slot='field-label']),
.field > [data-slot='field-label'] {
  color: var(--foreground);
  font-size: 0.75rem;
  font-weight: 600;
}

.field :deep([data-slot='field-description']),
.field > [data-slot='field-description'] {
  margin: 0;
  color: var(--muted-foreground);
  font-size: 0.75rem;
  line-height: 1.45;
}

.field :deep(input) {
  min-height: 2.35rem;
  border-radius: 0.5rem;
  font-size: 0.8rem;
}

.field :deep(input[readonly]) {
  color: var(--muted-foreground);
  background: var(--control-bg, var(--paper-sunk));
}

.field .mono :deep(input),
.field :deep(input.mono) {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 0.75rem;
}

.danger-help {
  color: color-mix(in srgb, var(--destructive) 70%, var(--muted-foreground));
}

.proto-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.8rem;
  min-width: 0;
  padding: 0.8rem 1rem;
  border-bottom: 1px solid var(--border);
}

.proto-title {
  min-width: 0;
}

.proto-title h3 {
  margin: 0;
  font-size: 0.92rem;
  font-weight: 650;
  letter-spacing: -0.015em;
  overflow-wrap: anywhere;
}

.proto-title small {
  display: block;
  margin-top: 0.15rem;
  color: var(--muted-foreground);
  font-size: 0.75rem;
}

.proto-state {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 0.5rem;
}

.proto-body {
  display: grid;
  gap: 0.8rem;
  padding: 0.85rem 1rem 0.9rem;
}

.advanced {
  min-width: 0;
  margin-top: 0.05rem;
  overflow: hidden;
  border: 1px solid var(--border);
  border-radius: 0.6rem;
  background: var(--control-bg, var(--paper-sunk));
}

.advanced-trigger {
  width: 100%;
  height: auto;
  min-height: 2.85rem;
  justify-content: space-between;
  padding: 0.55rem 0.7rem;
  border-radius: 0;
  font-weight: 600;
  white-space: normal;
}

.advanced-copy {
  display: grid;
  min-width: 0;
  flex: 1;
  justify-items: start;
  gap: 0.08rem;
  text-align: left;
}

.advanced-copy strong {
  color: var(--foreground);
  font-size: 0.76rem;
}

.advanced-copy small {
  color: var(--muted-foreground);
  font-size: 0.75rem;
  font-weight: 400;
}

.advanced-chevron {
  width: 0.95rem;
  height: 0.95rem;
  flex: 0 0 auto;
  color: var(--muted-foreground);
  transition: transform 0.18s ease;
}

.advanced-chevron.open {
  transform: rotate(180deg);
}

.advanced-content {
  display: grid;
  gap: 0.85rem;
  padding: 0.8rem 0.7rem;
  border-top: 1px solid var(--border);
  background: var(--card);
}

.advanced-content[hidden] {
  display: none;
}

.secret-wrap {
  position: relative;
  min-width: 0;
}

.secret-wrap :deep(input) {
  padding-right: 5.2rem;
}

.secret-toggle {
  position: absolute;
  top: 50%;
  right: 0.25rem;
  height: 1.85rem;
  padding-inline: 0.5rem;
  color: var(--muted-foreground);
  font-size: 0.75rem;
  transform: translateY(-50%);
}

.proto-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.7rem;
  min-width: 0;
  padding: 20px 0;
  border-top: 1px solid var(--border);
}

.foot-copy {
  display: grid;
  gap: 0.1rem;
  min-width: 0;
}

.foot-copy strong {
  color: var(--foreground);
  font-size: 0.75rem;
  font-weight: 600;
}

.foot-copy small {
  color: var(--muted-foreground);
  font-size: 0.75rem;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.save-bar {
  position: relative;
  z-index: 20;
  display: flex;
  align-items: center;
  gap: 0.65rem;
  min-width: 0;
  padding: 0.55rem 0.65rem;
  border: 1px solid var(--border);
  border-radius: 0.75rem;
  background: var(--overlay-bg, var(--paper-raised));
  box-shadow: 0 8px 24px color-mix(in srgb, var(--foreground) 10%, transparent);
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}

.save-icon {
  width: 2rem;
  height: 2rem;
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  border-radius: 0.5rem;
  color: var(--primary);
  background: color-mix(in srgb, var(--primary) 9%, transparent);
}

.save-icon svg {
  width: 0.95rem;
  height: 0.95rem;
}

.save-bar[data-tone='danger'] .save-icon {
  color: var(--destructive);
  background: color-mix(in srgb, var(--destructive) 9%, transparent);
}

.save-copy {
  display: grid;
  min-width: 0;
  flex: 1;
  gap: 0.05rem;
}

.save-copy strong {
  color: var(--foreground);
  font-size: 0.75rem;
}

.save-copy small {
  color: var(--muted-foreground);
  font-size: 0.75rem;
  line-height: 1.35;
  overflow-wrap: anywhere;
}

.save-button {
  min-width: 8.5rem;
}

:global(.credential-dialog) {
  width: calc(100% - 1.5rem);
  max-width: 35rem;
  max-height: calc(100dvh - 1.5rem);
  overflow-y: auto;
  border: 1px solid var(--surface-border, var(--rule));
  border-radius: 20px;
  background: var(--overlay-bg, var(--paper-raised));
  animation: none !important;
}

:global(.credential-title) {
  padding-right: 24px;
}

:global(.credential-title:focus) {
  outline: none;
}

:global(.credential-description) {
  margin: 0;
  font-size: 12px;
  line-height: 1.7;
}

.credential-warning :deep(h5) {
  margin: 0;
}

.credential-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.25rem;
}

.link-panel {
  min-width: 0;
  border: 1px solid var(--border);
  border-radius: 0.65rem;
  background: var(--control-bg, var(--paper-sunk));
}

.credential-paper {
  display: grid;
  min-width: 0;
  place-items: center;
}

.qr-state {
  display: grid;
  justify-items: center;
  align-content: center;
  min-height: 25rem;
  gap: 0.5rem;
  color: var(--muted-foreground);
  font-size: 0.75rem;
  text-align: center;
}

.qr-state svg {
  width: 1.25rem;
  height: 1.25rem;
  color: var(--primary);
}

.qr-error {
  color: var(--destructive);
}

.link-panel {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  padding: 0.8rem;
}

.link-heading {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  color: var(--foreground);
  font-size: 0.75rem;
  font-weight: 600;
}

.link-heading svg {
  color: var(--primary);
}

.credential-link {
  min-height: 5.75rem;
  resize: none;
  overflow-wrap: anywhere;
  word-break: break-all;
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 0.75rem;
  line-height: 1.5;
  color: var(--ink);
  background: var(--control-bg, var(--paper-sunk));
}

.copy-button {
  width: 100%;
  margin-top: auto;
}

@media (max-width: 580px) {
  .credential-grid {
    grid-template-columns: 1fr;
  }

  .save-bar {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
  }

  .save-button {
    grid-column: 1 / -1;
    width: 100%;
    min-width: 0;
  }
}

@media (max-width: 380px) {
  :global(.credential-dialog) {
    width: calc(100% - 1rem);
    padding: 16px;
  }
}

@media (max-width: 390px) {
  .proto-head {
    align-items: flex-start;
  }

  .proto-state {
    flex-direction: column-reverse;
    align-items: flex-end;
  }

  .proto-foot {
    align-items: stretch;
    flex-direction: column;
  }

  .proto-foot :deep(button) {
    width: 100%;
  }

  .advanced-copy small {
    display: none;
  }

  .secret-wrap :deep(input) {
    padding-right: 2.65rem;
  }

}

@media (prefers-reduced-motion: reduce) {
  .advanced-chevron {
    transition: none;
  }
}

/* The editor shares the same compact form vocabulary as the workspaces. */
.page-head { display: grid; gap: 8px; padding-bottom: 20px; border-bottom: 1px solid var(--rule); }
.page-head h1 { font-size: 24px; }
.page-note { margin: 0; max-width: 65ch; font-size: 13px; color: var(--ink-soft); }
.back-link { justify-self: start; margin-bottom: 6px; color: var(--primary); font-size: 13px; text-underline-offset: 4px; }
.back-link:hover { text-decoration: underline; }
.proto-head { padding: 0 0 20px; border-bottom-color: var(--surface-border, var(--rule)); }
.proto-title h3 { scroll-margin-top: 20px; }
.proto-title h3 { font-size: 16px; }
.proto-title small { font-size: 12px; }
.proto-body { gap: 20px; padding: 24px 0; }
.field :deep([data-slot='field-label']) { font-size: 13px; }
.field :deep([data-slot='field-description']) { font-size: 12px; line-height: 1.6; }
.field :deep(input), .field :deep(select) { min-height: 39px; font-size: 13px; color: var(--ink); border-color: var(--input); background: var(--control-bg, var(--paper-sunk)); }
.advanced { border: 0; border-top: 1px solid var(--rule); border-radius: 0; background: transparent; }
.advanced-content { border: 0; padding: 16px 0 0; background: transparent; }
.advanced-trigger { padding-inline: 0; }
.advanced-copy strong { font-size: 13px; }
.advanced-copy small, .foot-copy small, .save-copy small, .secret-toggle, .qr-state, .credential-link { font-size: 12px; }
.save-bar { margin: 0 24px 24px; border: 1px solid var(--surface-border, var(--rule-strong)); border-radius: 12px; background: var(--overlay-bg, var(--paper-raised)); box-shadow: var(--surface-shadow); backdrop-filter: none; -webkit-backdrop-filter: none; padding: 14px; }
.save-copy strong { font-size: 13px; }
.save-bar[data-tone='danger'] { border-color: var(--stamp); }
.draft-repair { display: block; height: auto; padding: 8px 0 0; }
@media (max-width: 420px) {
  .node-fields { padding: 20px 16px; scroll-padding-block: 20px; }
  .save-bar { margin: 0 16px calc(20px + env(safe-area-inset-bottom)); }
}
@media (max-width: 390px) {
  .secret-toggle { width: 1.9rem; padding: 0; font-size: 0; }
}
</style>
