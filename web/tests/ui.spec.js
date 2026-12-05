import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { copyFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { sumBytes } from '../src/utils.js'

const runtimeIssues = new WeakMap()
const expectedHttpFailures = new WeakMap()
const reviewDirectory = new URL('../../.impeccable/review/glass/states/', import.meta.url)

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  const issues = []
  runtimeIssues.set(page, issues)
  expectedHttpFailures.set(page, new Set())
  page.on('pageerror', error => issues.push(`pageerror: ${error.message}`))
  page.on('console', message => {
    if (message.type() === 'error' || message.type() === 'warning') {
      const expectedPaths = expectedHttpFailures.get(page)
      const location = message.location().url
      if (message.type() === 'error' && /Failed to load resource:.*503/.test(message.text()) && location && expectedPaths?.has(new URL(location).pathname)) return
      issues.push(`console.${message.type()}: ${message.text()}`)
    }
  })
})

test.afterEach(async ({ page }) => {
  expect(runtimeIssues.get(page) || []).toEqual([])
})

async function resetMock(page) {
  await page.request.get('/api/test/reset')
}

async function useSystemTheme(page) {
  await page.addInitScript(() => {
    if (localStorage.getItem('hy2panel-theme') === null) localStorage.setItem('hy2panel-theme', 'auto')
  })
}

async function openConsole(page, section = 'overview') {
  await resetMock(page)
  await useSystemTheme(page)
  await page.goto(`/#/${section}`)
  if (section === 'nodes') {
    await expect(page.getByRole('dialog', { name: '线路设置' })).toBeVisible()
    return
  }
  const titles = { overview: '设备接入', traffic: '流量观测', maintenance: '维护与诊断', settings: '设置' }
  await expect(page.getByRole('main').getByRole('heading', { level: 1, name: titles[section], exact: true })).toBeVisible()
  await expect(page.getByRole('banner').getByRole('heading')).toHaveCount(0)
}

async function showTrafficView(page, label) {
  const tab = page.getByRole('tablist', { name: '流量视图' }).getByRole('tab', { name: label, exact: true })
  await tab.click()
  await expect(tab).toHaveAttribute('aria-selected', 'true')
}

async function showSettingsView(page, label) {
  const tab = page.getByRole('tablist', { name: '设置分类' }).getByRole('tab', { name: label, exact: true })
  await tab.click()
  await expect(tab).toHaveAttribute('aria-selected', 'true')
}

async function openLogin(page) {
  await resetMock(page)
  await useSystemTheme(page)
  await page.route('**/api/state', route => route.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"请先登录"}' }), { times: 1 })
  await page.goto('/')
  await expect(page.getByRole('heading', { name: '登录 hy2panel' })).toBeVisible()
  runtimeIssues.get(page)?.splice(0)
}

async function expectNoHorizontalOverflow(page) {
  const dimensions = await page.evaluate(() => ({
    viewport: window.innerWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth
  }))
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1)
  expect(dimensions.body).toBeLessThanOrEqual(dimensions.viewport + 1)
}

async function expectNoSeriousA11yViolations(page) {
  await settleFiniteAnimations(page)
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.filter(item => ['critical', 'serious'].includes(item.impact))).toEqual([])
}

async function settleFiniteAnimations(page) {
  await page.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const animations = document.getAnimations().filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime))
    await Promise.all(animations.map(animation => animation.finished.catch(() => {})))
  })
}

async function saveReviewScreenshot(page, testInfo, name, { fullPage = true } = {}) {
  const namedTheme = name.match(/-(light|dark)$/)?.[1]
  if (namedTheme) await expect(page.locator('html')).toHaveCSS('color-scheme', namedTheme)
  await expect(page.locator('[data-sonner-toast]')).toHaveCount(0)
  await settleFiniteAnimations(page)
  const screenshotPath = testInfo.outputPath(`${name}.png`)
  await page.screenshot({ path: screenshotPath, fullPage, animations: 'disabled' })
  if (process.env.HY2_PRESERVE_REVIEW === '1') return
  await mkdir(reviewDirectory, { recursive: true })
  await copyFile(screenshotPath, fileURLToPath(new URL(`${name}.png`, reviewDirectory)))
}

async function saveMobileDrawerScreenshot(page, drawer, testInfo, name) {
  await expect(drawer).toBeVisible()
  await drawer.evaluate(async element => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const animations = element.getAnimations({ subtree: true }).filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime))
    await Promise.all(animations.map(animation => animation.finished.catch(() => {})))
  })
  const viewport = page.viewportSize()
  await expect.poll(async () => Math.abs((await drawer.boundingBox()).x)).toBeLessThanOrEqual(1)
  await expect.poll(async () => Math.abs((await drawer.boundingBox()).width - viewport.width)).toBeLessThanOrEqual(1)
  const close = drawer.getByRole('button', { name: '关闭线路设置' })
  await expect(close).toBeInViewport()
  const closeBox = await close.boundingBox()
  expect(closeBox.x).toBeGreaterThanOrEqual(0)
  expect(closeBox.x + closeBox.width).toBeLessThanOrEqual(viewport.width + 1)
  expect(closeBox.y).toBeGreaterThanOrEqual(0)
  expect(closeBox.y + closeBox.height).toBeLessThanOrEqual(viewport.height + 1)
  await saveReviewScreenshot(page, testInfo, name, { fullPage: false })
}

test('login cover states the security boundary and submits credentials', async ({ page }, testInfo) => {
  await openLogin(page)
  await expect(page.getByText('一台 VPS · 两条线路 · 一个管理员')).toBeVisible()
  await expect(page.getByText('/root/hy2panel-credentials')).toBeVisible()
  await expect(page.getByLabel('管理员密码')).toBeFocused()
  await page.screenshot({ path: testInfo.outputPath('login.png'), fullPage: true })
  await page.getByLabel('管理员密码').fill('mock-password')
  await page.getByRole('button', { name: '登录面板' }).click()
  await expect(page.getByRole('heading', { name: '设备接入' })).toBeVisible()
  await expectNoSeriousA11yViolations(page)
})

test('a new visitor starts in dark mode and saved preferences still follow the selected theme', async ({ page }, testInfo) => {
  await resetMock(page)
  await page.addInitScript(() => { window.__initialThemePreference = localStorage.getItem('hy2panel-theme') })
  await page.goto('/#/overview')
  await expect(page.getByRole('heading', { level: 1, name: '设备接入', exact: true })).toBeVisible()
  expect(await page.evaluate(() => window.__initialThemePreference)).toBeNull()
  await expect(page.locator('html')).toHaveAttribute('data-theme-preference', 'dark')
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#171c28')
  await expect(page.getByRole('button', { name: '深色', exact: true })).toHaveAttribute('data-state', 'on')
  await saveReviewScreenshot(page, testInfo, 'overview-first-visit-desktop-dark')

  await page.getByRole('button', { name: '跟随系统', exact: true }).click()
  await expect(page.getByRole('button', { name: '跟随系统', exact: true })).toHaveAttribute('data-state', 'on')
  expect(await page.evaluate(() => localStorage.getItem('hy2panel-theme'))).toBe('auto')
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#e8edf4')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#171c28')
  await page.reload()
  await expect(page.getByRole('button', { name: '跟随系统', exact: true })).toHaveAttribute('data-state', 'on')
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
  expect(await page.evaluate(() => localStorage.getItem('hy2panel-theme'))).toBe('auto')

  await page.getByRole('button', { name: '浅色', exact: true }).click()
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme-preference', 'light')
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#e8edf4')
  expect(await page.evaluate(() => localStorage.getItem('hy2panel-theme'))).toBe('light')
})

