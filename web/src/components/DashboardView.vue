<script setup>
import { computed } from 'vue'
import { Activity, ArrowDown, ArrowUp, ChartNoAxesCombined, CircleHelp, Info, ListFilter, LoaderCircle, Network, Play } from '@lucide/vue'
import NetworkChart from './NetworkChart.vue'
import ProtocolTrafficChart from './ProtocolTrafficChart.vue'
import { Alert, AlertDescription, AlertTitle } from './ui/alert'
import { Badge } from './ui/badge'
import { Button } from './ui/button'
import { Progress } from './ui/progress'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs'
import { formatBytes, formatCount, formatMbps, formatRate, formatTimestamp, sumBytes } from '../utils'

const props = defineProps({
  state: { type: Object, required: true },
  samples: { type: Array, default: () => [] },
  starting: { type: Boolean, default: false },
  traffic: { type: Object, default: null },
  history: { type: Object, default: null },
  historyRange: { type: String, default: '1h' },
  historyLoading: { type: Boolean, default: false }
})

const emit = defineEmits(['speedtest', 'settings', 'history-range'])

const protocolDefinitions = [
  { key: 'reality', name: 'Reality', transport: 'TCP · VLESS' },
  { key: 'hysteria2', name: 'Hysteria2', transport: 'UDP · QUIC' }
]
const observedProtocols = ['reality', 'hysteria2', 'unattributed']

const status = computed(() => props.state.status || {})
const racknerd = computed(() => props.state.racknerd || { configured: false })
const speedtest = computed(() => props.state.speedtest || { running: false })
const trafficPending = computed(() => props.traffic === null)
const hasTrafficData = computed(() => props.traffic?.traffic != null)

function clampPercent(value) {
  const numeric = Number(value)
  if (!Number.isFinite(numeric)) return 0
  return Math.min(100, Math.max(0, numeric))
}

function protocolTraffic(key) {
  return props.traffic?.traffic?.[key] || { upload: 0, download: 0 }
}

function protocolRates(key) {
  return props.traffic?.rates?.[key] || { upload: 0, download: 0 }
}

function protocolTotal(key) {
  const value = protocolTraffic(key)
  return sumBytes(value.upload, value.download)
}

function protocolRateTotal(key) {
  const value = protocolRates(key)
  return sumBytes(value.upload, value.download)
}

function observedDirection(direction) {
  const reported = props.traffic?.total?.[direction]
  if (reported !== undefined && reported !== null) return reported
  return sumBytes(...observedProtocols.map(key => protocolTraffic(key)[direction]))
}

const coveragePercent = computed(() => clampPercent(Number(props.traffic?.attribution_coverage || 0) * 100))
const unattributedPercent = computed(() => Math.max(0, 100 - coveragePercent.value))
const activeFlowTotal = computed(() => sumBytes(...observedProtocols.map(key => props.traffic?.active_flows?.[key] || 0)))
const liveDownloadTotal = computed(() => sumBytes(...observedProtocols.map(key => protocolRates(key).download)))
const liveUploadTotal = computed(() => sumBytes(...observedProtocols.map(key => protocolRates(key).upload)))
const observedTotal = computed(() => sumBytes(observedDirection('download'), observedDirection('upload')))
const hostLiveTotal = computed(() => sumBytes(status.value.rx_bytes_per_second, status.value.tx_bytes_per_second))
const hostObservedTotal = computed(() => sumBytes(status.value.rx_total_bytes, status.value.tx_total_bytes))
const racknerdPercent = computed(() => clampPercent(racknerd.value.info?.percent_used || 0))

const trafficState = computed(() => {
  if (trafficPending.value) return { label: '正在读取协议流量', variant: 'secondary', state: 'loading' }
  if (!props.traffic?.available) return { label: '协议采集不可用', variant: 'destructive', state: 'offline' }
  if (props.traffic.stale) return { label: '协议数据已过期', variant: 'warning', state: 'stale' }
  return { label: '协议采集中', variant: 'success', state: 'live' }
})

