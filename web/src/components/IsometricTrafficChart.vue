<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ChevronLeft, ChevronRight } from '@lucide/vue'
import { formatBytes, formatCount, formatTimestamp, sumBytes } from '../utils'

const props = defineProps({
  points: { type: Array, default: () => [] },
  range: { type: String, default: '1h' }
})

const minuteMs = 60000
const chartRoot = ref(null)
const measuredWidth = ref(900)
const selectedMinute = ref(null)
let resizeObserver
const protocols = [
  { key: 'reality', name: 'Reality', depth: 0.08 },
  { key: 'hysteria2', name: 'Hysteria2', depth: 0.64 }
]

// The API exposes minute counters as decimal strings. Keep sums as BigInt;
// only convert the bounded ratio used for drawing to a floating-point number.
function counterIsValid(value) {
  return typeof value === 'bigint' ? value >= 0n
    : typeof value === 'string' ? /^\d+$/.test(value.trim())
      : typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

const minuteRecords = computed(() => {
  const records = new Map()
  for (const point of props.points) {
    const timestamp = Date.parse(point?.minute)
    if (!Number.isFinite(timestamp)) continue
    const minute = Math.floor(timestamp / minuteMs) * minuteMs
    records.set(minute, point)
  }
  return [...records.entries()].sort(([left], [right]) => left - right)
})

const visibleColumns = computed(() => Math.max(8, Math.min(60, Math.floor((measuredWidth.value - 70) / 14))))
const intervalMinutes = computed(() => {
  const records = minuteRecords.value
  if (!records.length) return 1
  const span = (records.at(-1)[0] - records[0][0]) / minuteMs + 1
  const minimum = Math.max(1, Math.ceil(span / visibleColumns.value))
  return [1, 2, 5, 10, 15, 30, 60, 120, 180, 360, 720, 1440].find(step => step >= minimum) || minimum
})

const buckets = computed(() => {
  const records = minuteRecords.value
  if (!records.length) return []
  const start = records[0][0]
  const end = records.at(-1)[0] + minuteMs
  const interval = intervalMinutes.value * minuteMs
  const count = Math.ceil((end - start) / interval)
  const result = Array.from({ length: count }, (_, index) => {
    const from = start + index * interval
    const to = Math.min(end, from + interval)
    return {
      index, from, to,
      expectedMinutes: Math.round((to - from) / minuteMs),
      reality: { bytes: 0n, recordedMinutes: 0 },
      hysteria2: { bytes: 0n, recordedMinutes: 0 }
    }
  })
  for (const [minute, point] of records) {
    const bucket = result[Math.floor((minute - start) / interval)]
    if (point.gap) continue
    for (const protocol of protocols) {
      const counters = point.traffic?.[protocol.key]
      if (!counters || !counterIsValid(counters.upload) || !counterIsValid(counters.download)) continue
      bucket[protocol.key].bytes += sumBytes(counters.upload, counters.download)
      bucket[protocol.key].recordedMinutes += 1
    }
  }
  return result
})

const maximum = computed(() => buckets.value.reduce((largest, bucket) => {
  return protocols.reduce((value, protocol) => bucket[protocol.key].bytes > value ? bucket[protocol.key].bytes : value, largest)
}, 0n))

const selectedIndex = computed(() => {
  if (!buckets.value.length) return 0
  if (selectedMinute.value === null) return buckets.value.length - 1
  const match = buckets.value.findIndex(bucket => selectedMinute.value >= bucket.from && selectedMinute.value < bucket.to)
  return match < 0 ? buckets.value.length - 1 : match
})
const selected = computed(() => buckets.value[selectedIndex.value] || null)
const canvasWidth = computed(() => Math.max(180, measuredWidth.value))
const scene = computed(() => {
  const compact = canvasWidth.value < 500
  const inset = compact ? 12 : 26
  const depthX = Math.max(14, Math.min(36, canvasWidth.value * 0.035))
  const width = canvasWidth.value - inset * 2 - depthX
  return {
    left: inset,
    top: 22,
    width,
    depthX,
    depthY: compact ? 60 : 92,
    plotHeight: compact ? 124 : 178,
    slope: Math.min(118, width * 0.145)
  }
})
const canvasHeight = computed(() => scene.value.top + scene.value.plotHeight + scene.value.depthY + scene.value.slope + 36)
const maxBarHeight = computed(() => scene.value.plotHeight * 0.92)

// One oblique projection for the floor, grid and data. Time slopes down/right,
// depth recedes up/right, and a byte has the same vertical scale in both lanes.
function project(time, depth, height = 0) {
  const geometry = scene.value
  return [
    geometry.left + time * geometry.width + depth * geometry.depthX,
    geometry.top + geometry.plotHeight + geometry.depthY + time * geometry.slope - depth * geometry.depthY - height
  ]
}

function polygon(points) {
  return points.map(point => point.map(value => Number(value.toFixed(2))).join(',')).join(' ')
}

function prism(bucket, protocol) {
  const value = bucket[protocol.key]
  const missing = value.recordedMinutes === 0
  const partial = value.recordedMinutes < bucket.expectedMinutes
  const fraction = maximum.value > 0n ? Number(value.bytes * 10000n / maximum.value) / 10000 : 0
  const height = missing ? 13 : fraction * maxBarHeight.value
  const count = Math.max(1, buckets.value.length)
  const start = (bucket.index + 0.17) / count
  const end = (bucket.index + 0.83) / count
  const a = project(start, protocol.depth)
  const b = project(end, protocol.depth)
  const c = project(end, protocol.depth + 0.2)
  const d = project(start, protocol.depth + 0.2)
  const raised = point => [point[0], point[1] - height]
  return {
    key: `${bucket.from}-${protocol.key}`,
    index: bucket.index,
    protocol: protocol.key,
    missing,
    partial,
    zero: !missing && value.bytes === 0n,
    height,
    footprint: polygon([a, b, c, d]),
    front: polygon([a, b, raised(b), raised(a)]),
    side: polygon([b, c, raised(c), raised(b)]),
    top: polygon([raised(a), raised(b), raised(c), raised(d)]),
    marker: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 8]
  }
}