test('connection overview keeps HY2 checks separate from device connectivity', async ({ page }, testInfo) => {
  await openConsole(page)
  await expect(page.getByRole('button', { name: '创建并复制订阅' })).toBeEnabled()
  await expect(page.getByRole('heading', { name: 'HY2 服务端检查' })).toHaveCount(0)
  await expect(page.locator('[data-hairline], [data-figure="node-flow"]')).toHaveCount(0)
  await expect(page.locator('.lane').filter({ hasText: 'Reality' }).getByText('未测试')).toBeVisible()
  await page.getByRole('button', { name: '深色' }).click()
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#171c28')
  await expectNoSeriousA11yViolations(page)
  await page.screenshot({ path: testInfo.outputPath('overview.png'), fullPage: true })
  await page.getByRole('button', { name: '浅色' }).click()
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#e8edf4')
  await page.getByRole('button', { name: '诊断 HY2' }).click()
  await expect(page.getByRole('heading', { name: 'HY2 服务端检查' })).toBeVisible()
  await expect(page.getByText('HY2 域名解析到 203.0.113.24，与主机 IP 192.0.2.10 不匹配')).toBeVisible()
  await page.locator('.check-toggle').filter({ hasText: 'Hysteria2 监听' }).click()
  await expect(page.getByText('UDP 443 正在监听')).toBeVisible()
  await expect(page.getByText(/设备连接未测试|这里长期写「未测试」/).first()).toBeVisible()
})

test('disabled protocol reads as not enabled and status stays still under reduced motion', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  await page.route('**/api/state', async route => {
    const response = await route.fetch()
    const state = await response.json()
    state.config.hysteria2.enabled = false
    await route.fulfill({ response, json: state })
  })
  await openConsole(page)
  const hysteria = page.locator('.lane').filter({ hasText: 'Hysteria2' })
  await expect(hysteria.getByText('未启用')).toBeVisible()
  await expect(hysteria.locator('.server-state')).toHaveText('已停用')
  await expect(hysteria.locator('.server-state')).toHaveAttribute('data-tone', 'idle')
  const reality = page.locator('.lane').filter({ hasText: 'Reality' })
  const stamp = reality.locator('.stamp')
  await expect(stamp).toHaveCSS('animation-name', 'none')
  await expect(page.getByRole('button', { name: '检查这条线' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '创建并复制订阅' })).toBeEnabled()
  const edit = reality.getByRole('button', { name: '编辑参数' })
  await edit.click()
  const drawer = page.getByRole('dialog', { name: '线路设置', exact: true })
  await expect(drawer).toBeVisible()
  const durations = await drawer.evaluate(element => {
    const styles = getComputedStyle(element)
    const milliseconds = value => value.split(',').map(part => {
      const duration = part.trim()
      return Number.parseFloat(duration) * (duration.endsWith('ms') ? 1 : 1000)
    })
    return { animation: milliseconds(styles.animationDuration), transition: milliseconds(styles.transitionDuration) }
  })
  for (const duration of [...durations.animation, ...durations.transition]) expect(duration).toBeLessThanOrEqual(0.01)
  await expect(drawer.locator('#edit-reality-heading')).toBeFocused()
  await expect(drawer.locator('#edit-reality-heading')).toBeInViewport()
  await saveMobileDrawerScreenshot(page, drawer, testInfo, 'nodes-reduced-motion-mobile390')
  await drawer.evaluate(element => {
    window.__drawerClosingDurations = null
    const observer = new MutationObserver(() => {
      if (element.getAttribute('data-state') !== 'closed') return
      const styles = getComputedStyle(element)
      window.__drawerClosingDurations = [styles.animationDuration, styles.transitionDuration]
      observer.disconnect()
    })
    observer.observe(element, { attributes: true, attributeFilter: ['data-state'] })
  })
  await drawer.getByRole('button', { name: '关闭线路设置' }).click()
  await expect.poll(() => page.evaluate(() => window.__drawerClosingDurations)).not.toBeNull()
  const closingDurations = await page.evaluate(() => window.__drawerClosingDurations)
  for (const value of closingDurations) {
    for (const part of value.split(',')) {
      const duration = part.trim()
      expect(Number.parseFloat(duration) * (duration.endsWith('ms') ? 1 : 1000)).toBeLessThanOrEqual(0.01)
    }
  }
  await expect(drawer).toHaveCount(0)
  await expect(edit).toBeFocused()
})

test('host and enabled protocols distinguish unknown service states from stopped and failed', async ({ page }, testInfo) => {
  const cases = [
    { status: undefined, label: '状态未知', tone: 'idle' },
    { status: 'unknown', label: '状态未知', tone: 'idle' },
    { status: 'unavailable', label: '状态不可用', tone: 'idle' },
    { status: 'activating', label: '启动中', tone: 'idle' },
    { status: 'deactivating', label: '停止中', tone: 'idle' },
    { status: 'reloading', label: '重载中', tone: 'idle' },
    { status: 'inactive', label: '已停止', tone: 'bad' },
    { status: 'failed', label: '启动失败', tone: 'bad' },
    { status: 'active', label: '运行中', tone: 'ok' }
  ]
  let current = cases[0]
  for (const endpoint of ['**/api/state', '**/api/system/status']) {
    await page.route(endpoint, async route => {
      const response = await route.fetch()
      const data = await response.json()
      data.status = { ...data.status }
      if (current.status === undefined) delete data.status.sing_box
      else data.status.sing_box = current.status
      if (data.config) {
        data.config.reality.enabled = true
        data.config.hysteria2.enabled = true
      }
      await route.fulfill({ response, json: data })
    })
  }
  await page.emulateMedia({ colorScheme: 'light' })
  await useSystemTheme(page)
  await resetMock(page)
  for (const scenario of cases) {
    current = scenario
    const systemResponse = page.waitForResponse('**/api/system/status')
    if (scenario === cases[0]) await page.goto('/#/overview')
    else await page.reload()
    await systemResponse
    const host = page.getByRole('region', { name: '主机资源', exact: true }).locator('.service-state')
    await expect(host).toHaveText(`sing-box ${scenario.label}`)
    await expect(host).toHaveAttribute('data-tone', scenario.tone)
    const protocols = page.locator('.lane .server-state')
    await expect(protocols).toHaveCount(2)
    await expect(protocols).toHaveText(Array(2).fill(scenario.status === 'active' ? '已启用' : scenario.label))
    for (const protocol of await protocols.all()) await expect(protocol).toHaveAttribute('data-tone', scenario.tone)
    if (scenario.status === 'unknown') {
      await saveReviewScreenshot(page, testInfo, 'overview-unknown-desktop')
      await page.setViewportSize({ width: 390, height: 844 })
      await expectNoHorizontalOverflow(page)
      await expect(host).toHaveAttribute('data-tone', 'idle')
      await saveReviewScreenshot(page, testInfo, 'overview-unknown-mobile390')
      await page.setViewportSize({ width: 1440, height: 1000 })
    }
  }
})