const trafficNotice = computed(() => {
  if (trafficPending.value) return ''
  if (!props.traffic?.available) return props.traffic?.error || '协议监控暂不可用，主机网络采样仍会继续。'
  if (!props.traffic.stale) return ''
  const lastSuccess = props.traffic.last_success
    ? `最后成功采样于 ${formatTimestamp(props.traffic.last_success, true)}。`
    : '尚无可用的成功采样时间。'
  return `${lastSuccess}${props.traffic.error ? ` ${props.traffic.error}` : ' 协议数值会保留，但不会伪造缺失数据。'}`
})

function shareOf(part, total) {
  const base = Number(total)
  if (!Number.isFinite(base) || base <= 0) return null
  return Number(part) / base * 100
}

const speedButtonLabel = computed(() => {
  if (props.starting && !speedtest.value.running) return '正在启动…'
  if (speedtest.value.running) return '测速进行中…'
  return '开始测速'
})
</script>
<template>
  <div class="traffic-stage">
    <header class="stage-head">
      <div class="stage-title">
        <h1>流量观测</h1>
        <p class="stage-note">查看协议用量与主机网络，追踪这台服务器的流量变化。</p>
      </div>
      <dl class="stage-facts" aria-live="polite">
        <div>
          <dt>最近采样</dt>
          <dd class="mono">{{ traffic?.sampled_at ? formatTimestamp(traffic.sampled_at) : trafficPending ? '等待采样' : '尚无采样' }}</dd>
        </div>
        <div>
          <dt>归属覆盖</dt>
          <dd class="mono">{{ hasTrafficData ? `${coveragePercent.toFixed(1)}%` : '—' }}</dd>
        </div>
      </dl>
    </header>

    <Tabs default-value="trend" :unmount-on-hide="false" class="traffic-views">
      <TabsList class="traffic-tabs" aria-label="流量视图">
        <TabsTrigger value="trend" class="traffic-tab"><ChartNoAxesCombined :size="16" aria-hidden="true" />流量趋势</TabsTrigger>
        <TabsTrigger value="details" class="traffic-tab"><ListFilter :size="16" aria-hidden="true" />明细与测速</TabsTrigger>
      </TabsList>

      <Alert v-if="trafficNotice" :variant="traffic?.stale ? 'warning' : 'destructive'" class="traffic-alert">
        <CircleHelp />
        <AlertTitle>{{ traffic?.stale ? '采样已中断' : '无法读取协议流量' }}</AlertTitle>
        <AlertDescription>{{ trafficNotice }}</AlertDescription>
      </Alert>

      <TabsContent value="trend" class="traffic-panel">
        <section class="band" aria-labelledby="band-heading">
          <header class="band-head">
            <span class="panel-icon" aria-hidden="true"><ChartNoAxesCombined :size="19" /></span>
            <div class="panel-heading">
              <h2 id="band-heading">协议流量趋势</h2>
              <p>每分钟代理有效载荷，采样中断保留缺口。</p>
            </div>
            <Badge :variant="trafficState.variant">{{ trafficState.label }}</Badge>
          </header>
          <div class="band-content">
            <div class="band-chart">
              <ProtocolTrafficChart
                :history="history"
                :range="historyRange"
                :loading="historyLoading"
                @range="emit('history-range', $event)"
              />
            </div>

            <aside class="band-now" aria-label="当前速率" :aria-busy="trafficPending">
              <div v-for="protocol in protocolDefinitions" :key="protocol.key" class="now-row">
                <span class="now-name"><i :class="['protocol-marker', protocol.key]" aria-hidden="true"></i>{{ protocol.name }}</span>
                <strong class="mono">{{ hasTrafficData ? formatRate(protocolRateTotal(protocol.key)) : '—' }}</strong>
                <div class="now-split mono">
                  <span><ArrowDown :size="12" aria-hidden="true" /><span class="sr-only">下行</span>{{ hasTrafficData ? formatRate(protocolRates(protocol.key).download) : '—' }}</span>
                  <span><ArrowUp :size="12" aria-hidden="true" /><span class="sr-only">上行</span>{{ hasTrafficData ? formatRate(protocolRates(protocol.key).upload) : '—' }}</span>
                </div>
              </div>
              <div class="now-row now-total">
                <span class="now-name">代理总速率</span>
                <strong class="mono">{{ hasTrafficData ? formatRate(sumBytes(liveDownloadTotal, liveUploadTotal)) : '—' }}</strong>
                <span class="now-description">{{ trafficPending ? '等待采样' : hasTrafficData ? '包含未归属流量' : '尚无有效采样' }}</span>
              </div>
              <div class="now-row now-flows">
                <span class="now-name"><Activity :size="13" aria-hidden="true" />活动代理流</span>
                <strong class="mono">{{ hasTrafficData ? formatCount(activeFlowTotal) : '—' }}<small v-if="hasTrafficData"> 条</small></strong>
                <span class="now-description">代理流数量，非在线设备数</span>
              </div>
            </aside>
          </div>
        </section>

        <p class="stage-fineprint">
          <Info :size="13" aria-hidden="true" />
          <span>协议流量是 sing-box 观察到的有效载荷近似值，不含协议头、重传与握手。采样中断保留缺口，不用于结算、配额执法或审计。</span>
        </p>
      </TabsContent>

      <TabsContent value="details" class="traffic-panel">
        <div class="traffic-details">
          <div class="detail-main">
            <section class="ledger" aria-labelledby="ledger-heading" :aria-busy="trafficPending">
              <header class="lanes-head">
                <span class="panel-icon" aria-hidden="true"><ListFilter :size="18" /></span>
                <div class="panel-heading">
                  <h2 id="ledger-heading">协议流量明细</h2>
                  <p>代理有效载荷 · 本次采集累计</p>
                </div>
                <span class="coverage-label">覆盖 <strong class="mono">{{ hasTrafficData ? `${coveragePercent.toFixed(1)}%` : '—' }}</strong></span>
              </header>
              <div class="ledger-content">
                <table class="ledger-table">
                  <caption class="sr-only">协议当前速率、累计有效载荷与活动代理流</caption>
                  <thead>
                    <tr>
                      <th scope="col">协议</th>
                      <th scope="col">当前速率</th>
                      <th scope="col">累计载荷</th>
                      <th scope="col">活动流</th>
                      <th scope="col">占比</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="protocol in protocolDefinitions" :key="protocol.key">
                      <th scope="row">
                        <strong><i :class="['protocol-marker', protocol.key]" aria-hidden="true"></i>{{ protocol.name }}</strong>
                        <span class="mono">{{ protocol.transport }}</span>
                      </th>
                      <td class="mono" data-label="当前速率">{{ hasTrafficData ? formatRate(protocolRateTotal(protocol.key)) : '—' }}</td>
                      <td class="mono" data-label="累计载荷">{{ hasTrafficData ? formatBytes(protocolTotal(protocol.key)) : '—' }}</td>
                      <td class="mono" data-label="活动流">{{ hasTrafficData ? formatCount(traffic?.active_flows?.[protocol.key] || 0) : '—' }}</td>
                      <td class="mono" data-label="占比">{{ !hasTrafficData || shareOf(protocolTotal(protocol.key), observedTotal) === null ? '—' : `${shareOf(protocolTotal(protocol.key), observedTotal).toFixed(1)}%` }}</td>
                    </tr>
                    <tr class="is-unattributed">
                      <th scope="row">
                        <strong>未归属</strong>
                        <span>无法安全映射的代理流</span>
                      </th>
                      <td class="mono" data-label="当前速率">{{ hasTrafficData ? formatRate(protocolRateTotal('unattributed')) : '—' }}</td>
                      <td class="mono" data-label="累计载荷">{{ hasTrafficData ? formatBytes(protocolTotal('unattributed')) : '—' }}</td>
                      <td class="mono" data-label="活动流">{{ hasTrafficData ? formatCount(traffic?.active_flows?.unattributed || 0) : '—' }}</td>
                      <td class="mono" data-label="占比">{{ hasTrafficData && Number(observedTotal) > 0 ? `${unattributedPercent.toFixed(1)}%` : '—' }}</td>
                    </tr>
                    <tr class="is-total">
                      <th scope="row"><strong>合计</strong><span>有效载荷近似值</span></th>
                      <td class="mono" data-label="当前速率">{{ hasTrafficData ? formatRate(sumBytes(liveDownloadTotal, liveUploadTotal)) : '—' }}</td>
                      <td class="mono" data-label="累计载荷">{{ hasTrafficData ? formatBytes(observedTotal) : '—' }}</td>
                      <td class="mono" data-label="活动流">{{ hasTrafficData ? formatCount(activeFlowTotal) : '—' }}</td>
                      <td class="mono" data-label="占比">{{ hasTrafficData && Number(observedTotal) > 0 ? '100%' : '—' }}</td>
                    </tr>
                  </tbody>
                </table>
                <p class="ledger-note">
                  <span v-if="trafficPending">正在读取协议采样，收到数据后显示当前速率与累计载荷。</span>
                  <span v-else-if="!hasTrafficData">尚无有效协议采样，恢复采集后显示速率与累计载荷。</span>
                  <template v-else>下行 {{ formatBytes(observedDirection('download')) }} · 上行 {{ formatBytes(observedDirection('upload')) }}。</template>
                  未归属流量单独显示，不回填给任何协议。
                </p>
              </div>
            </section>

            <article class="host-block" aria-labelledby="host-heading">
              <header class="block-head">
                <span class="panel-icon" aria-hidden="true"><Network :size="18" /></span>
                <div class="panel-heading">
                  <h2 id="host-heading">主机网络</h2>
                  <p>网卡吞吐包含代理、面板、SSH、测速与其他进程。</p>
                </div>
                <Badge variant="success"><span class="dot live" aria-hidden="true"></span>实时</Badge>
              </header>
              <div class="host-content">
                <div class="host-chart">
                  <NetworkChart :samples="samples" />
                </div>
                <dl class="host-facts">
                  <div><dt>当前吞吐</dt><dd class="mono">{{ formatRate(hostLiveTotal) }}</dd></div>
                  <div><dt>本次启动累计</dt><dd class="mono">{{ formatBytes(hostObservedTotal) }}</dd></div>
                  <div><dt>接收 / 发送</dt><dd class="mono">{{ formatBytes(status.rx_total_bytes) }} / {{ formatBytes(status.tx_total_bytes) }}</dd></div>
                </dl>
              </div>
            </article>
          </div>

          <div class="side-accounts">
            <article class="account" data-testid="racknerd-account">
              <header class="block-head">
                <div>
                  <h2>供应商套餐</h2>
                  <p>RackNerd 官方只读接口</p>
                </div>
                <Badge v-if="racknerd.info" :variant="racknerd.error ? 'warning' : 'success'">{{ racknerd.error ? '缓存' : '官方' }}</Badge>
                <Badge v-else variant="secondary">{{ racknerd.configured ? '等待' : '未连接' }}</Badge>
              </header>
              <div class="account-content">
                <template v-if="racknerd.configured && racknerd.info">
                  <p class="account-figure mono">{{ formatBytes(racknerd.info.bandwidth_used) }}<span> / {{ formatBytes(racknerd.info.bandwidth_total) }}</span></p>
                  <Progress :model-value="racknerdPercent" :max="100" aria-label="RackNerd 本月套餐流量使用率" class="account-bar" />
                  <p class="account-meta">已用 {{ racknerdPercent.toFixed(2) }}% · 剩余 {{ formatBytes(racknerd.info.bandwidth_free) }}</p>
                  <p v-if="racknerd.error" class="account-warn" role="status">缓存数据：{{ racknerd.error }}</p>
                </template>
                <div v-else class="account-empty">
                  <p>{{ racknerd.configured ? racknerd.error || '正在读取 RackNerd 套餐流量。' : '连接只读 API 后显示供应商套餐用量。' }}</p>
                  <Button variant="outline" size="sm" @click="emit('settings')">{{ racknerd.configured ? '检查配置' : '连接 RackNerd' }}</Button>
                </div>
                <p class="account-footnote">套餐用量采用供应商计费口径，与协议载荷和网卡吞吐分别统计。</p>
              </div>
            </article>

            <article class="account speed-account">
              <header class="block-head">
                <div>
                  <h2>VPS 到测速站</h2>
                  <p>服务器出口，不代表客户端经 HY2 或 Reality 的速度。</p>
                </div>
                <Badge v-if="speedtest.running || starting" variant="warning">运行中</Badge>
                <Badge v-else-if="speedtest.error" variant="destructive">失败</Badge>
                <Badge v-else-if="speedtest.result" variant="success">已完成</Badge>
                <Badge v-else variant="secondary">未测试</Badge>
              </header>

              <div class="account-content">
                <div v-if="speedtest.result && !speedtest.running && !starting" class="speed-figures">
                  <div><span>下载</span><strong class="mono">{{ formatMbps(speedtest.result.download_mbps) }}<small> Mbps</small></strong></div>
                  <div><span>上传</span><strong class="mono">{{ formatMbps(speedtest.result.upload_mbps) }}<small> Mbps</small></strong></div>
                  <div><span>延迟</span><strong class="mono">{{ Number(speedtest.result.ping || 0).toFixed(1) }}<small> ms</small></strong></div>
                  <div><span>抖动</span><strong class="mono">{{ Number(speedtest.result.jitter || 0).toFixed(1) }}<small> ms</small></strong></div>
                </div>

                <div v-else-if="speedtest.running || starting" class="speed-running" role="status" aria-live="polite">
                  <LoaderCircle class="loading-icon" :size="18" aria-hidden="true" />
                  <div>
                    <strong>{{ starting && !speedtest.running ? '正在连接测速节点' : '正在测量服务器链路' }}</strong>
                    <span class="mono">网卡 ↓{{ formatMbps(speedtest.live?.download_mbps) }} · ↑{{ formatMbps(speedtest.live?.upload_mbps) }} Mbps</span>
                  </div>
                </div>

                <p v-else class="account-empty">测试这台机器到 LibreSpeed 节点的吞吐、延迟与抖动。</p>

                <p v-if="speedtest.result" class="account-meta">
                  上次成功：{{ speedtest.result.timestamp && !speedtest.result.timestamp.startsWith('0001-') ? formatTimestamp(speedtest.result.timestamp, true) : '时间未知' }} · {{ speedtest.result.server_name || '测速站未知' }} · 耗流 {{ formatBytes(sumBytes(speedtest.result.bytes_sent, speedtest.result.bytes_received)) }}
                </p>
                <p v-if="speedtest.error && !speedtest.running" class="account-warn" role="status">{{ speedtest.error }}</p>

                <Button class="speed-action" :disabled="speedtest.running || starting" @click="emit('speedtest')">
                  <LoaderCircle v-if="speedtest.running || starting" class="loading-icon" :size="15" aria-hidden="true" />
                  <Play v-else :size="15" aria-hidden="true" />
                  {{ speedButtonLabel }}
                </Button>
              </div>
            </article>
          </div>
        </div>

        <p class="stage-fineprint">
          <Info :size="13" aria-hidden="true" />
          <span>协议流量是 sing-box 观察到的有效载荷近似值，不含协议头、重传与握手。主机网络包含其他进程，套餐用量以 RackNerd 官方数据为准；三种口径分别统计。采样中断保留缺口，不用于结算、配额执法或审计。测速会短暂占用带宽并计入套餐流量。</span>
        </p>
      </TabsContent>
    </Tabs>
  </div>
