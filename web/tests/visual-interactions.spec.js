import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'
import { copyFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const reviewDirectory = new URL('../../.impeccable/review/glass/states/', import.meta.url)
const runtimeIssues = new WeakMap()
const minuteStart = Date.parse('2026-11-16T10:00:00Z')
const preciseUpload = '9007199254740993'
const preciseTotal = '9007199254741000'

test.beforeEach(async ({ page }) => {
  const issues = []
  runtimeIssues.set(page, issues)
  page.on('pageerror', error => issues.push(`pageerror: ${error.message}`))
  page.on('console', message => {
    if (['error', 'warning'].includes(message.type())) issues.push(`console.${message.type()}: ${message.text()}`)
  })
  await page.addInitScript(() => localStorage.setItem('hy2panel-theme', 'auto'))
  await page.emulateMedia({ colorScheme: 'dark' })
})

test.afterEach(async ({ page }) => {
  expect(runtimeIssues.get(page) || []).toEqual([])
})

async function openConsole(page, section = 'traffic') {
  await page.request.get('/api/test/reset')
  await page.goto(`/#/${section}`)
  await expect(page.getByRole('heading', { level: 1, name: section === 'traffic' ? '流量观测' : '设备接入', exact: true })).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
}

async function settleAnimations(page) {
  await page.evaluate(async () => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const finite = document.getAnimations().filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime))
    await Promise.all(finite.map(animation => animation.finished.catch(() => {})))
  })
}

async function expectAccessible(page) {
  await settleAnimations(page)
  const results = await new AxeBuilder({ page }).analyze()
  expect(results.violations.filter(item => ['serious', 'critical'].includes(item.impact))).toEqual([])
}

async function expectNoOverflow(page, surface) {
  const viewportWidth = page.viewportSize().width
  const documentWidth = await page.evaluate(() => document.documentElement.scrollWidth)
  expect(documentWidth).toBeLessThanOrEqual(viewportWidth + 1)
  if (surface) {
    const dimensions = await surface.evaluate(element => ({ width: element.clientWidth, content: element.scrollWidth }))
    expect(dimensions.content).toBeLessThanOrEqual(dimensions.width + 1)
  }
}

async function saveReview(page, testInfo, name, fullPage = true) {
  await settleAnimations(page)
  const path = testInfo.outputPath(`${name}.png`)
  await page.screenshot({ path, fullPage, animations: 'disabled' })
  if (process.env.HY2_PRESERVE_REVIEW === '1') return
  await mkdir(reviewDirectory, { recursive: true })
  await copyFile(path, fileURLToPath(new URL(`${name}.png`, reviewDirectory)))
}

function point(index, reality, hysteria2, gap = false) {
  return {
    minute: new Date(minuteStart + index * 60000).toISOString(),
    gap,
    traffic: {
      reality: { upload: String(reality[0]), download: String(reality[1]) },
      hysteria2: { upload: String(hysteria2[0]), download: String(hysteria2[1]) }
    }
  }
}

function history(points, range = '1h') {
  return { available: true, range, points }
}

async function showIsometric(page) {
  await page.getByRole('button', { name: '立体', exact: true }).click()
  await expect(page.getByRole('button', { name: '立体', exact: true })).toHaveAttribute('aria-pressed', 'true')
  const chart = page.getByTestId('isometric-traffic-chart')
  await expect(chart).toBeVisible()
  return chart
}

async function openTicket(page, protocol) {
  const drawer = page.getByRole('dialog', { name: '线路设置', exact: true })
  if (!await drawer.isVisible()) await page.locator('.lane').filter({ has: page.getByRole('heading', { name: protocol, exact: true }) }).getByRole('button', { name: '编辑参数' }).click()
  await expect(drawer).toBeVisible()
  const opener = drawer.getByRole('button', { name: new RegExp(`打开 .*${protocol}.*客户端凭据`) })
  await opener.click()
  const dialog = page.getByRole('dialog', { name: new RegExp(`${protocol}.*客户端凭据`) })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByRole('heading', { name: new RegExp(`${protocol}.*客户端凭据`) })).toBeFocused()
  await expect(dialog.locator('.ticket-print')).toHaveAttribute('data-ready', 'true')
  return { dialog, drawer, opener, paper: dialog.locator('.ticket-paper'), image: dialog.getByRole('img', { name: new RegExp(`${protocol}.*客户端二维码`) }) }
}