test('subscription is opt-in, repeatable, rotatable and revocable', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async value => { window.__copiedSubscription = value } }
  }))
  await openConsole(page)
  const create = page.getByRole('button', { name: '创建并复制订阅' })
  const copy = page.getByRole('button', { name: '复制订阅', exact: true })
  await create.click()
  await expect.poll(() => page.evaluate(() => window.__copiedSubscription)).toContain('/api/sub/')
  const first = await page.evaluate(() => window.__copiedSubscription)
  await page.reload()
  await copy.click()
  await expect.poll(() => page.evaluate(() => window.__copiedSubscription)).toBe(first)
  await page.getByRole('button', { name: '订阅管理' }).click()
  await page.getByRole('button', { name: '重置地址' }).click()
  await page.getByRole('button', { name: '确认重置' }).click()
  await copy.click()
  await expect.poll(() => page.evaluate(() => window.__copiedSubscription)).not.toBe(first)
  await page.getByRole('button', { name: '撤销地址' }).click()
  await page.getByRole('button', { name: '确认撤销' }).click()
  await expect(create).toBeEnabled()
  await expect(page.getByText(first, { exact: true })).toHaveCount(0)
})

test('manual subscription copy is only visible while its dialog is open', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async () => { throw new Error('clipboard unavailable') } }
  }))
  await openConsole(page)
  await page.getByRole('button', { name: '创建并复制订阅' }).click()
  const dialog = page.getByRole('dialog', { name: '手动复制订阅' })
  await expect(dialog.getByRole('textbox', { name: '订阅地址' })).toHaveValue(/^https:\/\/panel\.example\.com:8443\/api\/sub\//)
  await dialog.getByRole('button', { name: '关闭' }).click()
  await expect(page.getByRole('textbox', { name: '订阅地址' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '复制订阅', exact: true })).toBeEnabled()
})

test('a changed node cannot keep a previous diagnostic report', async ({ page }) => {
  await openConsole(page)
  await page.getByRole('button', { name: '诊断 HY2' }).click()
  await expect(page.getByRole('heading', { name: 'HY2 服务端检查' })).toBeVisible()
  await page.request.post('/api/config', { data: { hysteria2: { port: 24443 } } })
  await expect(page.getByText('节点配置已更改，请重新诊断。')).toBeVisible({ timeout: 8000 })
  await expect(page.getByRole('heading', { name: 'HY2 服务端检查' })).toHaveCount(0)
  await page.getByRole('button', { name: '诊断 HY2' }).click()
  await page.locator('.check-toggle').filter({ hasText: 'Hysteria2 监听' }).click()
  await expect(page.getByText('UDP 24443 正在监听')).toBeVisible()
})

