import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const checkIds = ['config', 'service', 'hy2-listen', 'certificate', 'dns']
const checkNames = ['sing-box 配置', '核心服务', 'Hysteria2 监听', '节点证书', '域名解析']

function makeReport(statuses = ['pass', 'pass', 'pass', 'pass', 'pass']) {
  return {
    checked_at: '2026-12-04T10:00:00Z',
    checks: checkIds.flatMap((id, index) => statuses[index] === null ? [] : [{
      id, name: checkNames[index], status: statuses[index], message: `${checkNames[index]}的实际结果`,
      ...(statuses[index] === 'warn' || statuses[index] === 'fail' ? { suggestion: `${checkNames[index]}的修正建议` } : {})
    }])
  }
}

// Responses belong to this browser page; no shared mock is reset or mutated.
async function openDiagnostics(page) {
  const state = {
    config: {
      panel: { domain: 'panel.example.com', public_host: '192.0.2.10' },
      reality: { enabled: true, port: 443, server_name: 'www.microsoft.com' },
      hysteria2: { enabled: true, port: 443, domain: 'hy2.example.com', password: 'fixture-password', up_mbps: 100, down_mbps: 100 },
      recovery: { auto_port: false }
    },
    status: { sing_box: 'active' },
    links: {},
    node_meta: { reality_name: 'US-Reality', hysteria2_name: 'US-Hysteria2' }
  }
  const requests = []
  const pageErrors = []
  page.on('pageerror', error => pageErrors.push(error.message))
  await page.route('**/api/state', route => route.fulfill({ json: state }))
  await page.route('**/api/system/status', route => route.fulfill({ json: { status: state.status } }))
  await page.route('**/api/subscription', route => route.fulfill({ json: { enabled: false } }))
  await page.route('**/api/diagnostics', route => { requests.push(route) })
  await page.route('**/api/logout', route => route.fulfill({ json: {} }))
  await page.goto('/#/overview')
  await expect(page.getByRole('heading', { level: 1, name: '设备接入' })).toBeVisible()
  return {
    state, requests, pageErrors,
    run: page.getByRole('button', { name: '诊断 HY2', exact: true }),
    report: page.getByRole('region', { name: 'HY2 服务端检查', exact: true }),
    async respond(report = makeReport(), status = 200) {
      await expect.poll(() => requests.length).toBeGreaterThan(0)
      await requests.shift().fulfill({ status, json: report })
    }
  }
}

async function refreshState(page) {
  const refreshed = page.waitForResponse('**/api/state')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await refreshed
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
}

async function observeResults(page) {
  await page.evaluate(() => {
    window.checkSequence = []
    window.presentationStarts = 0
    let wasPresenting = false
    const observer = new MutationObserver(() => {
      const report = document.querySelector('.report-group')
      if (!report) return
      const presenting = report.dataset.presenting === 'true'
      if (presenting && !wasPresenting) window.presentationStarts += 1
      wasPresenting = presenting
      const statuses = [...report.querySelectorAll('.checks li')].map(row => row.dataset.status)
      const signature = statuses.join(',')
      if (window.checkSequence.at(-1)?.join(',') !== signature) window.checkSequence.push(statuses)
    })
    observer.observe(document.querySelector('.access-stage'), { subtree: true, childList: true, attributes: true, attributeFilter: ['data-status', 'data-presenting'] })
  })
}