function decodeQr(buffer) {
  const png = PNG.sync.read(buffer)
  return jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data
}

test('isometric mode keeps exact minute bytes and distinguishes gaps from measured zero', async ({ page }) => {
  const points = [
    point(0, [preciseUpload, 7], [23, 5]),
    point(1, [999999, 999999], [999999, 999999], true),
    point(2, [0, 0], [0, 0]),
    // Minute 3 is absent entirely, rather than being an observed zero.
    point(4, [13, 17], [31, 37]),
    point(5, ['invalid', 2], [41, 43]),
    point(6, [50, 75], [100, 150])
  ]
  const nextRange = [point(360, [37, 5], [12, 0])]
  await page.route('**/api/traffic/history?*', route => {
    const range = new URL(route.request().url()).searchParams.get('range')
    return route.fulfill({ json: history(range === '6h' ? nextRange : points, range) })
  })
  await openConsole(page)
  await expect(page.locator('.protocol-legend strong')).toHaveText(['125 B/分钟', '250 B/分钟'])
  const lineLegend = await page.locator('.protocol-legend strong').allTextContents()
  await expect(page.locator('.protocol-gap')).toHaveCount(1)
  const chart = await showIsometric(page)
  await expect(chart.locator('.isometric-bar')).toHaveCount(14)
  await expect(page.locator('.protocol-legend strong')).toHaveText(lineLegend)
  await expect(chart.locator('[data-index="0"][data-protocol="reality"]')).toHaveAttribute('data-bytes', preciseTotal)
  await expect(chart.locator('.is-missing')).toHaveCount(5)
  for (const missing of await chart.locator('.is-missing').all()) {
    await expect(missing).toHaveAttribute('data-bytes', '')
    await expect(missing).toHaveAttribute('data-height', '')
    await expect(missing).not.toHaveClass(/is-zero/)
  }
  await expect(chart.locator('.is-zero')).toHaveCount(2)
  for (const zero of await chart.locator('.is-zero').all()) {
    await expect(zero).toHaveAttribute('data-bytes', '0')
    await expect(zero).toHaveAttribute('data-height', '0.0000')
  }

  const canvas = chart.getByRole('img', { name: '协议流量立体图', exact: true })
  const readout = chart.getByTestId('isometric-traffic-readout')
  await canvas.focus()
  await page.keyboard.press('Home')
  await expect(readout).toContainText('9,007,199,254,741,000 B')
  await expect(readout).toContainText('28 B，已记录 1 分钟')
  await expect(chart.getByRole('button', { name: '上一个时间段' })).toBeDisabled()
  await page.keyboard.press('ArrowRight')
  await expect(readout.locator('strong')).toHaveText(['—', '—'])
  await expect(readout).toContainText('缺口 1 分钟，无有效采样')
  await expect(readout).not.toContainText('0 B')
  await page.keyboard.press('ArrowRight')
  await expect(readout.locator('strong')).toHaveText(['0 B', '0 B'])
  await expect(readout).toContainText('0 B，已记录 1 分钟')
  await page.keyboard.press('ArrowRight')
  await expect(readout.locator('strong')).toHaveText(['—', '—'])
  await page.keyboard.press('End')
  await expect(readout).toContainText('125 B，已记录 1 分钟')
  await expect(readout).toContainText('250 B，已记录 1 分钟')
  await expect(chart.getByRole('button', { name: '下一个时间段' })).toBeDisabled()
  await expect(chart.getByRole('slider')).toHaveCount(0)
  const firstBar = chart.locator('.isometric-bar[data-index="0"][data-protocol="reality"] .bar-front')
  await firstBar.hover()
  await expect(readout).toContainText('9,007,199,254,741,000 B')
  await chart.getByRole('button', { name: '下一个时间段' }).click()
  await expect(readout).toContainText('缺口 1 分钟，无有效采样')
  await firstBar.click()
  await expect(readout).toContainText('9,007,199,254,741,000 B')

  await page.getByRole('button', { name: '6 小时', exact: true }).click()
  await expect(chart.locator('.isometric-bar')).toHaveCount(2)
  await expect(readout).toContainText('42 B，已记录 1 分钟')
  await expect(readout).toContainText('12 B，已记录 1 分钟')
  await page.getByRole('button', { name: '折线', exact: true }).click()
  await expect(chart).toHaveCount(0)
  await expect(page.getByRole('img', { name: /协议每分钟流量历史/ })).toBeVisible()
  await expect(page.locator('.protocol-legend strong')).toHaveText(['42 B/分钟', '12 B/分钟'])
})