</template>

<style scoped>
.traffic-stage {
  display: grid;
  gap: 1.4rem;
  min-width: 0;
  font-size: 0.875rem;
}

.stage-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.85rem 2rem;
  padding: 0.15rem 0 0.45rem;
}

.stage-head h1 {
  margin: 0;
  font-size: 1.5rem;
  font-weight: 650;
  line-height: 1.4;
  letter-spacing: -0.025em;
}

.stage-note {
  max-width: 44em;
  margin: 0.35rem 0 0;
  color: var(--ink-soft);
  font-size: 0.8125rem;
  line-height: 1.6;
}

.stage-facts {
  display: flex;
  gap: 1.5rem;
  margin: 0;
}

.stage-facts > div {
  display: grid;
  gap: 0.25rem;
}

.stage-facts dt {
  color: var(--ink-faint);
  font-size: 0.75rem;
}

.stage-facts dd {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--ink);
}

.traffic-alert {
  border-radius: 12px;
}

.traffic-views,
.traffic-panel {
  display: grid;
  min-width: 0;
  gap: 1rem;
}

.traffic-panel[hidden] {
  display: none;
}

.traffic-panel:focus-visible {
  outline: 2px solid var(--ring);
  outline-offset: 4px;
  border-radius: 16px;
}

.traffic-tabs {
  height: auto;
  max-width: 100%;
  gap: 4px;
  padding: 3px;
  border-color: var(--rule-soft);
  border-radius: 10px;
  background: var(--paper-sunk);
}