for (const width of [320, 390, 768, 1024, 1440]) {
  test(`overview actions fit at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 })
    await openConsole(page)
    const subscribe = page.getByRole('button', { name: '创建并复制订阅' })
    await subscribe.scrollIntoViewIfNeeded()
    await expect(subscribe).toBeInViewport()
    await expect(subscribe).toBeEnabled()
    const diagnosis = page.getByRole('button', { name: '诊断 HY2' })
    await diagnosis.scrollIntoViewIfNeeded()
    await expect(diagnosis).toBeInViewport()
    await expect(diagnosis).toBeEnabled()
    const lanes = await page.getByRole('region', { name: '接入线路', exact: true }).boundingBox()
    const subscription = await page.getByRole('region', { name: '客户端订阅', exact: true }).boundingBox()
    if (width > 700) {
      expect(subscription.x + subscription.width).toBeLessThanOrEqual(lanes.x)
      expect(Math.abs(subscription.y - lanes.y)).toBeLessThanOrEqual(1)
    } else {
      expect(subscription.y + subscription.height).toBeLessThanOrEqual(lanes.y)
      expect(Math.abs(subscription.x - lanes.x)).toBeLessThanOrEqual(1)
    }
    const resources = page.getByRole('region', { name: '主机资源', exact: true })
    for (const label of ['CPU', '内存', '磁盘', '负载', '运行时长']) {
      await expect(resources.getByText(label, { exact: true })).toBeVisible()
    }
    await expect(page.getByRole('navigation', { name: '工作模式' })).toBeVisible()
    await expectNoHorizontalOverflow(page)
    await saveReviewScreenshot(page, testInfo, `overview-${width}-light`)
  })
}

test('each node opens its own flat settings and on-demand credential dialog', async ({ page }, testInfo) => {
  await openConsole(page, 'nodes')
  await expect(page.getByText('节点公网地址', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: '🇺🇸 US-Reality' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '🇺🇸 US-Hysteria2' })).toHaveCount(0)
  await expect(page.getByLabel('UDP 端口')).toHaveCount(0)
  await expect(page.locator('.drawer-figure, .address-group, .protocol-grid, .group-card')).toHaveCount(0)
  await expect(page.getByText('保存后校验并重启节点，失败时自动恢复上一版配置。')).toHaveCount(0)
  const drawer = page.getByRole('dialog', { name: '线路设置', exact: true })
  expect((await drawer.locator('.drawer-head').boundingBox()).height).toBeLessThanOrEqual(70)
  await expect(drawer).not.toHaveAttribute('aria-describedby')
  await page.getByRole('button', { name: /高级密钥与身份/ }).click()
  await expect(page.getByRole('textbox', { name: 'Reality 私钥' })).toHaveAttribute('type', 'password')
  await expect(page.getByLabel('UUID')).toBeVisible()
  await page.getByRole('button', { name: /打开 .*Reality.*客户端凭据/ }).click()
  await expect(page.getByRole('dialog', { name: /客户端凭据/ })).toBeVisible()
  await expect(page.getByLabel(/Reality.*客户端链接/)).toHaveValue(/^vless:\/\//)
  await expect(page.getByRole('img', { name: /Reality.*二维码/ })).toBeVisible()
  await page.getByRole('button', { name: '复制链接' }).click()
  await expect(page.getByRole('button', { name: '已复制' })).toBeVisible()
  await page.getByRole('dialog', { name: /客户端凭据/ }).getByRole('button', { name: '关闭', exact: true }).first().click()
  await expectNoSeriousA11yViolations(page)
  await saveReviewScreenshot(page, testInfo, 'nodes-desktop-light')
  await page.getByRole('button', { name: '关闭线路设置' }).click()
  await page.locator('.lane').filter({ hasText: 'Hysteria2' }).getByRole('button', { name: '编辑参数' }).click()
  await expect(page.getByRole('heading', { name: '🇺🇸 US-Hysteria2' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '🇺🇸 US-Reality' })).toHaveCount(0)
  await expect(page.getByLabel('节点公网地址')).toHaveCount(0)
  await expect(page.getByLabel('TCP 端口')).toHaveCount(0)
  await expect(page.getByLabel('UDP 端口')).toBeVisible()
  await expectNoSeriousA11yViolations(page)
  await saveReviewScreenshot(page, testInfo, 'nodes-hysteria2-desktop-light')
})

test('Escape closes node credentials without closing the settings drawer', async ({ page }) => {
  await openConsole(page)
  await page.getByRole('button', { name: '编辑参数' }).first().click()
  const drawer = page.getByRole('dialog', { name: '线路设置', exact: true })
  const credentialsButton = drawer.getByRole('button', { name: /打开 .*Reality.*客户端凭据/ })
  await credentialsButton.click()
  const credentials = page.getByRole('dialog', { name: /客户端凭据/ })
  await expect(credentials).toBeVisible()
  await expect(credentials.getByRole('img', { name: /Reality.*二维码/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(credentials).toHaveCount(0)
  await expect(drawer).toBeVisible()
  await expect(page).toHaveURL(/#\/nodes$/)
  await expect(credentialsButton).toBeFocused()
})

test('node settings trap keyboard focus and return it to the edit action', async ({ page }) => {
  await openConsole(page)
  const edit = page.getByRole('button', { name: '编辑参数' }).first()
  await edit.click()
  const drawer = page.getByRole('dialog', { name: '线路设置', exact: true })
  await expect(drawer).toBeVisible()
  const focusable = drawer.locator('button:not([disabled]):visible, input:not([disabled]):visible, select:not([disabled]):visible, textarea:not([disabled]):visible, a[href]:visible, [tabindex="0"]:visible')
  const first = focusable.first()
  const last = focusable.last()
  await first.focus()
  await page.keyboard.press('Shift+Tab')
  await expect(last).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(first).toBeFocused()
  await page.keyboard.press('Tab')
  expect(await drawer.evaluate(element => element.contains(document.activeElement))).toBe(true)
  await drawer.getByRole('button', { name: '关闭线路设置' }).click()
  await expect(drawer).toHaveCount(0)
  await expect(page).toHaveURL(/#\/overview$/)
  await expect(edit).toBeFocused()
})

test('mobile Hysteria2 edit opens and focuses its own protocol fields', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openConsole(page)
  const edit = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Hysteria2', exact: true }) }).getByRole('button', { name: '编辑参数' })
  await edit.click()
  const drawer = page.getByRole('dialog', { name: '线路设置', exact: true })
  const heading = drawer.locator('#edit-hysteria2-heading')
  await expect(drawer).toBeVisible()
  await expect(heading).toBeFocused()
  await expect(heading).toBeInViewport()
  await expect(drawer.getByRole('spinbutton', { name: 'UDP 端口' })).toBeInViewport()
  await expectNoHorizontalOverflow(page)
  await saveMobileDrawerScreenshot(page, drawer, testInfo, 'nodes-hysteria2-mobile-390')
  await drawer.getByRole('button', { name: '关闭线路设置' }).click()
  await expect(edit).toBeFocused()
})

test('mobile node fields scroll above the save area and secret toggles stay inside the input', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 })
  await openConsole(page)
  await page.locator('.lane').filter({ hasText: 'Hysteria2' }).getByRole('button', { name: '编辑参数' }).click()
  const drawer = page.getByRole('dialog', { name: '线路设置', exact: true })
  await drawer.getByRole('button', { name: /高级认证与带宽/ }).click()
  const secret = drawer.getByRole('button', { name: '显示 Hysteria2 连接密码', exact: true })
  await secret.scrollIntoViewIfNeeded()
  await expect(secret).toHaveCSS('font-size', '0px')
  const input = await drawer.getByLabel('连接密码', { exact: true }).boundingBox()
  const toggle = await secret.boundingBox()
  expect(toggle.x).toBeGreaterThanOrEqual(input.x)
  expect(toggle.x + toggle.width).toBeLessThanOrEqual(input.x + input.width)
  await secret.click()
  await expect(drawer.getByLabel('连接密码', { exact: true })).toHaveAttribute('type', 'text')
  const credentials = drawer.getByRole('button', { name: /打开 .*Hysteria2.*客户端凭据/ })
  await credentials.scrollIntoViewIfNeeded()
  const credentialsBox = await credentials.boundingBox()
  const saveBox = await drawer.getByRole('region', { name: '保存节点配置', exact: true }).boundingBox()
  expect(credentialsBox.y + credentialsBox.height).toBeLessThanOrEqual(saveBox.y)
  await expect(credentials).toBeInViewport({ ratio: 1 })
  await expect(drawer.getByRole('button', { name: '保存并应用' })).toBeInViewport({ ratio: 1 })
  await credentials.click()
  await expect(page.getByRole('dialog', { name: /Hysteria2.*客户端凭据/ })).toBeVisible()
})

test('traffic workspace keeps protocol gaps and speedtest states', async ({ page }, testInfo) => {
  await openConsole(page, 'traffic')
  await expect(page.getByRole('heading', { name: '协议流量趋势' })).toBeVisible()
  await expect(page.getByTestId('protocol-traffic-chart')).toBeVisible()
  await expect(page.locator('.protocol-gap')).toHaveCount(2)
  await page.getByRole('button', { name: '6 小时' }).click()
  await expect(page.getByRole('button', { name: '6 小时' })).toHaveAttribute('data-state', 'on')
  await showTrafficView(page, '明细与测速')
  await expect(page.locator('.ledger-table').getByText('Reality', { exact: true })).toBeVisible()
  await expect(page.locator('.ledger-table .is-unattributed')).toContainText('2.7%')
  const shares = await page.locator('.ledger-table tbody tr:not(.is-total) td:last-child').allTextContents()
  expect(shares.reduce((total, share) => total + Number.parseFloat(share), 0)).toBeCloseTo(100, 1)
  await page.getByRole('button', { name: '开始测速' }).click()
  await expect(page.getByText('正在测量服务器链路')).toBeVisible()
  await expect(page.getByRole('button', { name: '开始测速' })).toBeEnabled({ timeout: 10000 })
  await showTrafficView(page, '流量趋势')
  await expect(page.getByRole('button', { name: '6 小时' })).toHaveAttribute('data-state', 'on')
  await page.screenshot({ path: testInfo.outputPath('traffic.png'), fullPage: true })
})

test('traffic internal tabs keep chart range, mode and selected minute through keyboard navigation', async ({ page }) => {
  const start = Date.parse('2026-11-16T10:00:00Z')
  const points = Array.from({ length: 12 }, (_, index) => ({
    minute: new Date(start + index * 60000).toISOString(),
    gap: false,
    traffic: {
      reality: { upload: String(index + 1), download: String(index + 10) },
      hysteria2: { upload: String(index + 2), download: String(index + 20) }
    }
  }))
  await page.route('**/api/traffic/history?*', route => route.fulfill({ json: {
    available: true, range: new URL(route.request().url()).searchParams.get('range'), points
  } }))
  await openConsole(page, 'traffic')
  const tabs = page.getByRole('tablist', { name: '流量视图' })
  const trend = tabs.getByRole('tab', { name: '流量趋势', exact: true })
  const details = tabs.getByRole('tab', { name: '明细与测速', exact: true })
  await expect(trend).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('tabpanel', { name: '流量趋势', exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: '协议流量明细', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '开始测速', exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: '6 小时', exact: true }).click()
  await expect(page.getByRole('button', { name: '6 小时', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: '立体', exact: true }).click()
  const chart = page.getByTestId('isometric-traffic-chart')
  const readout = chart.getByTestId('isometric-traffic-readout')
  await chart.getByRole('img', { name: '协议流量立体图', exact: true }).focus()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await expect(readout).toContainText('13 B，已记录 1 分钟')
  const selected = await readout.innerText()

  await trend.focus()
  await page.keyboard.press('ArrowRight')
  await expect(details).toBeFocused()
  await expect(details).toHaveCSS('outline-style', 'solid')
  await expect(details).toHaveCSS('outline-width', '2px')
  await expect(details).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('tabpanel', { name: '明细与测速', exact: true })).toBeVisible()
  await expect(chart).toBeHidden()
  await expect(page.getByRole('complementary', { name: '当前速率' })).toHaveCount(0)
  for (const name of ['协议流量明细', '供应商套餐', '主机网络', 'VPS 到测速站']) {
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
  }
  await expect(page).toHaveURL(/#\/traffic$/)

  await page.keyboard.press('ArrowLeft')
  await expect(trend).toBeFocused()
  await expect(trend).toHaveAttribute('aria-selected', 'true')
  await expect(chart).toBeVisible()
  await expect(page.getByRole('button', { name: '6 小时', exact: true })).toHaveAttribute('data-state', 'on')
  await expect(page.getByRole('button', { name: '立体', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(readout).toHaveText(selected, { useInnerText: true })
  await expect(page.getByRole('heading', { name: '协议流量明细', exact: true })).toHaveCount(0)
})

test('traffic speedtest keeps starting and completes while the trend view is open', async ({ page }) => {
  let speedtest = { running: false }
  let releaseStart
  let startRequested
  let requests = 0
  const startGate = new Promise(resolve => { releaseStart = resolve })
  const startSeen = new Promise(resolve => { startRequested = resolve })
  for (const endpoint of ['**/api/state', '**/api/system/status']) {
    await page.route(endpoint, async route => {
      const response = await route.fetch()
      await route.fulfill({ response, json: { ...await response.json(), speedtest } })
    })
  }
  await page.route('**/api/speedtest', async route => {
    requests += 1
    startRequested()
    await startGate
    speedtest = { running: true, live: { download_mbps: 512.4, upload_mbps: 128.2 } }
    await route.fulfill({ json: speedtest })
  })
  try {
    await openConsole(page, 'traffic')
    await showTrafficView(page, '明细与测速')
    await page.getByRole('button', { name: '开始测速', exact: true }).click()
    await startSeen
    await expect(page.getByRole('button', { name: '正在启动…', exact: true })).toBeDisabled()
    await showTrafficView(page, '流量趋势')
    const started = page.waitForResponse('**/api/speedtest')
    releaseStart()
    await started
    await showTrafficView(page, '明细与测速')
    await expect(page.getByText('正在测量服务器链路', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: '测速进行中…', exact: true })).toBeDisabled()

    await showTrafficView(page, '流量趋势')
    speedtest = {
      running: false,
      result: {
        timestamp: '2026-11-16T10:00:00Z', server_name: 'Completed test station',
        download_mbps: 456.7, upload_mbps: 123.4, ping: 21.5, jitter: 1.2,
        bytes_received: 1000000, bytes_sent: 500000
      }
    }
    const completed = page.waitForResponse('**/api/system/status')
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
    await completed
    await showTrafficView(page, '明细与测速')
    const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'VPS 到测速站' }) })
    await expect(card.getByText('已完成', { exact: true })).toBeVisible()
    await expect(card).toContainText('Completed test station')
    await expect(card).toContainText('456.7')
    await expect(card.getByRole('button', { name: '开始测速', exact: true })).toBeEnabled()
    expect(requests).toBe(1)
  } finally {
    releaseStart()
  }
})

test('traffic retains large byte counters without losing integer precision', async ({ page }) => {
  const hugeUpload = '9007199254740993'
  expect(sumBytes(hugeUpload, '1')).toBe(9007199254740994n)
  await page.route('**/api/traffic/live', async route => {
    const response = await route.fetch()
    const data = await response.json()
    data.traffic.reality.upload = hugeUpload
    data.total = Object.fromEntries(['upload', 'download'].map(direction => [direction,
      Object.values(data.traffic).reduce((total, counter) => total + BigInt(counter[direction]), 0n).toString()
    ]))
    const total = BigInt(data.total.upload) + BigInt(data.total.download)
    const unknown = BigInt(data.traffic.unattributed.upload) + BigInt(data.traffic.unattributed.download)
    data.attribution_coverage = Number(total - unknown) / Number(total)
    await route.fulfill({ response, json: data })
  })
  await openConsole(page, 'traffic')
  await showTrafficView(page, '明细与测速')
  const ledger = page.locator('.ledger-table')
  await expect(ledger.locator('tbody tr').filter({ hasText: 'Reality' })).toContainText('8.0 PB')
  await expect(ledger.locator('.is-total')).toContainText('8.0 PB')
  await expect(ledger.locator('.is-unattributed')).toContainText('0.0%')
  await expectNoHorizontalOverflow(page)
})

test('traffic loading waits for samples without reporting a fault or inventing zero rates', async ({ page }, testInfo) => {
  let releaseLive
  let releaseHistory
  let liveRequested
  let historyRequested
  const liveGate = new Promise(resolve => { releaseLive = resolve })
  const historyGate = new Promise(resolve => { releaseHistory = resolve })
  const liveSeen = new Promise(resolve => { liveRequested = resolve })
  const historySeen = new Promise(resolve => { historyRequested = resolve })
  await page.route('**/api/traffic/live', async route => {
    liveRequested()
    await liveGate
    await route.continue()
  })
  await page.route('**/api/traffic/history?*', async route => {
    historyRequested()
    await historyGate
    await route.continue()
  })

  try {
    await openConsole(page, 'traffic')
    await Promise.all([liveSeen, historySeen])
    const rates = page.getByRole('complementary', { name: '当前速率' })
    const ledger = page.getByRole('region', { name: '协议流量明细' })
    const history = page.getByTestId('protocol-traffic-chart')
    await expect(page.getByText('正在读取协议流量', { exact: true })).toBeVisible()
    await expect(page.getByText('等待采样', { exact: true }).first()).toBeVisible()
    await expect(page.locator('.traffic-alert')).toHaveCount(0)
    await expect(page.getByText('协议采集不可用', { exact: true })).toHaveCount(0)
    await expect(rates).toHaveAttribute('aria-busy', 'true')
    await expect(rates.locator('strong')).toHaveText(['—', '—', '—', '—'])
    await expect(rates).not.toContainText('0 B/s')
    await expect(history.getByText('正在读取协议历史', { exact: true })).toBeVisible()
    await expect(history.locator('.protocol-legend strong')).toHaveText(['—', '—'])
    await expect(history.getByRole('img')).toHaveCount(0)
    await saveReviewScreenshot(page, testInfo, 'traffic-loading')
    await showTrafficView(page, '明细与测速')
    await expect(ledger).toHaveAttribute('aria-busy', 'true')
    await expect(ledger.getByRole('cell')).toHaveText(Array(16).fill('—'))

    releaseLive()
    await expect(ledger).toHaveAttribute('aria-busy', 'false')
    await expect(ledger.locator('.is-unattributed')).toContainText('2.7%')
    await showTrafficView(page, '流量趋势')
    await expect(page.getByText('协议采集中', { exact: true })).toBeVisible()
    await expect(rates).toHaveAttribute('aria-busy', 'false')
    await expect(rates.locator('strong')).toHaveText([/\d.*MB\/s$/, /\d.*MB\/s$/, /\d.*MB\/s$/, '21 条'])
    await expect(history.getByText('正在读取协议历史', { exact: true })).toBeVisible()

    releaseHistory()
    await expect(history.getByText('正在读取协议历史', { exact: true })).toHaveCount(0)
    await expect(history.getByRole('img', { name: /协议每分钟流量历史/ })).toBeVisible()
    await expect(history.locator('.protocol-gap')).toHaveCount(2)
    await expect(history.locator('.protocol-legend strong')).toHaveText([/\d.*MB\/分钟$/, /\d.*MB\/分钟$/])
    await expect(page.locator('.traffic-alert')).toHaveCount(0)
    await saveReviewScreenshot(page, testInfo, 'traffic-loaded')
  } finally {
    releaseLive()
    releaseHistory()
  }
})

test('first traffic HTTP failures show unavailable states and recover on a fresh request', async ({ page }, testInfo) => {
  let unavailable = true
  expectedHttpFailures.get(page).add('/api/traffic/live').add('/api/traffic/history')
  for (const endpoint of ['**/api/traffic/live', '**/api/traffic/history?*']) {
    await page.route(endpoint, route => unavailable
      ? route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: '协议采集服务暂不可用，请稍后重试。' }) })
      : route.continue())
  }
  await openConsole(page, 'traffic')
  const rates = page.getByRole('complementary', { name: '当前速率' })
  const ledger = page.getByRole('region', { name: '协议流量明细' })
  const history = page.getByTestId('protocol-traffic-chart')
  await expect(page.getByText('协议采集不可用', { exact: true })).toBeVisible()
  await expect(page.locator('.traffic-alert')).toContainText('无法读取协议流量')
  await expect(page.locator('.traffic-alert')).toContainText('协议采集服务暂不可用，请稍后重试。')
  await expect(page.getByText('正在读取协议流量', { exact: true })).toHaveCount(0)
  await expect(rates).toHaveAttribute('aria-busy', 'false')
  await expect(rates.locator('strong')).toHaveText(['—', '—', '—', '—'])
  await expect(history.getByText('协议历史暂不可用', { exact: true })).toBeVisible()
  await expect(history.getByText('正在读取协议历史', { exact: true })).toHaveCount(0)
  await expect(history.locator('.protocol-legend strong')).toHaveText(['—', '—'])
  await saveReviewScreenshot(page, testInfo, 'traffic-http-unavailable')
  await showTrafficView(page, '明细与测速')
  await expect(ledger.getByRole('cell')).toHaveText(Array(16).fill('—'))
  await expect(page.locator('.traffic-alert')).toContainText('协议采集服务暂不可用，请稍后重试。')

  unavailable = false
  const liveRecovery = page.waitForResponse(response => new URL(response.url()).pathname === '/api/traffic/live' && response.status() === 200)
  const historyRecovery = page.waitForResponse(response => new URL(response.url()).pathname === '/api/traffic/history' && response.status() === 200)
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await Promise.all([liveRecovery, historyRecovery])
  await expect(ledger.locator('.is-unattributed')).toContainText('2.7%')
  await showTrafficView(page, '流量趋势')
  await expect(page.getByText('协议采集中', { exact: true })).toBeVisible()
  await expect(page.locator('.traffic-alert')).toHaveCount(0)
  await expect(rates.locator('strong')).toHaveText([/\d.*MB\/s$/, /\d.*MB\/s$/, /\d.*MB\/s$/, '21 条'])
  await expect(history.getByRole('img', { name: /协议每分钟流量历史/ })).toBeVisible()
  await expect(history.locator('.protocol-gap')).toHaveCount(2)
  await saveReviewScreenshot(page, testInfo, 'traffic-http-recovered')
})

test('failed VPS test retains the last successful result', async ({ page }) => {
  const speedtest = {
    running: false, error: '测试站暂不可用',
    result: { timestamp: '2026-11-07T10:00:00Z', server_name: 'Previous test station', download_mbps: 123, upload_mbps: 45 }
  }
  for (const endpoint of ['**/api/state', '**/api/system/status']) {
    await page.route(endpoint, async route => {
      const response = await route.fetch()
      let body = {}
      try {
        body = await response.json()
      } catch {
        body = {}
      }
      await route.fulfill({ response, json: { ...body, speedtest } })
    })
  }
  await openConsole(page, 'traffic')
  await showTrafficView(page, '明细与测速')
  const card = page.getByRole('article').filter({ has: page.getByRole('heading', { name: 'VPS 到测速站' }) })
  await expect(card.getByText('失败', { exact: true })).toBeVisible()
  await expect(card.getByText(/上次成功：.*Previous test station/)).toBeVisible()
  await expect(card.getByText('测试站暂不可用')).toBeVisible()
})

test('maintenance exposes manual tabs, diagnostics and recovery policy', async ({ page }, testInfo) => {
  await openConsole(page, 'maintenance')
  await expect(page.getByRole('heading', { name: '故障恢复' })).toBeVisible()
  await expect(page.getByRole('heading', { name: '等待首次检查' })).toBeVisible()
  await page.getByRole('button', { name: '开始自检' }).click()
  await expect(page.getByRole('heading', { name: '检查清单' })).toBeVisible()
  await expect(page.getByRole('button', { name: /域名解析/ })).toBeVisible()
  const tabs = page.getByRole('tablist', { name: '日志单元' })
  await expect(tabs).toBeVisible()
  await page.getByRole('tab', { name: '面板' }).click()
  await expect(page.getByRole('log')).toBeVisible()
  const recovery = page.getByLabel('连续异常后自动换端口')
  await recovery.setChecked(true, { force: true })
  await expect(recovery).toBeChecked()
  await expectNoHorizontalOverflow(page)
  await page.screenshot({ path: testInfo.outputPath('maintenance.png'), fullPage: true })
})

test('settings use accessible confirmation dialogs and operation states', async ({ page }, testInfo) => {
  await openConsole(page, 'settings')
  const core = page.getByTestId('sing-box-version-card')
  await expect(core).toContainText('v1.14.4')
  await page.getByRole('button', { name: '切换核心' }).click()
  await expect(page.getByRole('alertdialog')).toContainText('切换到 sing-box v1.14.4')
  await page.getByRole('button', { name: '确认切换' }).click()
  await expect(core).toContainText('sing-box 已运行 v1.14.4', { timeout: 8000 })
  await page.getByRole('button', { name: '回滚上一版本' }).click()
  await page.getByRole('button', { name: '确认回滚' }).click()
  await expect(core).toContainText('sing-box 已运行 v1.14.3', { timeout: 8000 })
  await showSettingsView(page, '安全与外观')
  await expect(page.getByText('仅通过 HTTPS 访问')).toBeVisible()
  await showSettingsView(page, '版本与更新')
  await page.getByRole('button', { name: '检测更新' }).click()
  await expect(page.getByText('v0.6.1', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: '立即更新' }).click()
  await page.getByRole('button', { name: '确认更新' }).click()
  await expect(page.getByRole('alertdialog')).toHaveCount(0)
  await expectNoSeriousA11yViolations(page)
  await page.screenshot({ path: testInfo.outputPath('settings.png'), fullPage: true })
})

test('settings tabs preserve the route, form drafts and theme through keyboard navigation', async ({ page }) => {
  await openConsole(page)
  await page.getByRole('navigation', { name: '工作模式' }).getByRole('link', { name: '设置', exact: true }).click()
  await expect(page).toHaveURL(/#\/settings$/)
  const categories = page.getByRole('tablist', { name: '设置分类' })
  const labels = ['版本与更新', '网络', '供应商', '安全与外观']
  const version = categories.getByRole('tab', { name: '版本与更新', exact: true })
  await expect(version).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByLabel('目标版本', { exact: true })).toBeEnabled()
  await page.getByLabel('目标版本', { exact: true }).selectOption('1.14.2')
  await version.focus()
  for (const label of labels.slice(1)) {
    await page.keyboard.press('ArrowRight')
    const tab = categories.getByRole('tab', { name: label, exact: true })
    await expect(tab).toBeFocused()
    await expect(tab).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('tabpanel', { name: label, exact: true })).toBeVisible()
    const heading = page.getByRole('heading', { level: 2, name: label, exact: true })
    await expect(page).toHaveURL(/#\/settings$/)
    await expect(heading).toBeInViewport()
    await expect(page.getByRole('heading', { level: 1, name: '设置', exact: true })).toBeVisible()
    for (const hidden of labels.filter(item => item !== label)) {
      await expect(page.getByRole('heading', { level: 2, name: hidden, exact: true })).toHaveCount(0)
    }
    if (label === '供应商') {
      await page.getByLabel('API Key', { exact: true }).fill('draft-key-for-test')
      await page.getByLabel('API Hash', { exact: true }).fill('draft-hash-for-test')
      await tab.focus()
    }
  }
  const security = page.getByRole('tabpanel', { name: '安全与外观', exact: true })
  await security.getByRole('button', { name: '深色', exact: true }).click()
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
  await showSettingsView(page, '版本与更新')
  await expect(page.getByLabel('目标版本', { exact: true })).toHaveValue('1.14.2')
  await showSettingsView(page, '供应商')
  await expect(page.getByLabel('API Key', { exact: true })).toHaveValue('draft-key-for-test')
  await expect(page.getByLabel('API Hash', { exact: true })).toHaveValue('draft-hash-for-test')
  await showSettingsView(page, '安全与外观')
  await expect(security.getByRole('button', { name: '深色', exact: true })).toHaveAttribute('data-state', 'on')
  await expect(page).toHaveURL(/#\/settings$/)
})

test('traffic supplier setup opens its settings tab and saves or clears credentials across views', async ({ page }) => {
  let configured = false
  let releaseSave
  const saveGate = new Promise(resolve => { releaseSave = resolve })
  const writes = []
  await page.route('**/api/state', async route => {
    const response = await route.fetch()
    const body = await response.json()
    body.racknerd = { ...body.racknerd, configured }
    if (!configured) delete body.racknerd.info
    await route.fulfill({ response, json: body })
  })
  await page.route('**/api/settings/racknerd', async route => {
    const payload = route.request().postDataJSON()
    writes.push(payload)
    if (!payload.clear) await saveGate
    configured = !payload.clear
    await route.fulfill({ response: await route.fetch() })
  })
  try {
    await openConsole(page, 'traffic')
    await showTrafficView(page, '明细与测速')
    await page.getByTestId('racknerd-account').getByRole('button', { name: '连接 RackNerd', exact: true }).click()
    await expect(page).toHaveURL(/#\/settings$/)
    await expect(page.getByRole('tablist', { name: '设置分类' }).getByRole('tab', { name: '供应商', exact: true })).toHaveAttribute('aria-selected', 'true')
    await expect(page.getByRole('heading', { name: 'RackNerd 官方流量', exact: true })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'sing-box 核心', exact: true })).toHaveCount(0)
    await page.getByLabel('API Key', { exact: true }).fill('saved-key-for-test')
    await page.getByLabel('API Hash', { exact: true }).fill('saved-hash-for-test')
    const saveRequest = page.waitForRequest('**/api/settings/racknerd')
    await page.getByRole('button', { name: '保存并获取流量', exact: true }).click()
    await saveRequest
    await expect(page.getByRole('button', { name: '正在验证…', exact: true })).toBeDisabled()
    await showSettingsView(page, '网络')
    const saved = page.waitForResponse('**/api/settings/racknerd')
    releaseSave()
    await saved
    await showSettingsView(page, '供应商')
    await expect(page.getByLabel('API Key', { exact: true })).toHaveValue('')
    await expect(page.getByLabel('API Hash', { exact: true })).toHaveValue('')
    const vendor = page.getByRole('tabpanel', { name: '供应商', exact: true })
    await expect(vendor.getByText('已配置', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: '清除凭据', exact: true }).click()
    await expect(page.getByRole('alertdialog', { name: '清除 RackNerd 凭据？' })).toBeVisible()
    await page.getByRole('button', { name: '确认清除', exact: true }).click()
    await expect(vendor.getByText('未配置', { exact: true })).toBeVisible()
    await showSettingsView(page, '版本与更新')
    await showSettingsView(page, '供应商')
    await expect(vendor.getByText('未配置', { exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: '清除凭据', exact: true })).toHaveCount(0)
    expect(writes).toEqual([
      { api_key: 'saved-key-for-test', api_hash: 'saved-hash-for-test', clear: false },
      { api_key: '', api_hash: '', clear: true }
    ])
  } finally {
    releaseSave()
  }
})

test('settings core task continues across tabs and keeps conflicting network and update actions locked', async ({ page }) => {
  let operation = {}
  let complete = false
  let switchRequests = 0
  await page.route('**/api/sing-box/versions', async route => {
    const response = await route.fetch()
    const body = await response.json()
    await route.fulfill({ response, json: {
      ...body, operation,
      ...(complete ? { current_version: '1.14.4', previous_version: '1.14.3' } : {})
    } })
  })
  await page.route('**/api/sing-box/switch', async route => {
    switchRequests += 1
    operation = {
      id: 'tab-task', action: 'switch', status: 'running', phase: 'downloading',
      target_version: route.request().postDataJSON().version, message: '正在下载并校验官方资产'
    }
    await route.fulfill({ status: 202, json: operation })
  })
  await openConsole(page, 'settings')
  await page.getByRole('button', { name: '检测更新', exact: true }).click()
  await expect(page.getByRole('button', { name: '立即更新', exact: true })).toBeEnabled()
  await page.getByRole('button', { name: '切换核心', exact: true }).click()
  await page.getByRole('button', { name: '确认切换', exact: true }).click()
  await expect(page.getByRole('button', { name: '正在切换…', exact: true })).toBeDisabled()
  await expect(page.getByRole('button', { name: '立即更新', exact: true })).toBeDisabled()
  await showSettingsView(page, '网络')
  await expect(page.getByRole('button', { name: '应用 BBR + fq', exact: true })).toBeDisabled()
  await expect(page.getByText('当前不可用：sing-box 核心版本任务正在运行。', { exact: true })).toBeVisible()
  await showSettingsView(page, '供应商')
  await expect(page.getByRole('button', { name: '保存并获取流量', exact: true })).toBeEnabled()
  await showSettingsView(page, '版本与更新')
  await expect(page.getByText('正在下载并校验官方资产', { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '回滚上一版本', exact: true })).toBeDisabled()
  await showSettingsView(page, '网络')
  complete = true
  operation = { ...operation, status: 'succeeded', phase: 'completed', message: 'sing-box 已运行 v1.14.4' }
  const completed = page.waitForResponse('**/api/sing-box/versions')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await completed
  await expect(page.getByRole('button', { name: '应用 BBR + fq', exact: true })).toBeEnabled()
  await showSettingsView(page, '版本与更新')
  await expect(page.getByTestId('sing-box-version-card')).toContainText('sing-box 已运行 v1.14.4')
  await expect(page.getByRole('button', { name: '回滚上一版本', exact: true })).toBeEnabled()
  await expect(page.getByRole('button', { name: '立即更新', exact: true })).toBeEnabled()
  expect(switchRequests).toBe(1)
})

test('mobile mode strip reaches every workspace without overflow', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await openConsole(page)
  const folio = page.getByRole('navigation', { name: '工作模式' })
  await expect(folio).toBeVisible()
  for (const label of ['流量', '接入', '维护', '设置']) await expect(folio.getByText(label, { exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: '退出登录' })).toBeVisible()
  await folio.getByText('流量', { exact: true }).click()
  await expect(page.getByRole('heading', { name: '流量观测' })).toBeVisible()
  await expectNoHorizontalOverflow(page)
  await page.screenshot({ path: testInfo.outputPath('mobile.png'), fullPage: true })
})

for (const section of ['traffic', 'maintenance', 'settings', 'nodes', 'login']) {
  test(`responsive review: ${section} fits at 320px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 320, height: 844 })
    await page.emulateMedia({ colorScheme: 'light' })
    if (section === 'login') await openLogin(page)
    else await openConsole(page, section)
    if (section === 'traffic') await expect(page.getByTestId('protocol-traffic-chart')).toBeVisible()
    if (section === 'settings') await expect(page.getByTestId('sing-box-version-card')).toContainText('v1.14.4')
    if (section === 'maintenance') {
      await page.getByRole('button', { name: '开始自检' }).click()
      await expect(page.getByRole('heading', { name: '检查清单' })).toBeVisible()
      await expect(page.getByRole('button', { name: /域名解析/ })).toBeVisible()
    }
    if (section === 'nodes') {
      await saveMobileDrawerScreenshot(page, page.getByRole('dialog', { name: '线路设置', exact: true }), testInfo, `${section}-mobile-320-light`)
    } else {
      await saveReviewScreenshot(page, testInfo, `${section}-mobile-320-light`)
    }
    await expectNoHorizontalOverflow(page)
    if (section === 'traffic') {
      await showTrafficView(page, '明细与测速')
      for (const name of ['协议流量明细', '供应商套餐', '主机网络', 'VPS 到测速站']) {
        await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
      }
      await expectNoHorizontalOverflow(page)
      await saveReviewScreenshot(page, testInfo, 'traffic-details-mobile-320-light')
    }
    if (section === 'nodes') {
      const drawer = page.getByRole('dialog', { name: '线路设置', exact: true })
      const dimensions = await drawer.evaluate(element => ({ width: element.clientWidth, content: element.scrollWidth }))
      expect(dimensions.content).toBeLessThanOrEqual(dimensions.width + 1)
      await expect(drawer.getByRole('button', { name: '关闭线路设置' })).toBeInViewport()
    }
    if (section === 'login') await expect(page.getByRole('button', { name: '登录面板' })).toBeInViewport()
  })
}