test('open oblique chart keeps time moving down-right and both protocol heights proportional without clipping', async ({ page }) => {
  const points = [
    point(0, [750000, 250000], [375000, 125000]),
    point(1, [125000, 375000], [250000, 750000]),
    point(2, [0, 0], [0, 0]),
    point(3, [9999999, 9999999], [9999999, 9999999], true),
    // Both lanes reach the maximum at the far end of the sloping plot.
    point(4, [500000, 500000], [500000, 500000])
  ]
  await page.route('**/api/traffic/history?*', route => route.fulfill({ json: history(points) }))
  await page.setViewportSize({ width: 1440, height: 1000 })
  await openConsole(page)
  const chart = await showIsometric(page)

  for (const width of [1440, 320]) {
    await page.setViewportSize({ width, height: 1000 })
    await settleAnimations(page)
    await expect(chart.locator('.isometric-bar')).toHaveCount(10)
    await expect(chart.locator('.is-zero .bar-zero')).toHaveCount(2)
    await expect(chart.locator('.is-zero .bar-front')).toHaveCount(0)
    await expect(chart.locator('.is-missing[data-bytes=""][data-height=""]')).toHaveCount(2)
    await expect(chart.locator('.room-back, .room-left, .wall-grid')).toHaveCount(0)

    const geometry = await chart.getByRole('img', { name: '协议流量立体图', exact: true }).evaluate(svg => {
      const vertices = element => Array.from({ length: element.points.numberOfItems }, (_, index) => {
        const point = element.points.getItem(index)
        return { x: point.x, y: point.y }
      })
      const front = vertices(svg.querySelector('.plot-front-edge'))
      const floor = vertices(svg.querySelector('.plot-floor'))
      const bars = [...svg.querySelectorAll('.isometric-bar')].map(bar => {
        const face = bar.querySelector('.bar-front')
        const facePoints = face ? vertices(face) : []
        // Measure the drawn vertical edges, independently of the chart's scale formula.
        const heights = facePoints.flatMap((point, index) => {
          const next = facePoints[(index + 1) % facePoints.length]
          return Math.abs(point.x - next.x) < 0.02 ? [Math.abs(point.y - next.y)] : []
        })
        return { index: Number(bar.dataset.index), protocol: bar.dataset.protocol, bytes: bar.dataset.bytes, heights }
      })
      const bounds = [...svg.querySelectorAll('polygon, polyline, path, text')]
        .filter(element => getComputedStyle(element).display !== 'none')
        .map(element => {
          const box = element.getBBox()
          return { name: element.getAttribute('class'), x: box.x, y: box.y, right: box.x + box.width, bottom: box.y + box.height }
        })
      return {
        front, floor, bars, bounds,
        viewBox: { width: svg.viewBox.baseVal.width, height: svg.viewBox.baseVal.height },
        axis: [...svg.querySelectorAll('.isometric-time-axis text')]
          .filter(element => getComputedStyle(element).display !== 'none')
          .map(element => ({ x: element.x.baseVal.getItem(0).value, y: element.y.baseVal.getItem(0).value })),
        floorPaintedBehind: Boolean(svg.querySelector('.plot-floor').compareDocumentPosition(svg.querySelector('.isometric-bar')) & Node.DOCUMENT_POSITION_FOLLOWING)
      }
    })

    expect(geometry.front[1].x).toBeGreaterThan(geometry.front[0].x)
    expect(geometry.front[1].y).toBeGreaterThan(geometry.front[0].y)
    for (let index = 1; index < geometry.axis.length; index += 1) {
      expect(geometry.axis[index].x).toBeGreaterThan(geometry.axis[index - 1].x)
      expect(geometry.axis[index].y).toBeGreaterThan(geometry.axis[index - 1].y)
    }
    // The floor recedes up/right; vertical translucent walls are absent.
    for (let index = 0; index < 2; index += 1) {
      expect(geometry.floor[3 - index].x).toBeGreaterThan(geometry.front[index].x)
      expect(geometry.floor[3 - index].y).toBeLessThan(geometry.front[index].y)
    }
    expect(geometry.floorPaintedBehind).toBe(true)

    const barAt = (index, protocol) => geometry.bars.find(bar => bar.index === index && bar.protocol === protocol)
    for (const [index, ratio] of [[0, 2], [1, 0.5], [4, 1]]) {
      const reality = barAt(index, 'reality')
      const hysteria = barAt(index, 'hysteria2')
      for (const bar of [reality, hysteria]) {
        expect(bar.heights).toHaveLength(2)
        expect(bar.heights[0]).toBeGreaterThan(0)
        expect(Math.abs(bar.heights[0] - bar.heights[1])).toBeLessThan(0.02)
      }
      expect(reality.heights[0] / hysteria.heights[0]).toBeCloseTo(ratio, 2)
      expect(Number(reality.bytes) / Number(hysteria.bytes)).toBe(ratio)
    }
    for (const protocol of ['reality', 'hysteria2']) {
      expect(barAt(2, protocol).bytes).toBe('0')
      expect(barAt(3, protocol).bytes).toBe('')
      expect(barAt(4, protocol).bytes).toBe('1000000')
    }
    for (const box of geometry.bounds) {
      expect(box.x, `${width}px ${box.name} left`).toBeGreaterThanOrEqual(0)
      expect(box.y, `${width}px ${box.name} top`).toBeGreaterThanOrEqual(0)
      expect(box.right, `${width}px ${box.name} right`).toBeLessThanOrEqual(geometry.viewBox.width)
      expect(box.bottom, `${width}px ${box.name} bottom`).toBeLessThanOrEqual(geometry.viewBox.height)
    }
    await expectNoOverflow(page, chart)
  }
})