.traffic-tab {
  flex: 0 1 auto;
  height: auto;
  min-height: 36px;
  gap: 7px;
  padding: 7px 16px;
  border-radius: 7px;
  font-family: var(--font-pixel);
  font-size: 12px;
  font-weight: 400;
  font-synthesis: none;
  color: var(--ink-soft);
  transition: color 150ms ease, background-color 150ms ease;
}

.traffic-tab:hover,
.traffic-tab[data-state='active'] {
  background: var(--mark);
  color: var(--ink);
}

.traffic-tab[data-state='active'] {
  border-color: var(--panel-border);
  box-shadow: none;
}

.traffic-tab:focus-visible {
  outline: 2px solid var(--ring);
  outline-offset: 2px;
}

.band,
.ledger,
.host-block,
.account {
  min-width: 0;
  padding: 6px;
  background: var(--panel-bg, var(--paper-sunk));
  border: 1px solid var(--panel-border, var(--rule));
  border-radius: 20px;
  box-shadow: var(--surface-shadow);
}

.band-head,
.lanes-head,
.block-head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
  padding: 0.95rem 1.1rem 1.1rem;
}

.panel-icon {
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: var(--control-bg, var(--paper-sunk));
  color: var(--primary);
}

.panel-heading,
.block-head > div {
  min-width: 0;
  flex: 1;
}