// Paint the rear protocol first, so front faces occlude it naturally.
const bars = computed(() => [...protocols].reverse().flatMap(protocol => buckets.value.map(bucket => prism(bucket, protocol))))
const floor = computed(() => ({
  surface: polygon([project(0, 0), project(1, 0), project(1, 1), project(0, 1)]),
  front: polygon([project(0, 0), project(1, 0)])
}))
const floorLines = computed(() => {
  const count = buckets.value.length
  if (!count) return []
  const divisions = Math.min(count, 12)
  const lines = Array.from({ length: divisions + 1 }, (_, index) => {
    const time = index / divisions
    return polygon([project(time, 0), project(time, 1)])
  })
  lines.push(polygon([project(0, 0.5), project(1, 0.5)]))
  return lines
})
const axisLabels = computed(() => {
  if (!buckets.value.length) return []
  const records = minuteRecords.value
  const start = records[0][0]
  const end = records.at(-1)[0]
  return [start, Math.floor((start + end) / 2 / minuteMs) * minuteMs, end]
    .map((value, index) => ({
      text: formatTimestamp(new Date(value).toISOString(), props.range === '24h' || props.range === '7d'),
      point: project(index / 2, 0),
      anchor: ['start', 'middle', 'end'][index]
    }))
})

function bucketLabel(bucket) {
  if (!bucket) return '尚无记录'
  const start = formatTimestamp(new Date(bucket.from).toISOString(), true)
  const last = bucket.to - minuteMs
  return last === bucket.from ? start : `${start} – ${formatTimestamp(new Date(last).toISOString(), true)}`
}

