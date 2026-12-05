<script setup>
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { AlertTriangle, Box, ChartNoAxesCombined, Grid2x2, LoaderCircle } from '@lucide/vue'
import IsometricTrafficChart from './IsometricTrafficChart.vue'
import { ToggleGroup, ToggleGroupItem } from './ui/toggle-group'
import { formatBytes, formatTimestamp } from '../utils'

const props = defineProps({
  history: { type: Object, default: null },
  range: { type: String, default: '1h' },
  loading: { type: Boolean, default: false }
})

const emit = defineEmits(['range'])
const chartMode = ref('line')
const chartRoot = ref(null)
let resizeAnimation = null
let modeRevision = 0

function cancelResize() {
  if (resizeAnimation) {
    resizeAnimation.onfinish = null
    resizeAnimation.cancel()
    resizeAnimation = null
  }
  chartRoot.value?.style.removeProperty('overflow')
}

async function changeChartMode(value) {
  if (value === chartMode.value) return
  const from = chartRoot.value?.getBoundingClientRect().height
  const revision = ++modeRevision
  cancelResize()
  chartMode.value = value
  await nextTick()
  const element = chartRoot.value
  if (!element || revision !== modeRevision || !from || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const to = element.getBoundingClientRect().height
  if (Math.abs(to - from) < 1) return
  // Keep the metrics below the chart connected to the changing view. Only this
  // bounded, user-triggered resize animates layout; live sampling never does.
  element.style.overflow = 'clip'
  const animation = element.animate([{ height: `${from}px` }, { height: `${to}px` }], {
    duration: 260,
    easing: 'cubic-bezier(.16, 1, .3, 1)',
    fill: 'both'
  })
  resizeAnimation = animation
  animation.onfinish = () => {
    if (resizeAnimation !== animation) return
    resizeAnimation = null
    animation.cancel()
    element.style.removeProperty('overflow')
  }
}

onBeforeUnmount(() => { modeRevision += 1; cancelResize() })

const rangeOptions = [
  { value: '1h', label: '1 小时', compact: '1H' },
  { value: '6h', label: '6 小时', compact: '6H' },
  { value: '24h', label: '24 小时', compact: '24H' },
  { value: '7d', label: '7 天', compact: '7D' }
]
const protocols = ['reality', 'hysteria2']
const width = 720
const height = 190
const left = 20
const right = 700
const top = 16
const bottom = 164
const horizontalGuides = [top, 53, 90, 127, bottom]
const verticalGuides = [left, 190, 360, 530, right]

const points = computed(() => Array.isArray(props.history?.points) ? props.history.points : [])
const maximum = computed(() => {
  const values = points.value.flatMap(point => {
    if (point?.gap) return []
    return protocols.map(protocol => trafficTotal(point, protocol))
  }).filter(Number.isFinite)
  return niceMaximum(Math.max(0, ...values))
})

const chartPoints = computed(() => {
  const source = points.value
  const count = source.length
  return source.map((point, index) => {
    const x = count <= 1 ? left : left + index * ((right - left) / (count - 1))
    return {
      ...point,
      x,
      values: Object.fromEntries(protocols.map(protocol => [protocol, trafficTotal(point, protocol)]))
    }
  })
})

const axisLabels = computed(() => {
  if (!chartPoints.value.length) return []
  const indices = [...new Set([0, Math.floor((chartPoints.value.length - 1) / 2), chartPoints.value.length - 1])]
  return indices.map(index => ({
    x: chartPoints.value[index].x,
    text: formatTimestamp(chartPoints.value[index].minute, props.range === '24h' || props.range === '7d')
  }))
})

const gapCount = computed(() => chartPoints.value.filter(point => point.gap).length)
const latestPoint = computed(() => [...chartPoints.value].reverse().find(point => !point.gap) || null)
const validPointCount = computed(() => chartPoints.value.length - gapCount.value)
const historyUnavailable = computed(() => props.history?.available === false)
const initialLoading = computed(() => props.loading && props.history === null)
const emptyTitle = computed(() => historyUnavailable.value ? '协议历史暂不可用' : '等待历史数据')
const emptyDescription = computed(() => historyUnavailable.value
  ? '本次未能读取历史记录，请稍后重试。当前速率和主机网络仍可独立查看。'
  : '完成第一批分钟采样后，这里会显示协议流量趋势。')
const chartTitle = computed(() => latestPoint.value
  ? `协议每分钟流量历史：Reality ${formatBytes(latestPoint.value.values.reality)} 每分钟，Hysteria2 ${formatBytes(latestPoint.value.values.hysteria2)} 每分钟`
  : '协议每分钟流量历史：尚无有效采样')
const chartDescription = computed(() => `共 ${chartPoints.value.length} 个时间段，其中 ${validPointCount.value} 个有效时间段，${gapCount.value} 个数据中断时间段。实线为 Reality，虚线为 Hysteria2；断线不插值。纵轴上限 ${formatBytes(maximum.value)} 每分钟。`)

function trafficTotal(point, protocol) {
  const traffic = point?.traffic?.[protocol] || {}
  const upload = Number(traffic.upload || 0)
  const download = Number(traffic.download || 0)
  const total = (Number.isFinite(upload) && upload > 0 ? upload : 0) + (Number.isFinite(download) && download > 0 ? download : 0)
  return Number.isFinite(total) ? total : 0
}

function niceMaximum(value) {
  if (!Number.isFinite(value) || value <= 0) return 1
  const padded = value * 1.08
  const magnitude = 10 ** Math.floor(Math.log10(padded))
  const normalized = padded / magnitude
  const step = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10
  return step * magnitude
}

function yFor(value) {
  return bottom - (value / maximum.value) * (bottom - top)
}

function segments(protocol) {
  const result = []
  let current = []
  for (const point of chartPoints.value) {
    if (point.gap) {
      if (current.length) result.push(current)
      current = []
      continue
    }
    current.push([point.x, yFor(point.values[protocol])])
  }
  if (current.length) result.push(current)
  return result
}

function number(value) {
  return Number(value.toFixed(2))
}

function line(segment) {
  if (!segment.length) return ''
  if (segment.length === 1) {
    const [[x, y]] = segment
    const edge = Math.min(right, x + 0.5)
    return `M ${number(x)} ${number(y)} L ${number(edge)} ${number(y)}`
  }
  return segment
    .map(([x, y], index) => `${index ? 'L' : 'M'} ${number(x)} ${number(y)}`)
    .join(' ')
}

function gapWidth() {
  const spacing = chartPoints.value.length > 1 ? (right - left) / (chartPoints.value.length - 1) : 4
  return Math.max(2, Math.min(6, spacing * 0.64))
}

function gapX(point) {
  const width = gapWidth()
  return Math.max(left, Math.min(right - width, point.x - width / 2))
}

function changeRange(value) {
  if (typeof value !== 'string' || !value || value === props.range || props.loading) return
  emit('range', value)
}
</script>

<template>
  <div ref="chartRoot" class="protocol-chart" data-testid="protocol-traffic-chart">
    <header class="protocol-chart-toolbar">
      <div class="chart-scope">
        <h3>分钟载荷</h3>
        <span>上行 + 下行</span>
      </div>
      <ToggleGroup
        :model-value="range"
        type="single"
        variant="outline"
        size="sm"
        :disabled="loading"
        class="range-group"
        aria-label="协议流量时间范围"
        @update:model-value="changeRange"
      >
        <ToggleGroupItem
          v-for="option in rangeOptions"
          :key="option.value"
          :value="option.value"
          :aria-label="option.label"
          :aria-pressed="range === option.value"
          :disabled="loading"
          class="range-item"
        >
          <span class="wide-label">{{ option.label }}</span>
          <span class="compact-label" aria-hidden="true">{{ option.compact }}</span>
        </ToggleGroupItem>
      </ToggleGroup>
      <div class="chart-mode" role="group" aria-label="流量图显示方式">
        <button type="button" aria-label="折线" :aria-pressed="chartMode === 'line'" @click="changeChartMode('line')"><Grid2x2 :size="15" aria-hidden="true" /><span>折线</span></button>
        <button type="button" aria-label="立体" :aria-pressed="chartMode === 'isometric'" @click="changeChartMode('isometric')"><Box :size="15" aria-hidden="true" /><span>立体</span></button>
      </div>
    </header>

    <div class="protocol-chart-meta">
      <div class="archive-state" aria-live="polite">
        <template v-if="loading">
          <LoaderCircle class="loading-icon" :size="13" aria-hidden="true" />{{ initialLoading ? '正在读取' : '正在更新' }}
        </template>
        <template v-else-if="historyUnavailable">历史暂不可用</template>
        <template v-else-if="!chartPoints.length">等待采样</template>
        <template v-else-if="gapCount">
          <AlertTriangle :size="13" aria-hidden="true" />{{ gapCount }} 个时间段数据中断
        </template>
        <template v-else>数据连续</template>
      </div>
      <div class="protocol-legend" aria-label="最新一分钟协议流量">
        <span class="metric reality-metric">
          <i class="series-dot" aria-hidden="true"></i>
          <span class="metric-label">Reality</span>
          <strong>{{ latestPoint ? `${formatBytes(latestPoint.values.reality)}/分钟` : '—' }}</strong>
        </span>
        <span class="metric hysteria2-metric">
          <i class="series-dot hysteria2-dot" aria-hidden="true"></i>
          <span class="metric-label">Hysteria2</span>
          <strong>{{ latestPoint ? `${formatBytes(latestPoint.values.hysteria2)}/分钟` : '—' }}</strong>
        </span>
      </div>
    </div>

    <IsometricTrafficChart v-if="history?.available && chartPoints.length && chartMode === 'isometric'" :points="points" :range="range" />

    <div v-else-if="history?.available && chartPoints.length" class="protocol-chart-canvas">
      <div class="chart-value-axis" aria-hidden="true">
        <span :style="{ top: `${top / height * 100}%` }">{{ formatBytes(maximum) }}</span>
        <span :style="{ top: `${(top + bottom) / 2 / height * 100}%` }">{{ formatBytes(maximum / 2) }}</span>
        <span :style="{ top: `${bottom / height * 100}%` }">0 B</span>
      </div>
      <svg
        :viewBox="`0 0 ${width} ${height}`"
        role="img"
        aria-labelledby="protocol-history-title protocol-history-description"
        preserveAspectRatio="none"
        focusable="false"
      >
        <title id="protocol-history-title">{{ chartTitle }}</title>
        <desc id="protocol-history-description">{{ chartDescription }}</desc>
        <defs>
          <clipPath id="protocol-history-plot-clip">
            <rect :x="left" :y="top" :width="right - left" :height="bottom - top" />
          </clipPath>
          <pattern id="protocol-gap-hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="4" class="protocol-gap-hatch-line" />
          </pattern>
        </defs>
        <g aria-hidden="true">
          <line v-for="y in horizontalGuides" :key="`h-${y}`" :x1="left" :y1="y" :x2="right" :y2="y" class="chart-grid" />
          <line v-for="x in verticalGuides" :key="`v-${x}`" :x1="x" :y1="top" :x2="x" :y2="bottom" class="chart-grid vertical" />
        </g>
        <g clip-path="url(#protocol-history-plot-clip)" aria-hidden="true">
          <rect
            v-for="point in chartPoints.filter(item => item.gap)"
            :key="`gap-${point.minute}`"
            :x="gapX(point)"
            :y="top"
            :width="gapWidth()"
            :height="bottom - top"
            class="protocol-gap"
          />
          <path
            v-for="(segment, index) in segments('reality')"
            :key="`reality-${index}`"
            :d="line(segment)"
            class="chart-line reality-line"
          />
          <path
            v-for="(segment, index) in segments('hysteria2')"
            :key="`hysteria2-${index}`"
            :d="line(segment)"
            class="chart-line hysteria2-line"
          />
        </g>
      </svg>
      <div class="protocol-chart-axis" aria-hidden="true">
        <span
          v-for="label in axisLabels"
          :key="`${label.x}-${label.text}`"
          :style="{ left: `${label.x / width * 100}%` }"
        >{{ label.text }}</span>
      </div>
    </div>

    <div v-else-if="initialLoading" class="protocol-chart-loading" role="status" aria-live="polite">
      <div class="chart-placeholder" aria-hidden="true"><i></i><i></i><i></i></div>
      <strong>正在读取协议历史</strong>
      <p>正在获取所选时段的采样记录。</p>
    </div>

    <div v-else class="protocol-chart-empty" role="status" aria-live="polite">
      <ChartNoAxesCombined :size="28" aria-hidden="true" />
      <div class="empty-copy">
        <strong>{{ emptyTitle }}</strong>
        <p>{{ emptyDescription }}</p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.protocol-chart {
  display: flex;
  flex-direction: column;
  min-width: 0;
  color: var(--foreground);
}

.protocol-chart > * { flex-shrink: 0; }

.protocol-chart-toolbar {
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.75rem;
  margin-bottom: 0.75rem;
}

.chart-scope {
  display: flex;
  align-items: baseline;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.chart-scope h3 {
  margin: 0;
  font-size: 0.875rem;
  font-weight: 550;
}

.chart-scope > span {
  color: var(--muted-foreground);
  font-size: 0.75rem;
}

.chart-mode {
  display: inline-flex;
  flex: 0 0 auto;
  gap: 2px;
  padding: 3px;
  border: 1px solid var(--surface-border, var(--border));
  border-radius: 9px;
  background: var(--control-bg, var(--muted));
}

.chart-mode button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.35rem;
  min-height: 30px;
  padding: 0.3rem 0.55rem;
  border-radius: 6px;
  color: var(--muted-foreground);
  font-size: 0.75rem;
  transition: color 150ms ease, background-color 150ms ease;
}

.chart-mode button[aria-pressed='true'] {
  background: var(--paper-raised);
  color: var(--foreground);
  box-shadow: var(--surface-shadow);
}

.chart-mode button:hover {
  color: var(--foreground);
  background: var(--accent);
}

.protocol-chart-meta {
  order: 2;
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.6rem;
  padding: 0.8rem 0 0.1rem;
  margin-top: 0.65rem;
  border-top: 1px solid var(--surface-border, var(--border));
}

/* Segmented-control visuals live in globals.css: reka's ToggleGroupItem does
   not inherit this component's scope attribute, so scoped rules never hit it. */

.compact-label {
  display: none;
}

.archive-state {
  min-width: 0;
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 0.3rem;
  color: var(--muted-foreground);
  font-size: 0.75rem;
  line-height: 1.5;
  text-align: right;
}

.loading-icon {
  animation: rotate 0.9s linear infinite;
}

.protocol-legend {
  min-width: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 1.25rem;
}

.metric {
  min-width: 0;
  display: inline-flex;
  align-items: baseline;
  gap: 0.35rem;
}

.series-dot {
  width: 0.5rem;
  height: 0.5rem;
  align-self: center;
  border-radius: 50%;
  background: var(--chart-1);
}

.hysteria2-dot {
  border: 1px solid var(--chart-2);
  background: transparent;
}

.metric-label {
  color: var(--muted-foreground);
  font-size: 0.75rem;
}

.metric strong {
  min-width: 0;
  overflow-wrap: anywhere;
  font-size: 0.75rem;
  font-weight: 500;
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

.protocol-chart-canvas {
  position: relative;
  min-width: 0;
  overflow: hidden;
  padding-bottom: 1.5rem;
}

.protocol-chart-canvas svg {
  width: calc(100% - 4rem);
  height: 17.5rem;
  margin-left: 4rem;
  display: block;
  overflow: hidden;
  shape-rendering: geometricPrecision;
}

.chart-value-axis {
  position: absolute;
  inset: 0 auto 1.5rem 0;
  width: 4rem;
  color: var(--muted-foreground);
  font-family: var(--font-mono);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.chart-value-axis span {
  position: absolute;
  right: 0.4rem;
  transform: translateY(-50%);
  white-space: nowrap;
}

.chart-grid {
  stroke: var(--surface-border, var(--border));
  stroke-width: 0.75;
  vector-effect: non-scaling-stroke;
}

.chart-grid.vertical {
  stroke-dasharray: 2 5;
  opacity: 0.25;
}

.chart-line {
  fill: none;
  stroke-width: 2.25;
  stroke-linecap: round;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
}

.reality-line {
  stroke: var(--chart-1);
}

.hysteria2-line {
  stroke: var(--chart-2);
  stroke-dasharray: 4 2.75;
}

.protocol-gap {
  fill: url(#protocol-gap-hatch);
  stroke: color-mix(in srgb, var(--muted-foreground) 34%, transparent);
  stroke-width: 0.55;
  vector-effect: non-scaling-stroke;
}

.protocol-gap-hatch-line {
  stroke: color-mix(in srgb, var(--muted-foreground) 42%, transparent);
  stroke-width: 0.65;
}

.protocol-chart-axis {
  position: absolute;
  inset: auto 0 0.3rem 4rem;
  height: 0.9rem;
  color: var(--muted-foreground);
  font-family: var(--font-mono);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  line-height: 1;
}

.protocol-chart-axis span {
  position: absolute;
  transform: translateX(-50%);
  white-space: nowrap;
}

.protocol-chart-axis span:first-child {
  transform: none;
}

.protocol-chart-axis span:last-child {
  transform: translateX(-100%);
}

.protocol-chart-loading {
  display: flex;
  min-height: 19rem;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 0.6rem;
  padding: 1.25rem;
  color: var(--muted-foreground);
  text-align: center;
}

.chart-placeholder {
  display: grid;
  gap: 0.5rem;
  width: min(13rem, 80%);
  margin-bottom: 0.4rem;
}

.chart-placeholder i {
  height: 9px;
  border-radius: 4px;
  background: var(--control-bg, var(--muted));
}

.chart-placeholder i:nth-child(2) {
  width: 78%;
}

.chart-placeholder i:last-child {
  width: 56%;
}

.protocol-chart-loading strong {
  font-size: 0.875rem;
  font-weight: 550;
  color: var(--foreground);
}

.protocol-chart-loading p {
  margin: 0;
  font-size: 0.8125rem;
  line-height: 1.6;
}

.protocol-chart-empty {
  min-width: 0;
  min-height: 19rem;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 0.8rem;
  padding: 1rem;
  text-align: center;
  color: var(--muted-foreground);
}

.empty-copy {
  min-width: 0;
}

.protocol-chart-empty strong {
  display: block;
  font-size: 0.875rem;
  line-height: 1.5;
  color: var(--foreground);
}

.protocol-chart-empty p {
  max-width: 25rem;
  margin: 0.32rem 0 0;
  color: var(--muted-foreground);
  font-size: 0.8125rem;
  line-height: 1.6;
}

@keyframes rotate {
  to { transform: rotate(360deg); }
}

@media (max-width: 620px) {
  .protocol-chart-toolbar {
    align-items: center;
    margin-bottom: 1rem;
  }

  .archive-state {
    justify-content: flex-start;
    text-align: left;
  }

  .protocol-chart-canvas svg {
    height: 12.5rem;
  }

  .protocol-chart-loading,
  .protocol-chart-empty {
    min-height: 14rem;
  }
}

@media (max-width: 480px) {
  .protocol-chart-empty {
    min-height: 12rem;
  }
}

@media (max-width: 390px) {
  .wide-label {
    display: none;
  }

  .compact-label {
    display: inline;
  }

  .protocol-chart-axis span:nth-child(2):not(:last-child) {
    display: none;
  }
}

@media (prefers-reduced-motion: reduce) {
  .loading-icon {
    animation: none;
  }

  .chart-mode button {
    transition: none;
  }
}
</style>