.band-head h2,
.lanes-head h2,
.block-head h2 {
  margin: 0;
  font-size: 0.9375rem;
  font-weight: 600;
  line-height: 1.45;
  letter-spacing: -0.01em;
}

.band-head p,
.lanes-head p,
.block-head p {
  margin: 0.2rem 0 0;
  font-size: 0.75rem;
  line-height: 1.6;
  color: var(--ink-soft);
}

.band-content,
.ledger-content,
.host-content,
.account-content {
  min-width: 0;
  background: var(--paper-raised);
  border: 1px solid var(--surface-border, var(--rule-soft));
  border-radius: 16px;
}

.band-content {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.1rem;
  padding: 1.35rem 1.4rem 1.2rem;
}

.band-chart {
  min-width: 0;
}

.band-now {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.65rem;
}

.now-row {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.45rem;
  min-width: 0;
  min-height: 108px;
  padding: 0.85rem 1rem;
  background: var(--control-bg, var(--paper-sunk));
  border: 1px solid var(--surface-border, var(--rule-soft));
  border-radius: 12px;
}

.now-name {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  color: var(--ink-soft);
  font-size: 0.75rem;
  font-weight: 500;
}

.protocol-marker {
  display: inline-block;
  width: 7px;
  height: 7px;
  flex: 0 0 auto;
  border-radius: 50%;
  background: var(--chart-1);
}