function valueDescription(bucket, key) {
  if (!bucket) return '尚无记录'
  const value = bucket[key]
  if (!value.recordedMinutes) return `缺口 ${bucket.expectedMinutes} 分钟，无有效采样`
  const gap = bucket.expectedMinutes - value.recordedMinutes
  return `${formatCount(value.bytes)} B，已记录 ${value.recordedMinutes} 分钟${gap ? `，缺口 ${gap} 分钟` : ''}`
}

const chartDescription = computed(() => `从左前方斜视，时间轴向右下方延伸；前排 Reality，后排 Hysteria2，来自同一组分钟历史。每组最多 ${intervalMinutes.value} 分钟，柱高是该组完整采样的上行与下行字节之和，统一按 ${formatCount(maximum.value)} B 上限缩放。缺失分钟不补零；空心框表示没有有效采样，框高不代表流量。带斜线的柱仅含部分已记录数据。方向键选择相邻时间，Home 和 End 跳到首尾。`)

function select(index) {
  const bounded = Math.max(0, Math.min(buckets.value.length - 1, Number(index)))
  const bucket = buckets.value[bounded]
  if (bucket) selectedMinute.value = bucket.from
}

function handleKey(event) {
  const next = { ArrowLeft: selectedIndex.value - 1, ArrowRight: selectedIndex.value + 1, Home: 0, End: buckets.value.length - 1 }[event.key]
  if (next === undefined) return
  event.preventDefault()
  select(next)
}

onMounted(() => {
  const update = () => {
    const width = chartRoot.value?.clientWidth
    // A hidden traffic view keeps its chart mounted; preserve the last visible grouping.
    if (width > 0) measuredWidth.value = Math.max(180, Math.round(width))
  }
  update()
  resizeObserver = new ResizeObserver(update)
  resizeObserver.observe(chartRoot.value)
})
onBeforeUnmount(() => resizeObserver?.disconnect())
</script>

