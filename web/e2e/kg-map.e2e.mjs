// Browser test of silo KG (S5, S6, S7, S8, S16) on the BUILT app.
// It is not part of `npm run check`: it needs a browser (Playwright with
// Chromium). Silo KQ owns the end-to-end suite and can adopt it.
//
// Usage, from the repository root:
//   npm run build
//   node --test web/e2e/kg-map.e2e.mjs
//   KG_SHOTS=<folder> node --test web/e2e/kg-map.e2e.mjs   (also saves screenshots)
//
// It starts `vite preview` on 127.0.0.1, opens each screen, and logs every
// request of the page. The map of S7 must make no request outside the same
// origin, and no request for a tile or an image.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const web = join(dirname(fileURLToPath(import.meta.url)), '..')
const PORT = 4179
const ORIGIN = `http://127.0.0.1:${PORT}`

let playwright
try {
  playwright = require('playwright')
} catch {
  playwright = null
}

let server
let browser

async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    try {
      const page = await browser.newPage()
      const reply = await page.goto(`${ORIGIN}/data/index.json`)
      await page.close()
      if (reply && reply.ok()) return
    } catch {
      // Not up yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 200))
  }
  throw new Error('vite preview did not start')
}

before(async () => {
  if (!playwright) return
  server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    cwd: web,
    stdio: 'ignore',
  })
  browser = await playwright.chromium.launch()
  await waitForServer()
})

after(async () => {
  await browser?.close()
  server?.kill()
})

/** Opens a page of the app and logs every request it makes. */
async function open(path, viewport = { width: 1440, height: 1100 }) {
  const page = await browser.newPage({ viewport })
  const requests = []
  page.on('request', (r) => requests.push({ url: r.url(), verb: r.method(), type: r.resourceType() }))
  await page.goto(`${ORIGIN}${path}`)
  await page.getByRole('heading', { level: 2 }).first().waitFor()
  return { page, requests }
}

const skip = playwright ? false : 'Playwright is not installed'

test('S7: the map makes no request outside the same origin, and none for a tile or an image', { skip }, async () => {
  const { page, requests } = await open('/zones')
  await page.locator('path.tc-ward').first().waitFor()
  // Move, zoom and click the map, then wait: a lazy tile or icon would load now.
  const map = page.locator('.leaflet-container')
  await map.hover()
  await page.mouse.wheel(0, -400)
  await page.mouse.wheel(0, 800)
  await page.locator('path.tc-ward').nth(3).click({ force: true })
  await page.waitForTimeout(600)
  assert.ok(requests.length > 0)
  for (const r of requests) {
    assert.ok(r.url.startsWith(`${ORIGIN}/`), `outside request: ${r.url}`)
    assert.equal(r.verb, 'GET', r.url)
    assert.notEqual(r.type, 'image', `image request: ${r.url}`)
    assert.doesNotMatch(r.url, /tile|\.png|\.jpe?g|\.webp|marker|layers/i)
  }
  // Every request is the page, a built asset, or a published file under /data/.
  const paths = requests.map((r) => new URL(r.url).pathname)
  for (const p of paths) assert.match(p, /^(\/zones|\/assets\/[\w.-]+|\/data\/[\w.-]+(\/[\w.-]+)?)$/, p)
  assert.ok(paths.some((p) => p.startsWith('/data/') && p.endsWith('/boundary.geojson')))
  await page.close()
})

test('S7: no pin, marker, tile, popup or image layer; no attribution link; no tab stop in the map', { skip }, async () => {
  const { page } = await open('/zones')
  await page.locator('path.tc-ward').first().waitFor()
  const counts = await page.evaluate(() => ({
    wards: document.querySelectorAll('path.tc-ward').length,
    other: document.querySelectorAll(
      '.leaflet-marker-icon, .leaflet-marker-shadow, .leaflet-tile, .leaflet-popup, .leaflet-container img, .leaflet-container image, .leaflet-container circle, .leaflet-container canvas',
    ).length,
    markerPane: document.querySelector('.leaflet-marker-pane')?.children.length ?? 0,
    tilePane: document.querySelector('.leaflet-tile-pane')?.children.length ?? 0,
    links: document.querySelectorAll('.leaflet-container a').length,
    attribution: document.querySelectorAll('.leaflet-control-attribution').length,
  }))
  assert.deepEqual(counts, { wards: 12, other: 0, markerPane: 0, tilePane: 0, links: 0, attribution: 0 })
  // Tab through the whole page: the focus never goes into the map.
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab')
    const inMap = await page.evaluate(() => Boolean(document.activeElement?.closest('.leaflet-container')))
    assert.equal(inMap, false, `tab stop ${i} is in the map`)
  }
  await page.close()
})