.protocol-marker.hysteria2 {
  background: var(--chart-2);
}

.now-row strong {
  font-size: 1.35rem;
  font-weight: 500;
  line-height: 1.35;
  letter-spacing: -0.025em;
  overflow-wrap: anywhere;
  color: var(--ink);
}

.now-row strong small {
  font-size: 0.75rem;
  font-weight: 400;
  color: var(--ink-faint);
}

.now-total strong {
  color: var(--primary);
}

.now-split {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 0.6rem;
  margin-top: auto;
  color: var(--ink-faint);
  font-size: 0.75rem;
}

.now-split > span {
  display: inline-flex;
  align-items: center;
  gap: 0.2rem;
}

.now-description {
  margin-top: auto;
  font-size: 0.75rem;
  line-height: 1.5;
  color: var(--ink-faint);
}

.traffic-details {
  display: grid;
  grid-template-columns: minmax(0, 1.8fr) minmax(18rem, 1fr);
  gap: 1.4rem;
  align-items: start;
}

.detail-main,
.side-accounts {
  display: grid;
  gap: 1.4rem;
  min-width: 0;
}

.coverage-label {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  padding: 0.3rem 0.5rem;
  border-radius: 7px;
  background: var(--control-bg, var(--paper-sunk));
  font-size: 0.75rem;
  color: var(--ink-soft);
  white-space: nowrap;
}

