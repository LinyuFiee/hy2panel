import { expect, test } from '@playwright/test'
import jsQR from 'jsqr'
import { PNG } from 'pngjs'

// Keep all state changes inside this page; the shared Vite mock is read-only.
async function openReceipt(page, protocol) {
  const state = {
    config: {
      panel: { domain: 'panel.example.com', public_host: '192.0.2.10' },
      reality: {
        enabled: true, port: 443, server_name: 'www.microsoft.com',
        uuid: '00000000-0000-4000-8000-000000000000',
        private_key: 'fixture-private-key', public_key: 'fixture-public-key', short_id: '0123456789abcdef'
      },
      hysteria2: { enabled: true, port: 443, domain: 'hy2.example.com', password: 'fixture-password', up_mbps: 100, down_mbps: 100 },
      recovery: { auto_port: false, last_port_change: 0 }
    },
    links: {
      reality: 'vless://00000000-0000-4000-8000-000000000000@192.0.2.10:443?security=reality&type=tcp#Reality',
      hysteria2: 'hysteria2://fixture-password@hy2.example.com:443?insecure=0#Hysteria2'
    },
    status: { sing_box: 'active' },
    node_meta: { reality_name: 'US-Reality', hysteria2_name: 'US-Hysteria2' }
  }
  await page.route('**/api/state', route => route.fulfill({ json: state }))
  await page.addInitScript(() => {
    window.ticketPrintStarts = 0
    document.addEventListener('animationstart', event => {
      if (event.target.classList.contains('ticket-paper') && event.animationName.startsWith('ticket-feed')) {
        window.ticketPrintStarts += 1
      }
    })
  })
  await page.goto('/#/overview')
  const name = state.node_meta[`${protocol}_name`]
  const shortName = protocol === 'reality' ? 'Reality' : 'Hysteria2'
  await page.locator('.lane').filter({ has: page.getByRole('heading', { name: shortName, exact: true }) })
    .getByRole('button', { name: '编辑参数', exact: true }).click()
  const opener = page.getByRole('button', { name: `打开 ${name} 客户端凭据`, exact: true })
  await opener.click()
  const dialog = page.getByRole('dialog', { name: `${name} 客户端凭据`, exact: true })
  const image = dialog.getByRole('img', { name: `${name} 客户端二维码`, exact: true })
  const link = dialog.getByRole('textbox', { name: `${name} 客户端链接`, exact: true })
  const ticket = dialog.locator('.ticket-print')
  await expect(ticket).toHaveAttribute('data-ready', 'true')
  return { state, opener, dialog, image, link, ticket }
}

async function refreshState(page) {
  const refreshed = page.waitForResponse('**/api/state')
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await refreshed
  // Let the fetched state reach Vue and the browser's animation pipeline.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
}

async function printCount(page) {
  return page.evaluate(() => window.ticketPrintStarts)
}

async function decodeImage(image) {
  const source = await image.getAttribute('src')
  const png = PNG.sync.read(Buffer.from(source.split(',')[1], 'base64'))
  return jsQR(new Uint8ClampedArray(png.data), png.width, png.height)?.data
}

for (const protocol of ['reality', 'hysteria2']) {
  test(`${protocol} receipt prints once per opening and refreshes credentials without replay`, async ({ page }) => {
    const { state, opener, dialog, image, link, ticket } = await openReceipt(page, protocol)
    await expect.poll(() => printCount(page)).toBe(1)
    await image.evaluate(element => { window.initialReceiptImage = element })
    const initialSource = await image.getAttribute('src')
    expect(await decodeImage(image)).toBe(state.links[protocol])

    // JSON state polling replaces the links object even when both links are identical.
    for (let index = 0; index < 3; index += 1) await refreshState(page)
    expect(await image.evaluate(element => element === window.initialReceiptImage)).toBe(true)
    await expect(image).toHaveAttribute('src', initialSource)
    expect(await printCount(page)).toBe(1)

    const other = protocol === 'reality' ? 'hysteria2' : 'reality'
    state.links[other] += '-other-changed'
    await refreshState(page)
    expect(await image.evaluate(element => element === window.initialReceiptImage)).toBe(true)
    expect(await printCount(page)).toBe(1)

    // Real credential rotation must update the QR, but an already-open receipt stays still.
    state.links[protocol] = state.links[protocol].replace(':443?', ':8443?') + '-rotated'
    await refreshState(page)
    await expect(link).toHaveValue(state.links[protocol])
    await expect(ticket).toHaveAttribute('data-ready', 'true')
    await expect(image).not.toHaveAttribute('src', initialSource)
    expect(await decodeImage(image)).toBe(state.links[protocol])
    expect(await dialog.locator('.ticket-paper').evaluate(element => getComputedStyle(element).animationName)).toBe('none')
    expect(await printCount(page)).toBe(1)

    await dialog.getByRole('button', { name: '关闭', exact: true }).first().click()
    await expect(dialog).toHaveCount(0)
    await expect(page.locator('.ticket-qr, .credential-link')).toHaveCount(0)
    await opener.click()
    await expect(ticket).toHaveAttribute('data-ready', 'true')
    await expect.poll(() => printCount(page)).toBe(2)
    expect(await decodeImage(image)).toBe(state.links[protocol])

    // Revoked credentials are cleared immediately, even while the dialog is open.
    state.links[protocol] = ''
    await refreshState(page)
    await expect(dialog).toHaveCount(0)
    await expect(page.locator('.ticket-qr, .credential-link')).toHaveCount(0)
    expect(await printCount(page)).toBe(2)
  })
}

test('reduced motion shows a readable receipt without the printing animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const { state, dialog, image } = await openReceipt(page, 'reality')
  await expect(image).toBeVisible()
  expect(await decodeImage(image)).toBe(state.links.reality)
  expect(await dialog.locator('.ticket-paper').evaluate(element => getComputedStyle(element).animationName)).toBe('none')
  expect(await printCount(page)).toBe(0)
})