test('isometric rebucketing preserves totals and partial gaps when the viewport narrows', async ({ page }) => {
  const points = Array.from({ length: 20 }, (_, index) => point(
    index,
    index === 0 ? [preciseUpload, 7] : index >= 15 ? [0, 0] : [10, 20],
    index >= 15 ? [0, 0] : [40, 50],
    index >= 5 && index < 10
  )).filter((_, index) => index !== 1)
  await page.route('**/api/traffic/history?*', route => route.fulfill({ json: history(points) }))
  await openConsole(page)
  const chart = await showIsometric(page)
  const assertTotals = async () => {
    const totals = await chart.locator('.isometric-bar').evaluateAll(bars => {
      const sums = { reality: 0n, hysteria2: 0n }
      for (const bar of bars) if (bar.dataset.bytes !== '') sums[bar.dataset.protocol] += BigInt(bar.dataset.bytes)
      return Object.fromEntries(Object.entries(sums).map(([key, value]) => [key, value.toString()]))
    })
    expect(totals).toEqual({ reality: '9007199254741240', hysteria2: '810' })
  }
  await assertTotals()
  const wideCount = await chart.locator('.isometric-bar').count()
  await page.setViewportSize({ width: 320, height: 844 })
  await expect.poll(() => chart.locator('.isometric-bar').count()).toBeLessThan(wideCount)
  await assertTotals()
  await expect(chart.locator('.is-partial:not(.is-missing)').first()).toBeVisible()
  await expect(chart.locator('.is-missing').first()).toBeVisible()
  await expect(chart.locator('.is-zero').first()).toBeVisible()
  await expectNoOverflow(page, chart)
})

