<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { cabinet, padlock, plot, relay, router } from '@lucasmarkes/hairline'
import { cn } from '@/lib/utils'

const figures = { cabinet, padlock, relay, plot, router }

const props = defineProps({
  name: {
    type: String,
    default: undefined,
    validator: value => value === undefined || ['cabinet', 'padlock', 'relay', 'plot', 'router'].includes(value)
  },
  figure: {
    type: String,
    default: undefined,
    validator: value => value === undefined || ['cabinet', 'padlock', 'relay', 'plot', 'router'].includes(value)
  },
  play: { type: Boolean, default: false },
  intensity: { type: Number, default: 0.5 },
  theme: {
    type: String,
    default: 'auto',
    validator: value => ['auto', 'light', 'dark'].includes(value)
  },
  label: { type: String, default: undefined },
  class: { type: [String, Array, Object], default: undefined }
})

const host = ref(null)
const reducedMotion = ref(false)
let instance = null
let motionQuery = null

function syncMotionPreference() {
  reducedMotion.value = motionQuery?.matches || false
}

function selectedFigure() {
  return props.figure || props.name
}

function options() {
  return {
    play: props.play && !reducedMotion.value,
    intensity: props.intensity,
    theme: props.theme,
    label: props.label
  }
}

function destroyFigure() {
  instance?.destroy()
  instance = null
}

function mountFigure() {
  destroyFigure()
  const createFigure = figures[selectedFigure()]
  if (host.value && createFigure) instance = createFigure(host.value, options())
}

watch(() => [props.figure, props.name], mountFigure, { flush: 'post' })
watch(
  () => [props.play, props.intensity, props.theme, props.label, reducedMotion.value],
  () => instance?.update(options()),
  { flush: 'post' }
)

onMounted(() => {
  motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  syncMotionPreference()
  motionQuery.addEventListener('change', syncMotionPreference)
  mountFigure()
})
onBeforeUnmount(() => {
  motionQuery?.removeEventListener('change', syncMotionPreference)
  destroyFigure()
})
</script>

<template>
  <div ref="host" :class="cn('hairline-figure', props.class)" :data-reduced-motion="reducedMotion || undefined"></div>
</template>

<style scoped>
.hairline-figure {
  width: 100%;
  min-width: 0;
  aspect-ratio: 5 / 4;
}
.hairline-figure[data-reduced-motion] { pointer-events: none; }
</style>