.coverage-label strong {
  font-weight: 500;
  color: var(--ink);
}

.ledger-content {
  padding: 0.3rem 1rem 0;
  overflow: hidden;
}

.ledger-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.8125rem;
}

.ledger-table th,
.ledger-table td {
  padding: 0.8rem 0.55rem;
  text-align: right;
  font-weight: 400;
  border-bottom: 1px solid var(--surface-border, var(--rule-soft));
  vertical-align: middle;
}

.ledger-table th:first-child {
  padding-left: 0.25rem;
  text-align: left;
}

.ledger-table th:last-child,
.ledger-table td:last-child {
  padding-right: 0.25rem;
}

.ledger-table thead th {
  padding-block: 0.65rem;
  font-size: 0.75rem;
  color: var(--ink-faint);
  white-space: nowrap;
}

.ledger-table tbody th strong {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.8125rem;
  font-weight: 550;
}

.ledger-table tbody th span {
  display: block;
  margin-top: 0.2rem;
  font-size: 0.75rem;
  line-height: 1.4;
  color: var(--ink-faint);
}

.ledger-table td {
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.ledger-table tbody tr {
  transition: background-color 150ms ease;
}

.ledger-table tbody tr:hover {
  background: var(--mark);
}

.ledger-table .is-unattributed th strong {
  color: var(--ink-soft);
}

.ledger-table .is-total th strong,
.ledger-table .is-total td {
  font-weight: 550;
  color: var(--ink);
}

.ledger-note {
  margin: 0;
  padding: 0.8rem 0.25rem 0.9rem;
  font-size: 0.75rem;
  line-height: 1.7;
  color: var(--ink-faint);
}

.host-content,
.account-content {
  padding: 1.2rem;
}

.host-facts {
  display: grid;
  grid-template-columns: 1fr 1fr 1.3fr;
  gap: 0.75rem;
  margin: 1rem 0 0;
  padding-top: 1rem;
  border-top: 1px solid var(--surface-border, var(--rule-soft));
}

.host-facts dt {
  font-size: 0.75rem;
  color: var(--ink-faint);
}

.host-facts dd {
  margin: 0.35rem 0 0;
  font-size: 0.8125rem;
  color: var(--ink);
  overflow-wrap: anywhere;
}

.account .block-head {
  align-items: flex-start;
}

.account-figure {
  margin: 0.1rem 0 0.85rem;
  font-size: 1.35rem;
  font-weight: 500;
  letter-spacing: -0.025em;
  color: var(--ink);
}

.account-figure span {
  display: block;
  margin-top: 0.25rem;
  font-size: 0.8125rem;
  font-weight: 400;
  letter-spacing: 0;
  color: var(--ink-faint);
}

.account-bar {
  height: 6px;
  border-radius: 4px;
  background: var(--control-bg, var(--paper-sunk));
}

.account-meta,
.account-footnote {
  margin: 0.65rem 0 0;
  font-size: 0.75rem;
  line-height: 1.7;
  color: var(--ink-faint);
  overflow-wrap: anywhere;
}

.account-footnote {
  padding-top: 0.75rem;
  margin-top: 0.9rem;
  border-top: 1px solid var(--surface-border, var(--rule-soft));
}

.account-warn {
  margin: 0.65rem 0 0;
  font-size: 0.75rem;
  line-height: 1.6;
  color: var(--stamp);
}

.account-empty {
  margin: 0;
  font-size: 0.8125rem;
  line-height: 1.7;
  color: var(--ink-faint);
}

.account-empty p {
  margin: 0 0 0.8rem;
}

.speed-figures {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.9rem 1rem;
}

.speed-figures span {
  display: block;
  font-size: 0.75rem;
  color: var(--ink-faint);
}

.speed-figures strong {
  display: block;
  margin-top: 0.25rem;
  font-size: 1.05rem;
  font-weight: 500;
}

.speed-figures small {
  font-size: 0.75rem;
  font-weight: 400;
  color: var(--ink-faint);
}

.speed-running {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}

.speed-running strong {
  display: block;
  margin-bottom: 0.3rem;
  font-size: 0.8125rem;
  font-weight: 550;
}

.speed-running span {
  font-size: 0.75rem;
  color: var(--ink-faint);
}

.speed-action {
  margin-top: 1rem;
}

.stage-fineprint {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  margin: 0;
  font-size: 0.75rem;
  line-height: 1.75;
  color: var(--ink-faint);
}

.stage-fineprint svg {
  flex: 0 0 auto;
  margin-top: 0.25rem;
}

.dot.live {
  background: var(--seal);
}

@media (max-width: 1080px) {
  .traffic-details {
    grid-template-columns: minmax(0, 1fr);
  }

  .side-accounts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .band-content {
    gap: 1.1rem;
  }

  .now-row {
    padding: 0.85rem;
  }
}

@media (max-width: 850px) {
  .band-now {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .now-row {
    min-height: 108px;
  }
}

@media (max-width: 620px) {
  .traffic-tabs {
    width: 100%;
  }

  .traffic-tab {
    flex: 1;
    min-height: 40px;
    padding-inline: 10px;
  }

  .stage-head {
    align-items: flex-start;
  }

  .stage-facts {
    width: 100%;
    gap: 1.5rem;
    padding-top: 0.2rem;
  }

  .band-head,
  .lanes-head,
  .block-head {
    gap: 0.6rem;
    padding: 0.7rem 0.65rem 0.85rem;
  }

  .band-head {
    flex-wrap: wrap;
  }

  .band-head .panel-heading {
    flex: 1 1 calc(100% - 50px);
  }

  .panel-icon {
    width: 30px;
    height: 30px;
    border-radius: 8px;
  }

  .band-content {
    padding: 0.9rem;
    gap: 1rem;
  }

  .now-row {
    min-height: 112px;
    padding: 0.8rem;
  }

  .now-row strong {
    font-size: 1.1rem;
  }

  .side-accounts {
    grid-template-columns: minmax(0, 1fr);
  }

  .ledger-content {
    padding: 0 0.8rem;
  }

  .ledger-table thead {
    display: none;
  }

  .ledger-table tbody tr {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.65rem 0.8rem;
    padding: 0.9rem 0;
    border-bottom: 1px solid var(--surface-border, var(--rule-soft));
  }

  .ledger-table tbody th,
  .ledger-table tbody td {
    padding: 0;
    border: 0;
    text-align: left;
  }

  .ledger-table tbody th {
    grid-column: 1 / -1;
  }

  .ledger-table tbody td {
    white-space: normal;
    overflow-wrap: anywhere;
  }

  .ledger-table tbody td::before {
    display: block;
    content: attr(data-label);
    margin-bottom: 0.2rem;
    font-family: var(--font-sans);
    font-size: 0.75rem;
    font-weight: 400;
    color: var(--ink-faint);
  }

  .ledger-note {
    padding: 0.8rem 0;
  }

  .host-content,
  .account-content {
    padding: 0.9rem;
  }

  .host-facts {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .host-facts > div:last-child {
    grid-column: 1 / -1;
  }
}

@media (max-width: 380px) {
  .lanes-head {
    flex-wrap: wrap;
  }

  .lanes-head .panel-heading {
    flex: 1 1 calc(100% - 50px);
  }

  .coverage-label {
    margin-left: 40px;
  }

  .now-row {
    padding: 0.7rem;
  }

  .now-row strong {
    font-size: 1rem;
  }
}

@media (prefers-reduced-motion: reduce) {
  .traffic-tab,
  .ledger-table tbody tr {
    transition: none;
  }
}
</style>