for (const section of ['login', 'traffic', 'maintenance', 'settings']) {
  for (const theme of ['light', 'dark']) {
    test(`accessibility review: ${section} primary state in ${theme}`, async ({ page }, testInfo) => {
      await page.emulateMedia({ colorScheme: theme })
      if (section === 'login') await openLogin(page)
      else await openConsole(page, section)
      await expect(page.locator('html')).toHaveCSS('color-scheme', theme)
      if (section === 'traffic') await expect(page.getByTestId('protocol-traffic-chart')).toBeVisible()
      if (section === 'settings') await expect(page.getByTestId('sing-box-version-card')).toContainText('v1.14.4')
      if (section === 'maintenance') {
        await page.getByRole('button', { name: '开始自检' }).click()
        await expect(page.getByRole('heading', { name: '检查清单' })).toBeVisible()
        await expect(page.getByRole('button', { name: /域名解析/ })).toBeVisible()
      }
      await saveReviewScreenshot(page, testInfo, `${section}-desktop-${theme}`)
      await expectNoSeriousA11yViolations(page)
      if (section === 'traffic') {
        await showTrafficView(page, '明细与测速')
        await saveReviewScreenshot(page, testInfo, `traffic-details-desktop-${theme}`)
        await expectNoSeriousA11yViolations(page)
        await page.setViewportSize({ width: 320, height: 844 })
        await expectNoHorizontalOverflow(page)
        await saveReviewScreenshot(page, testInfo, `traffic-details-mobile-320-${theme}`)
        await expectNoSeriousA11yViolations(page)
      }
      if (section === 'settings') {
        await page.setViewportSize({ width: 320, height: 844 })
        for (const [label, slug] of [['版本与更新', 'version'], ['网络', 'network'], ['供应商', 'vendor'], ['安全与外观', 'security']]) {
          await showSettingsView(page, label)
          await expect(page.getByRole('tabpanel', { name: label, exact: true })).toBeVisible()
          await expectNoHorizontalOverflow(page)
          await saveReviewScreenshot(page, testInfo, `settings-${slug}-mobile-320-${theme}`)
          await expectNoSeriousA11yViolations(page)
        }
      }
      if (section === 'login' && theme === 'dark') {
        await page.setViewportSize({ width: 320, height: 844 })
        await expectNoHorizontalOverflow(page)
        await expect(page.getByRole('button', { name: '登录面板' })).toBeInViewport()
        await saveReviewScreenshot(page, testInfo, 'login-mobile-320-dark')
        await expectNoSeriousA11yViolations(page)
      }
    })
  }
}