test('S7: each map value is in the table; a suppressed ward shows "Suppressed" and no number', { skip }, async () => {
  const { page } = await open('/zones')
  for (const measure of ['Listed', 'Handed over', 'Fly-tipping reports', 'Recycling point use']) {
    await page.getByRole('group', { name: 'Measure on the map' }).getByRole('button', { name: measure }).click()
    await page.waitForTimeout(100)
    const result = await page.evaluate((m) => {
      const table = document.querySelector('table')
      const headers = [...table.querySelectorAll('thead th')].map((h) => h.textContent)
      const column = headers.indexOf(m)
      const rows = new Map(
        [...table.querySelectorAll('tbody tr')].map((tr) => [
          tr.querySelector('th').textContent,
          tr.children[column].querySelector('[data-visible]').textContent,
        ]),
      )
      return [...document.querySelectorAll('.tc-ward-label')].map((l) => {
        const code = l.getAttribute('data-zone')
        const path = document.querySelector(`path.tc-ward[data-zone="${code}"]`)
        const name = l.querySelector('.tc-ward-name')?.textContent ?? ''
        const value = l.querySelector('.tc-ward-value')?.textContent ?? l.textContent
        return { code, name, label: value, cls: path?.getAttribute('class') ?? '', names: [...rows.keys()], rows: [...rows] }
      })
    }, measure)
    assert.equal(result.length, 12, measure)
    const tableRows = new Map(result[0].rows)
    let suppressed = 0
    for (const ward of result) {
      assert.ok(ward.name.length > 0, `${measure}: ward ${ward.code} has no name on map`)
      assert.equal(tableRows.get(ward.name), ward.label, `${measure}: map value ${ward.label} for ${ward.name} does not match table`)
      if (ward.cls.includes('tc-ward-suppressed')) {
        suppressed += 1
        assert.equal(ward.label, 'Suppressed')
      }
      if (ward.label === 'Suppressed') assert.match(ward.cls, /tc-ward-suppressed/)
      if (ward.label === 'Suppressed') assert.doesNotMatch(ward.label, /\d/)
    }
    if (measure === 'Listed') assert.ok(suppressed > 0, 'the showcase has suppressed wards')
  }
  await page.close()
})

test('S7: the zoom stops at the fitted wards, and goes in by one step at most', { skip }, async () => {
  const { page } = await open('/zones')
  await page.locator('path.tc-ward').first().waitFor()
  const width = () =>
    page.evaluate(() => {
      const boxes = [...document.querySelectorAll('path.tc-ward')].map((p) => p.getBoundingClientRect())
      return Math.max(...boxes.map((b) => b.right)) - Math.min(...boxes.map((b) => b.left))
    })
  const fitted = await width()
  const map = page.locator('.leaflet-container')
  await map.hover()
  for (let i = 0; i < 4; i++) {
    await page.mouse.wheel(0, 600)
    await page.waitForTimeout(400)
  }
  assert.ok((await width()) >= fitted - 1, 'zoomed out beyond the wards')
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, -600)
    await page.waitForTimeout(400)
  }
  const zoomed = await width()
  assert.ok(zoomed <= fitted * 2 + 2, `zoomed in more than one step: ${fitted} to ${zoomed}`)
  await page.close()
})

test('S5, S6, S8, S16: only same-origin GET requests', { skip }, async () => {
  for (const path of ['/exchange-flows', '/outcomes/stayed-with-owner', '/fly-tipping', '/bulky-waste-chain']) {
    const { page, requests } = await open(path)
    await page.waitForTimeout(300)
    for (const r of requests) {
      assert.ok(r.url.startsWith(`${ORIGIN}/`), `${path}: outside request ${r.url}`)
      assert.equal(r.verb, 'GET')
    }
    await page.close()
  }
})

test('screenshots (only with KG_SHOTS)', { skip: skip || (process.env.KG_SHOTS ? false : 'KG_SHOTS is not set') }, async () => {
  const dir = process.env.KG_SHOTS
  mkdirSync(dir, { recursive: true })
  const shots = [
    ['S05-exchange-flows', '/exchange-flows'],
    ['S06-stayed-with-owner', '/outcomes/stayed-with-owner'],
    ['S07-zones', '/zones'],
    ['S08-fly-tipping', '/fly-tipping'],
    ['S16-bulky-waste-chain', '/bulky-waste-chain'],
  ]
  for (const [name, path] of shots) {
    const { page } = await open(path)
    if (path === '/zones') {
      await page.locator('path.tc-ward').first().waitFor()
      await page.getByRole('button', { name: 'Alder Green' }).click()
    }
    await page.waitForTimeout(400)
    await page.screenshot({ path: join(dir, `${name}.png`), fullPage: true })
    await page.close()
  }
  const { page } = await open('/zones', { width: 390, height: 900 })
  await page.getByRole('button', { name: 'Table only' }).click()
  await page.screenshot({ path: join(dir, 'S07-zones-table-only-mobile.png'), fullPage: true })
  await page.close()
})