<template>
  <div ref="chartRoot" class="isometric-chart" data-testid="isometric-traffic-chart">
    <div class="isometric-caption">
      <span>每组最多 {{ intervalMinutes }} 分钟 · 完整采样上行 + 下行合计</span>
      <span>柱高上限 <strong>{{ formatBytes(maximum) }}</strong></span>
    </div>

    <svg
      :viewBox="`0 0 ${canvasWidth} ${canvasHeight}`"
      class="isometric-canvas"
      role="img"
      tabindex="0"
      aria-labelledby="isometric-history-title"
      aria-describedby="isometric-history-description"
      @keydown="handleKey"
    >
      <title id="isometric-history-title">协议流量立体图</title>
      <desc id="isometric-history-description">{{ chartDescription }}</desc>
      <g aria-hidden="true">
        <polygon :points="floor.surface" class="plot-floor" />
        <polyline v-for="(line, index) in floorLines" :key="`floor-${index}`" :points="line" class="isometric-grid" />
        <g
          v-for="bar in bars"
          :key="bar.key"
          class="isometric-bar"
          :class="[bar.protocol, { 'is-missing': bar.missing, 'is-partial': bar.partial, 'is-zero': bar.zero, 'is-selected': bar.index === selectedIndex }]"
          :data-index="bar.index"
          :data-protocol="bar.protocol"
          :data-bytes="buckets[bar.index][bar.protocol].recordedMinutes ? buckets[bar.index][bar.protocol].bytes.toString() : ''"
          :data-height="bar.missing ? '' : bar.height.toFixed(4)"
          @pointerenter="select(bar.index)"
          @click="select(bar.index)"
        >
          <g class="bar-shape" :style="{ animationDelay: `${Math.min(bar.index * 7, 210)}ms` }">
            <polygon v-if="bar.zero" :points="bar.footprint" class="bar-zero" />
            <template v-else>
              <polygon :points="bar.front" class="bar-front" />
              <polygon :points="bar.side" class="bar-side" />
              <polygon :points="bar.top" class="bar-top" />
            </template>
          </g>
          <path v-if="bar.partial && !bar.missing" :d="`M ${bar.marker[0] - 2} ${bar.marker[1] + 2} l 4 -5 m 1 5 l 4 -5`" class="bar-partial-mark" />
          <polygon :points="bar.footprint" class="bar-hit-area" />
        </g>
        <polyline :points="floor.front" class="plot-front-edge" />
        <g class="isometric-time-axis">
          <text v-for="(label, index) in axisLabels" :key="index" :x="label.point[0]" :y="label.point[1] + 23" :text-anchor="label.anchor" :class="{ 'middle-tick': index === 1 }">{{ label.text }}</text>
        </g>
      </g>
    </svg>

    <div class="isometric-key">
      <span><i class="protocol-key reality-key" aria-hidden="true"></i>Reality · 前排</span>
      <span><i class="protocol-key hysteria2-key" aria-hidden="true"></i>Hysteria2 · 后排</span>
      <span><i class="missing-key" aria-hidden="true"></i>空心框为缺口，框高不表示流量</span>
      <span>斜线标记为部分缺口</span>
    </div>

    <div v-if="selected" class="isometric-inspector">
      <div class="inspector-controls">
        <button type="button" class="time-step" aria-label="上一个时间段" :disabled="selectedIndex === 0" @click="select(selectedIndex - 1)"><ChevronLeft :size="15" aria-hidden="true" /></button>
        <span class="selected-time">{{ bucketLabel(selected) }}</span>
        <button type="button" class="time-step" aria-label="下一个时间段" :disabled="selectedIndex === buckets.length - 1" @click="select(selectedIndex + 1)"><ChevronRight :size="15" aria-hidden="true" /></button>
      </div>
      <div class="selected-readout" aria-live="polite" aria-atomic="true" data-testid="isometric-traffic-readout">
        <div v-for="protocol in protocols" :key="protocol.key" class="readout-protocol">
          <span>{{ protocol.name }}</span>
          <strong>{{ selected[protocol.key].recordedMinutes ? formatBytes(selected[protocol.key].bytes) : '—' }}</strong>
          <small>{{ valueDescription(selected, protocol.key) }}</small>
        </div>
      </div>
      <p class="aggregation-note">柱高为该组已记录载荷，不是每分钟平均值。缺口分钟不参与合计；最后一组可能不足 {{ intervalMinutes }} 分钟。悬停、点按或用左右方向键查看。</p>
    </div>
  </div>
</template>

