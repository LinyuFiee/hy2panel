<script setup>
import { ref } from 'vue'

const props = defineProps({
  src: { type: String, required: true },
  name: { type: String, required: true },
  protocol: { type: String, required: true },
  endpoint: { type: String, required: true },
  animate: { type: Boolean, default: true }
})

const emit = defineEmits(['ready'])
// Capture this receipt's choice so reporting readiness cannot cancel its animation.
const animateOnMount = props.animate
const ready = ref(false)
const imageFailed = ref(false)

function handleReady() {
  if (ready.value) return
  ready.value = true
  emit('ready')
}

function handleImageError() {
  imageFailed.value = true
  handleReady()
}
</script>

<template>
  <div class="ticket-print" :data-ready="ready" :data-animate="animateOnMount">
    <div class="ticket-printer" aria-hidden="true">
      <div class="printer-slot"></div>
    </div>
    <div class="ticket-feed">
      <article class="ticket-paper" aria-label="节点接入凭据">
        <header class="ticket-heading">
          <h3>节点接入凭据</h3>
          <p>{{ name }}</p>
        </header>
        <img
          v-if="!imageFailed"
          :src="src"
          :alt="`${name} 客户端二维码`"
          class="ticket-qr"
          width="320"
          height="320"
          @load="handleReady"
          @error="handleImageError"
        />
        <p v-else class="ticket-image-error" role="status">二维码加载失败，请复制下方链接导入。</p>
        <dl class="ticket-details">
          <div><dt>协议</dt><dd>{{ protocol }}</dd></div>
          <div><dt>地址</dt><dd class="ticket-address">{{ endpoint }}</dd></div>
        </dl>
        <p class="ticket-note">仅交给受信任的客户端</p>
      </article>
    </div>
  </div>
</template>

<style scoped>
.ticket-print {
  width: min(336px, 100%);
  padding-top: 2px;
}

.ticket-printer {
  position: relative;
  z-index: 1;
  height: 28px;
  padding: 11px 13px;
  border: 1px solid var(--panel-border);
  border-radius: 11px 11px 7px 7px;
  background: var(--window-head);
  box-shadow: 0 4px 9px -3px rgb(0 0 0 / 45%);
}

.printer-slot {
  height: 5px;
  border-radius: 3px;
  background: #101219;
  box-shadow: inset 0 2px 3px rgb(0 0 0 / 80%), 0 1px 0 rgb(255 255 255 / 14%);
}

.ticket-feed {
  overflow: hidden;
  margin: -7px 12px 0;
  padding-bottom: 12px;
}

.ticket-paper {
  position: relative;
  padding: 23px 20px 17px;
  background: #fff;
  color: #1d1d1f;
  transform: translateY(0);
}

.ticket-paper::after {
  content: '';
  position: absolute;
  inset: auto 0 -8px;
  height: 9px;
  background: #fff;
  clip-path: polygon(0 0, 100% 0, 100% 35%, 97.5% 100%, 95% 35%, 92.5% 100%, 90% 35%, 87.5% 100%, 85% 35%, 82.5% 100%, 80% 35%, 77.5% 100%, 75% 35%, 72.5% 100%, 70% 35%, 67.5% 100%, 65% 35%, 62.5% 100%, 60% 35%, 57.5% 100%, 55% 35%, 52.5% 100%, 50% 35%, 47.5% 100%, 45% 35%, 42.5% 100%, 40% 35%, 37.5% 100%, 35% 35%, 32.5% 100%, 30% 35%, 27.5% 100%, 25% 35%, 22.5% 100%, 20% 35%, 17.5% 100%, 15% 35%, 12.5% 100%, 10% 35%, 7.5% 100%, 5% 35%, 2.5% 100%, 0 35%);
}

.ticket-print[data-ready='false'] .ticket-paper {
  visibility: hidden;
}

.ticket-print[data-ready='true'][data-animate='true'] .ticket-paper {
  animation: ticket-feed 700ms cubic-bezier(0.2, 0.75, 0.25, 1) both;
}

.ticket-heading {
  padding-bottom: 12px;
  text-align: center;
}

.ticket-heading h3 {
  margin: 0;
  color: #1d1d1f;
  font-family: var(--font-pixel, var(--font-ui));
  font-size: 24px;
  font-weight: 400;
  font-synthesis: none;
  line-height: 1.5;
  letter-spacing: 0;
}

.ticket-heading p {
  margin: 3px 0 0;
  color: #48484d;
  font-size: 12px;
  line-height: 1.6;
  overflow-wrap: anywhere;
}

.ticket-qr {
  display: block;
  width: min(232px, 100%);
  height: auto;
  margin: 0 auto 14px;
  aspect-ratio: 1;
  background: #fff;
}

.ticket-details {
  display: grid;
  gap: 9px;
  margin: 0;
  padding-top: 14px;
  border-top: 1px dashed #b6b6bb;
  font-size: 12px;
  line-height: 1.6;
}

.ticket-details > div {
  display: grid;
  grid-template-columns: 30px minmax(0, 1fr);
  gap: 12px;
}

.ticket-details dt {
  color: #56565c;
}

.ticket-details dd {
  margin: 0;
  color: #1d1d1f;
  text-align: right;
  overflow-wrap: anywhere;
}

.ticket-address {
  font-family: var(--font-mono);
}

.ticket-note {
  margin: 15px 0 0;
  color: #56565c;
  font-size: 11px;
  line-height: 1.6;
  text-align: center;
}

.ticket-image-error {
  padding: 40px 0;
  color: #48484d;
  font-size: 12px;
  line-height: 1.7;
  text-align: center;
}

@keyframes ticket-feed {
  from { transform: translateY(calc(-100% - 12px)); }
  to { transform: translateY(0); }
}

@media (max-width: 380px) {
  .ticket-feed { margin-inline: 8px; }
  .ticket-paper { padding-inline: 16px; }
}

@media (prefers-reduced-motion: reduce) {
  .ticket-print[data-ready='true'] .ticket-paper {
    animation: none !important;
    transform: none;
  }
}
</style>