test('isometric resize reverses rapid toggles and releases height and clipping after navigation', async ({ page }) => {
  await openConsole(page)
  await expect(page.getByRole('img', { name: /协议每分钟流量历史/ })).toBeVisible()
  const chart = page.getByTestId('protocol-traffic-chart')
  const baseline = await chart.evaluate(element => element.getBoundingClientRect().height)
  const rapid = await chart.evaluate(async element => {
    const nextUpdate = async () => { await Promise.resolve(); await Promise.resolve() }
    const heightAnimations = () => element.getAnimations().filter(animation => animation.effect?.getKeyframes().some(keyframe => keyframe.height !== undefined))
    const choose = mode => element.querySelector(`.chart-mode button[aria-label="${mode}"]`).click()
    choose('立体')
    await nextUpdate()
    const first = heightAnimations()[0]
    const initialState = first?.playState
    first?.pause()
    if (first) first.currentTime = Number(first.effect.getTiming().duration) * 0.4
    const reversingFrom = element.getBoundingClientRect().height
    choose('折线')
    await nextUpdate()
    const reverse = heightAnimations()[0]
    const reversing = {
      previousState: first?.playState,
      state: reverse?.playState,
      from: Number.parseFloat(reverse?.effect.getKeyframes()[0].height),
      measured: reversingFrom
    }
    reverse?.pause()
    if (reverse) reverse.currentTime = Number(reverse.effect.getTiming().duration) * 0.4
    choose('立体')
    await nextUpdate()
    const finalAnimation = heightAnimations()[0]
    const finalStart = { previousState: reverse?.playState, activeCount: heightAnimations().length, state: finalAnimation?.playState }
    await finalAnimation?.finished
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    return {
      initialState, reversing, finalStart,
      targetHeight: Number.parseFloat(finalAnimation?.effect.getKeyframes().at(-1).height),
      finalHeight: element.getBoundingClientRect().height,
      inlineHeight: element.style.height,
      inlineOverflow: element.style.overflow,
      overflow: getComputedStyle(element).overflow,
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
      activeCount: heightAnimations().length
    }
  })
  expect(rapid.initialState).toBe('running')
  expect(rapid.reversing.previousState).toBe('idle')
  expect(rapid.reversing.state).toBe('running')
  expect(Math.abs(rapid.reversing.from - rapid.reversing.measured)).toBeLessThanOrEqual(1)
  expect(rapid.finalStart).toEqual({ previousState: 'idle', activeCount: 1, state: 'running' })
  expect(Math.abs(rapid.finalHeight - rapid.targetHeight)).toBeLessThanOrEqual(1)
  expect(rapid.inlineHeight).toBe('')
  expect(rapid.inlineOverflow).toBe('')
  expect(rapid.overflow).toBe('visible')
  expect(rapid.activeCount).toBe(0)
  expect(rapid.scrollHeight).toBeLessThanOrEqual(rapid.clientHeight + 1)

  const interrupted = await chart.evaluate(async element => {
    element.querySelector('.chart-mode button[aria-label="折线"]').click()
    await Promise.resolve(); await Promise.resolve()
    const animation = element.getAnimations().find(item => item.effect?.getKeyframes().some(keyframe => keyframe.height !== undefined))
    const before = animation?.playState
    document.querySelector('.workspace-nav a[href="#/overview"]').click()
    await Promise.resolve(); await Promise.resolve()
    return { before, after: animation?.playState, connected: element.isConnected, overflow: element.style.overflow }
  })
  expect(interrupted).toEqual({ before: 'running', after: 'idle', connected: false, overflow: '' })
  await expect(page.getByRole('heading', { level: 1, name: '设备接入', exact: true })).toBeVisible()
  await page.getByRole('navigation', { name: '工作模式' }).getByText('流量', { exact: true }).click()
  await expect(page.getByRole('img', { name: /协议每分钟流量历史/ })).toBeVisible()
  expect(Math.abs(await chart.evaluate(element => element.getBoundingClientRect().height) - baseline)).toBeLessThanOrEqual(1)
  await expectNoOverflow(page, chart)
})