test('waits for real results, reveals each check once, and collapses a passing report', async ({ page }) => {
  const ui = await openDiagnostics(page)
  await observeResults(page)
  await expect(page.getByRole('button', { name: '检查这条线' })).toHaveCount(0)
  await ui.run.click()
  await expect(ui.report.getByText('正在检查 · 等待服务端结果')).toBeVisible()
  await expect(ui.report.locator('[data-status="pending"]')).toHaveCount(5)
  await expect(ui.report.locator('[data-status="pass"]')).toHaveCount(0)
  await expect(page.getByRole('button', { name: '正在诊断', exact: true })).toBeDisabled()
  await expect(ui.report.getByRole('heading', { name: 'HY2 服务端检查' })).toBeInViewport({ ratio: 1 })
  await expect(ui.report.locator('.checks li').first()).toBeInViewport({ ratio: 1 })
  await expect(ui.report.locator('.checks li').last()).toBeInViewport({ ratio: 1 })
  expect(await ui.report.evaluate(element => element.contains(document.activeElement))).toBe(false)
  await ui.respond()
  const toggle = ui.report.getByRole('button', { name: '查看结果', exact: true })
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(ui.report.getByText('5 项检查通过')).toBeVisible()
  await expect(ui.report.locator('.checks')).toBeHidden()
  expect(await page.evaluate(() => window.checkSequence)).toEqual([
    ['pending', 'pending', 'pending', 'pending', 'pending'],
    ['pass', 'pending', 'pending', 'pending', 'pending'],
    ['pass', 'pass', 'pending', 'pending', 'pending'],
    ['pass', 'pass', 'pass', 'pending', 'pending'],
    ['pass', 'pass', 'pass', 'pass', 'pending'],
    ['pass', 'pass', 'pass', 'pass', 'pass']
  ])
  await toggle.click()
  await expect(ui.report.locator('.checks')).toBeVisible()
  await expect(ui.report.locator('.check-detail:visible')).toHaveCount(0)
  const listen = ui.report.getByRole('button', { name: 'Hysteria2 监听 通过' })
  await listen.focus()
  await page.keyboard.press('Enter')
  await expect(listen).toHaveAttribute('aria-expanded', 'true')
  await expect(ui.report.getByText('Hysteria2 监听的实际结果')).toBeVisible()
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }))
  await refreshState(page)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  expect(await page.evaluate(() => window.presentationStarts)).toBe(1)
  await expect(ui.report.getByRole('button', { name: '收起结果', exact: true })).toHaveAttribute('aria-expanded', 'true')
  await expect(ui.report.getByText('服务端检查已通过，设备连接仍需在客户端验证。')).toBeVisible()
  expect(ui.pageErrors).toEqual([])
})

test('warnings, failures and missing checks stay expanded while passing details stay closed', async ({ page }) => {
  const ui = await openDiagnostics(page)
  await ui.run.click()
  await ui.respond(makeReport(['pass', 'fail', 'pass', null, 'warn']))
  await expect(ui.report.getByRole('button', { name: '收起结果', exact: true })).toHaveAttribute('aria-expanded', 'true')
  await expect(ui.report.getByText('3 项需关注 · 2 项通过')).toBeVisible()
  await expect(ui.report.getByText('核心服务的实际结果', { exact: false })).toBeVisible()
  await expect(ui.report.getByText('域名解析的修正建议', { exact: false })).toBeVisible()
  await expect(ui.report.getByText('本次自检未返回此项，请重新诊断。')).toBeVisible()
  await expect(ui.report.getByRole('button', { name: '节点证书 未返回' })).toHaveAttribute('aria-expanded', 'true')
  await expect(ui.report.getByRole('button', { name: 'sing-box 配置 通过' })).toHaveAttribute('aria-expanded', 'false')
  await expect(ui.report.getByText('sing-box 配置的实际结果')).toBeHidden()
  await expect(ui.report.getByText('1 项未通过。请按建议修正后重新检查。')).toBeVisible()
  await ui.report.getByRole('button', { name: '核心服务 失败' }).click()
  await expect(ui.report.getByText('核心服务的实际结果', { exact: false })).toBeHidden()
  expect(ui.pageErrors).toEqual([])
})

test('an API error ends the waiting state and retry replaces it with one fresh sequence', async ({ page }) => {
  const ui = await openDiagnostics(page)
  await observeResults(page)
  await ui.run.click()
  await ui.respond({ error: '诊断服务暂时不可用' }, 503)
  await expect(ui.report.getByText('检查未完成，请重新诊断。')).toBeVisible()
  await expect(ui.report.locator('.checks, .check-spinner')).toHaveCount(0)
  await expect(ui.run).toBeEnabled()
  await ui.run.click()
  await expect(ui.report.getByText('检查未完成，请重新诊断。')).toHaveCount(0)
  await expect(ui.report.locator('[data-status="pass"]')).toHaveCount(0)
  await ui.respond()
  await expect(ui.report.getByRole('button', { name: '查看结果', exact: true })).toBeVisible()
  expect(await page.evaluate(() => window.presentationStarts)).toBe(1)
  await expect(ui.run).toBeEnabled()
  expect(ui.pageErrors).toEqual([])
})