<style scoped>
.isometric-chart { min-width: 0; }
.isometric-caption { display: flex; justify-content: space-between; gap: 0.5rem 1rem; flex-wrap: wrap; color: var(--muted-foreground); font-size: 0.75rem; }
.isometric-caption strong { color: var(--foreground); font-family: var(--font-mono); font-weight: 500; }
.isometric-canvas { display: block; width: 100%; height: auto; border-radius: 10px; outline-offset: -2px; overflow: visible; }
.isometric-canvas:focus:not(:focus-visible) { outline: none; }
.plot-floor { fill: color-mix(in srgb, var(--chart-1) 3%, var(--paper-sunk)); stroke: color-mix(in srgb, var(--ink-faint) 38%, transparent); stroke-width: 1; vector-effect: non-scaling-stroke; }
.isometric-grid { fill: none; stroke: var(--rule); stroke-width: 0.65; vector-effect: non-scaling-stroke; }
.plot-front-edge { fill: none; stroke: color-mix(in srgb, var(--ink-faint) 45%, transparent); stroke-width: 1; vector-effect: non-scaling-stroke; }
.isometric-bar { --bar-color: var(--chart-1); cursor: pointer; }
.isometric-bar.hysteria2 { --bar-color: var(--chart-2); }
.bar-shape { transform-box: fill-box; transform-origin: center bottom; animation: column-arrive 460ms cubic-bezier(.2, .8, .25, 1) backwards; }
.bar-shape polygon { stroke: color-mix(in srgb, var(--bar-color) 55%, var(--foreground)); stroke-width: 0.45; vector-effect: non-scaling-stroke; transition: fill 150ms ease, stroke 150ms ease; }
.bar-front { fill: color-mix(in srgb, var(--bar-color) 68%, var(--paper)); }
.bar-side { fill: color-mix(in srgb, var(--bar-color) 42%, var(--paper)); }
.bar-top, .bar-zero { fill: color-mix(in srgb, var(--bar-color) 92%, var(--foreground)); }
.is-selected .bar-front { fill: var(--bar-color); }
.is-selected .bar-side { fill: color-mix(in srgb, var(--bar-color) 70%, var(--paper)); }
.is-selected .bar-top, .is-selected .bar-zero { fill: color-mix(in srgb, var(--bar-color) 70%, var(--foreground)); }
.is-selected .bar-shape polygon { stroke: var(--foreground); stroke-width: 1; }
.is-missing .bar-shape polygon { fill: transparent; stroke: var(--muted-foreground); stroke-width: 0.8; stroke-dasharray: 2 2; }
.is-missing.is-selected .bar-shape polygon { stroke: var(--foreground); stroke-width: 1; }
.bar-partial-mark { stroke: var(--muted-foreground); stroke-width: 1; fill: none; }
.bar-hit-area { fill: transparent; stroke: none; pointer-events: all; }
.isometric-time-axis { fill: var(--muted-foreground); font-family: var(--font-mono); font-size: 12px; }
.isometric-key { display: flex; flex-wrap: wrap; gap: 0.45rem 1.25rem; color: var(--muted-foreground); font-size: 0.75rem; }
.isometric-key > span { display: inline-flex; align-items: center; gap: 0.35rem; }
.protocol-key, .missing-key { display: inline-block; width: 9px; height: 9px; flex-shrink: 0; border-radius: 2px; }
.reality-key { background: var(--chart-1); }
.hysteria2-key { background: var(--chart-2); }
.missing-key { border: 1px dashed var(--muted-foreground); }
.isometric-inspector { padding-top: 1rem; margin-top: 1rem; border-top: 1px solid var(--surface-border, var(--border)); }
.inspector-controls { display: flex; align-items: center; gap: 0.65rem; margin-bottom: 0.75rem; }
.time-step { display: grid; place-items: center; flex: 0 0 auto; width: 30px; height: 30px; color: var(--foreground); background: var(--control-bg, var(--muted)); border: 1px solid var(--surface-border, var(--border)); border-radius: 7px; transition: background-color 150ms ease; }
.time-step:hover:not(:disabled) { background: var(--accent); }
.time-step:disabled { opacity: 0.35; }
.selected-time { flex: 1; color: var(--foreground); font-family: var(--font-mono); font-size: 0.8125rem; text-align: center; }
.selected-readout { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem 1.5rem; }
.readout-protocol { display: grid; gap: 0.2rem; min-width: 0; }
.readout-protocol > span { color: var(--muted-foreground); font-size: 0.75rem; }
.readout-protocol > strong { color: var(--foreground); font-family: var(--font-pixel, var(--font-mono)); font-size: 1.15rem; font-weight: 500; }
.readout-protocol > small { color: var(--muted-foreground); font-family: var(--font-mono); font-size: 0.75rem; line-height: 1.55; overflow-wrap: anywhere; }
.aggregation-note { margin: 0.8rem 0 0; color: var(--muted-foreground); font-size: 0.75rem; line-height: 1.6; }
@keyframes column-arrive { from { opacity: 0.25; transform: scaleY(.15); } to { opacity: 1; transform: scaleY(1); } }
@media (max-width: 620px) { .isometric-caption { gap: 0.35rem; } .selected-time { font-size: 0.75rem; } .time-step { width: 36px; height: 36px; } }
@media (max-width: 390px) { .isometric-time-axis .middle-tick { display: none; } .selected-readout { grid-template-columns: 1fr; } .selected-time { max-width: 100%; overflow-wrap: anywhere; } }
@media (prefers-reduced-motion: reduce) { .bar-shape { animation: none; } .bar-shape polygon, .time-step { transition: none; } }
</style>