for (const theme of ['light', 'dark']) {
  test(`isometric traffic remains accessible at 320px in ${theme}`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 320, height: 844 })
    await page.emulateMedia({ colorScheme: theme })
    await openConsole(page)
    const chart = await showIsometric(page)
    await expect(page.locator('html')).toHaveCSS('color-scheme', theme)
    const canvas = chart.getByRole('img', { name: '协议流量立体图', exact: true })
    await expect(chart.getByRole('slider')).toHaveCount(0)
    await canvas.focus()
    await page.keyboard.press('Home')
    await expect(chart.locator('.is-selected')).toHaveCount(2)
    for (const bar of await chart.locator('.is-selected').all()) await expect(bar).toHaveAttribute('data-index', '0')
    await page.keyboard.press('ArrowRight')
    for (const bar of await chart.locator('.is-selected').all()) await expect(bar).toHaveAttribute('data-index', '1')
    await expectNoOverflow(page, chart)
    await expectAccessible(page)
    await saveReview(page, testInfo, `traffic-isometric-mobile320-${theme}`)
  })

  for (const [protocol, key] of [['Reality', 'reality'], ['Hysteria2', 'hysteria2']]) {
    test(`${protocol} ticket is scannable and cleared on close at 320px in ${theme}`, async ({ page }, testInfo) => {
      await page.setViewportSize({ width: 320, height: 844 })
      await page.emulateMedia({ colorScheme: theme })
      await openConsole(page, 'overview')
      const lights = page.locator('.window-lights')
      await expect(lights).toHaveAttribute('aria-hidden', 'true')
      await expect(lights.locator('i')).toHaveCount(3)
      await expect(lights.locator('button, a, [role="button"], [tabindex]')).toHaveCount(0)
      expect(await page.evaluate(() => document.fonts.check('24px "Ark Pixel"', '设备接入hy2panel'))).toBe(true)
      const expectedLink = (await (await page.request.get('/api/state')).json()).links[key]
      const { dialog, drawer, opener, paper, image } = await openTicket(page, protocol)
      await expect(dialog.getByRole('textbox', { name: new RegExp(`${protocol}.*客户端链接`) })).toHaveValue(expectedLink)
      const motion = await paper.evaluate(element => {
        const style = getComputedStyle(element)
        return { name: style.animationName, duration: Number.parseFloat(style.animationDuration), iterations: style.animationIterationCount }
      })
      expect(motion.name).not.toBe('none')
      expect(motion.duration).toBeGreaterThan(0)
      expect(motion.duration).toBeLessThanOrEqual(1)
      expect(motion.iterations).toBe('1')
      await settleAnimations(page)
      const source = await image.getAttribute('src')
      expect(source).toMatch(/^data:image\/png;base64,/)
      expect(decodeQr(Buffer.from(source.split(',')[1], 'base64'))).toBe(expectedLink)
      await image.scrollIntoViewIfNeeded()
      expect(decodeQr(await image.screenshot({ animations: 'disabled' }))).toBe(expectedLink)
      await expectNoOverflow(page, dialog)
      await expectAccessible(page)
      // Only the local mock links are captured; the decoder itself keeps images in memory.
      await saveReview(page, testInfo, `ticket-${key}-mobile320-${theme}`, false)
      await dialog.getByRole('button', { name: '关闭', exact: true }).first().click()
      await expect(dialog).toHaveCount(0)
      await expect(page.locator('.ticket-print, .ticket-qr')).toHaveCount(0)
      await expect(page.getByRole('textbox', { name: new RegExp(`${protocol}.*客户端链接`) })).toHaveCount(0)
      await expect(drawer).toBeVisible()
      await expect(opener).toBeFocused()
      const storage = await page.evaluate(() => JSON.stringify([localStorage, sessionStorage]))
      expect(storage).not.toContain(expectedLink)
    })
  }
}

test('reduced motion keeps the 3D chart and printed ticket still', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 768, height: 1000 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.addInitScript(() => {
    const animate = Element.prototype.animate
    window.__chartHeightAnimationCount = 0
    Element.prototype.animate = function (...args) {
      if (this.matches('[data-testid="protocol-traffic-chart"]')) window.__chartHeightAnimationCount += 1
      return animate.apply(this, args)
    }
  })
  await openConsole(page)
  const chart = await showIsometric(page)
  expect(await page.evaluate(() => window.__chartHeightAnimationCount)).toBe(0)
  const layoutStyles = await page.getByTestId('protocol-traffic-chart').evaluate(element => ({ height: element.style.height, overflow: element.style.overflow }))
  expect(layoutStyles).toEqual({ height: '', overflow: '' })
  const barAnimations = await chart.locator('.bar-shape').evaluateAll(bars => bars.map(bar => getComputedStyle(bar).animationName))
  expect(barAnimations.length).toBeGreaterThan(0)
  expect(barAnimations.every(name => name === 'none')).toBe(true)
  await page.getByRole('navigation', { name: '工作模式' }).getByText('接入', { exact: true }).click()
  await page.getByRole('button', { name: '编辑参数' }).first().click()
  await expect(page.locator('.drawer-figure')).toHaveCount(0)
  const { dialog, paper, image } = await openTicket(page, 'Reality')
  await expect(paper).toHaveCSS('animation-name', 'none')
  await expect(paper).toHaveCSS('transform', 'none')
  const link = await dialog.getByRole('textbox', { name: /Reality.*客户端链接/ }).inputValue()
  expect(decodeQr(await image.screenshot({ animations: 'disabled' }))).toBe(link)
  await saveReview(page, testInfo, 'ticket-reduced-motion-tablet768-dark', false)
})
