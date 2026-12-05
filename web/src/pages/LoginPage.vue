<script setup>
import { computed } from 'vue'
import { ArrowRight, LockKeyhole, ShieldCheck } from '@lucide/vue'
import { Input } from '@/components/ui/input'
import WindowLights from '@/components/WindowLights.vue'

const props = defineProps({
  password: { type: String, default: '' },
  error: { type: String, default: '' },
  busy: { type: Boolean, default: false }
})
const emit = defineEmits(['update:password', 'submit'])
const passwordModel = computed({
  get: () => props.password,
  set: value => emit('update:password', value)
})
</script>

<template>
  <main id="main-content" class="login-page" tabindex="-1">
    <div class="login-center">
      <section class="login-group" aria-labelledby="login-heading">
        <div class="login-window-head"><WindowLights /><span class="mono">hy2panel</span><span class="window-context">安全登录</span></div>
        <div class="login-title">
          <h1 id="login-heading">登录 hy2panel</h1>
          <p>一台 VPS · 两条线路 · 一个管理员</p>
        </div>
        <div class="login-content">
          <p class="login-description">输入管理员密码，访问这台 VPS 的管理面板。</p>
          <form class="login-form" :aria-busy="busy" @submit.prevent="emit('submit')">
            <label for="admin-password">管理员密码</label>
            <div class="password-field">
              <LockKeyhole :size="16" aria-hidden="true" />
              <Input
                id="admin-password"
                v-model="passwordModel"
                class="login-input"
                type="password"
                autocomplete="current-password"
                placeholder="输入管理员密码"
                :aria-invalid="Boolean(error)"
                :aria-describedby="error ? 'login-error' : 'password-note'"
                :disabled="busy"
                required
                autofocus
              />
            </div>
            <p v-if="error" id="login-error" class="login-error" role="alert" aria-live="assertive">{{ error }}</p>
            <button type="submit" class="login-submit" :disabled="busy"><span>{{ busy ? '正在验证' : '登录面板' }}</span><ArrowRight v-if="!busy" :size="15" aria-hidden="true" /></button>
          </form>
          <div id="password-note" class="password-note">
            <span>初始密码位于服务器</span>
            <code>/root/hy2panel-credentials</code>
          </div>
          <dl class="login-security">
            <div><dt>会话保护</dt><dd>HttpOnly · SameSite Strict</dd></div>
            <div><dt>登录限流</dt><dd>同一来源 5 分钟内最多 5 次失败</dd></div>
          </dl>
        </div>
        <p class="login-boundary"><ShieldCheck :size="14" aria-hidden="true" /><span>管理入口仅供服务器所有者使用</span></p>
      </section>
    </div>
  </main>
</template>

<style scoped>
.login-page { min-height: 100svh; display: flex; flex-direction: column; padding: 0 32px; color: var(--ink); background: transparent; }
.login-page:focus { outline: none; }
.login-center { flex: 1; width: 100%; display: flex; justify-content: center; align-items: center; padding: 32px 0; }
.login-group { width: 100%; max-width: 480px; padding: 8px; border: 1px solid var(--panel-border, var(--rule)); border-radius: 20px; background: var(--panel-bg, var(--paper-sunk)); box-shadow: var(--shadow-float); backdrop-filter: blur(var(--glass-blur, 20px)); -webkit-backdrop-filter: blur(var(--glass-blur, 20px)); }
.login-window-head { display: flex; align-items: center; gap: 18px; min-height: 38px; padding: 0 14px 8px; border-bottom: 1px solid var(--rule-soft); color: var(--ink-soft); font-size: 12px; }
.window-context { margin-left: auto; font-size: 12px; }
.login-title { padding: 24px 24px 25px; }
.login-title h1 { font-size: 24px; line-height: 1.4; font-weight: 650; letter-spacing: -0.03em; }
.login-title p { margin: 8px 0 0; color: var(--ink-faint); font-size: 12px; line-height: 1.6; }
.login-content { border: 1px solid var(--surface-border, var(--rule)); border-radius: 16px; padding: 28px; background: var(--paper-raised); box-shadow: var(--surface-shadow); }
.login-description { margin: 0; color: var(--ink-soft); font-size: 13px; line-height: 1.8; }
.login-form { display: flex; flex-direction: column; gap: 9px; margin-top: 23px; }
.login-form label { color: var(--ink); font-size: 13px; font-weight: 600; }
.password-field { position: relative; }
.password-field > svg { position: absolute; left: 13px; top: 50%; transform: translateY(-50%); color: var(--ink-faint); pointer-events: none; }
.login-input { min-height: 43px; height: 43px; padding-left: 38px; border: 1px solid var(--input); border-radius: 8px; color: var(--ink); background: var(--control-bg, var(--paper-sunk)); font-size: 13px; }
.login-input:focus-visible { border-color: var(--primary); outline: 2px solid var(--primary); outline-offset: 2px; box-shadow: none; }
.login-error { margin: 1px 0 0; padding: 10px 12px; border-radius: 8px; background: var(--stamp-wash); color: var(--stamp); font-size: 12px; line-height: 1.7; }
.login-submit { display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 7px; min-height: 41px; padding: 9px 14px; border-radius: 8px; background: var(--primary); color: var(--primary-foreground); font-size: 13px; font-weight: 500; transition: background-color 160ms ease; }
.login-submit:hover:not(:disabled) { background: var(--primary-hover, color-mix(in srgb, var(--primary) 88%, var(--ink))); }
.login-submit:disabled { background: var(--paper-sunk); color: var(--ink-faint); cursor: not-allowed; }
.password-note { display: grid; gap: 5px; margin-top: 23px; padding: 14px 16px; border: 1px solid var(--surface-border, var(--rule)); border-radius: 10px; background: var(--control-bg, var(--paper-sunk)); font-size: 12px; color: var(--ink-faint); line-height: 1.65; }
.password-note code { color: var(--ink); font-family: var(--font-mono); font-size: 12px; overflow-wrap: anywhere; }
.login-security { display: grid; gap: 10px; margin: 22px 0 0; padding-top: 20px; border-top: 1px solid var(--rule-soft); }
.login-security > div { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; font-size: 12px; }
.login-security dt { color: var(--ink-faint); flex-shrink: 0; }
.login-security dd { margin: 0; color: var(--ink-soft); text-align: right; }
.login-boundary { display: flex; align-items: center; justify-content: center; gap: 7px; margin: 0; padding: 15px 12px 8px; color: var(--ink-faint); font-size: 12px; line-height: 1.7; }
.login-boundary svg { flex-shrink: 0; }
@media (max-width: 540px) { .login-page { padding-inline: 16px; } .login-center { padding: 24px 0; } .login-title { padding: 20px 18px 22px; } .login-title h1 { font-size: 22px; } .login-content { padding: 24px 20px; } }
@media (max-width: 360px) { .login-page { padding-inline: 12px; } .login-group { padding: 6px; border-radius: 18px; } .login-title { padding-inline: 14px; } .login-content { padding: 22px 16px; border-radius: 15px; } .login-security > div { display: grid; gap: 4px; } .login-security dd { text-align: left; } .login-boundary { font-size: 12px; } }
</style>