test('configuration changes invalidate an in-flight report and disabling HY2 removes its results', async ({ page }) => {
  const ui = await openDiagnostics(page)
  await ui.run.click()
  await expect(ui.report.getByText('正在检查 · 等待服务端结果')).toBeVisible()
  ui.state.config.hysteria2.port = 8443
  await refreshState(page)
  await expect(ui.report).toHaveCount(0)
  await expect(page.getByText('节点配置已更改，请重新诊断。')).toBeVisible()
  // The obsolete response must not revive a report after its configuration changed.
  await ui.respond()
  await expect(ui.report).toHaveCount(0)
  await ui.run.click()
  await ui.respond(makeReport(['pass', 'pass', 'pass', 'pass', 'warn']))
  await expect(ui.report.getByRole('button', { name: '收起结果', exact: true })).toBeVisible()
  ui.state.config.hysteria2.enabled = false
  await refreshState(page)
  await expect(ui.report).toHaveCount(0)
  await expect(ui.run).toBeDisabled()
  expect(ui.pageErrors).toEqual([])
})

test('leaving during presentation cancels replay and a saved report returns in its final state', async ({ page }) => {
  const ui = await openDiagnostics(page)
  await ui.run.click()
  await ui.respond()
  await expect(ui.report).toHaveAttribute('data-presenting', 'true')
  await page.getByRole('link', { name: '维护', exact: true }).click()
  await expect(ui.report).toHaveCount(0)
  await page.getByRole('link', { name: '接入', exact: true }).click()
  await expect(ui.report.getByText('5 项检查通过')).toBeVisible()
  await expect(ui.report).not.toHaveAttribute('data-presenting')
  await expect(ui.report.getByRole('button', { name: '查看结果', exact: true })).toHaveAttribute('aria-expanded', 'false')
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  await page.getByRole('button', { name: '退出登录', exact: true }).click()
  await expect(page.getByRole('heading', { name: '登录 hy2panel' })).toBeVisible()
  await expect(ui.report).toHaveCount(0)
  expect(ui.pageErrors).toEqual([])
})

test('reduced motion renders final results immediately and stays readable at 320px', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce', colorScheme: 'light' })
  await page.setViewportSize({ width: 320, height: 844 })
  const ui = await openDiagnostics(page)
  await observeResults(page)
  await ui.run.click()
  await expect(ui.report.getByRole('heading', { name: 'HY2 服务端检查' })).toBeInViewport({ ratio: 1 })
  await expect(ui.report.locator('.checks li').first()).toBeInViewport({ ratio: 1 })
  await expect(ui.report.locator('.checks li').last()).toBeInViewport({ ratio: 1 })
  expect(await ui.report.evaluate(element => element.contains(document.activeElement))).toBe(false)
  await ui.respond()
  await expect(ui.report.getByRole('button', { name: '查看结果', exact: true })).toHaveAttribute('aria-expanded', 'false')
  expect(await page.evaluate(() => window.presentationStarts)).toBe(0)
  await ui.run.click()
  await ui.respond(makeReport(['pass', 'pass', 'pass', 'pass', 'warn']))
  await expect(ui.report.getByRole('button', { name: '收起结果', exact: true })).toHaveAttribute('aria-expanded', 'true')
  expect(await page.evaluate(() => window.presentationStarts)).toBe(0)
  await expect(ui.report.locator('.check-spinner')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  const accessibility = await new AxeBuilder({ page }).include('.report-group').analyze()
  expect(accessibility.violations.filter(item => ['serious', 'critical'].includes(item.impact))).toEqual([])
  expect(ui.pageErrors).toEqual([])
})
