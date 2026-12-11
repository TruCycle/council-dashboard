// End-to-end acceptance suite for Silo KQ (DEP-339).
// Verifies all 16 screens from tests/e2e/acceptance-cases.json against the
// built web/dist app (`npm run build` must run first):
// - 1440px desktop layout, single h1, zero console/page/HTTP errors
// - 390px mobile layout with zero horizontal overflow
// - WCAG 2.2 AA scan via axe-core on every screen
// - Same-origin GET-only requests (no outside host, no tile/image requests)
// - Keyboard navigation on S2, S7 and S9
// - S7 Leaflet map privacy, ward names + values (KQ-01, R-28), suppression and zoom cap
// - Rules R-23 to R-28, S10 in-browser CSV export and officer 404 staff guard
// - Footer support pages (P1–P3): shell checks, no snapshot request, no form
// - Every response carries the Worker security headers (worker/src/headers.ts),
//   so each screen runs under the production CSP; any CSP violation, also of
//   the report-only Trusted Types policy, fails (review 10)
//
// KQ_ENFORCE_TRUSTED_TYPES=1 also puts require-trusted-types-for 'script' in
// the enforced policy: a local trial of Trusted Types enforcement.
//
// Usage:
//   npm run build
//   KQ_TOOLS_DIR=/tmp/e2e-tools KQ_REPORT=/tmp/kq-report.md npm run test:e2e
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { after, before, test } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '..', '..')
const web = join(root, 'web')
const casesPath = join(here, 'acceptance-cases.json')
const cases = JSON.parse(readFileSync(casesPath, 'utf8'))
// The headers of the Worker, from its source (Node strips the types).
const { SECURITY_HEADERS } = await import(pathToFileURL(join(root, 'worker', 'src', 'headers.ts')).href)
const ENFORCE_TRUSTED_TYPES = process.env.KQ_ENFORCE_TRUSTED_TYPES === '1'

/** The Worker security headers, lower case; with KQ_ENFORCE_TRUSTED_TYPES, Trusted Types are enforced too. */
function workerHeaders() {
  const headers = Object.fromEntries(Object.entries(SECURITY_HEADERS).map(([k, v]) => [k.toLowerCase(), v]))
  if (ENFORCE_TRUSTED_TYPES) headers['content-security-policy'] += "; require-trusted-types-for 'script'"
  return headers
}

/**
 * Records each CSP violation of the page, enforced or report-only. Each one
 * goes to the test at once (the binding `__kqCspReport`), so a reload or a
 * navigation cannot erase it (review 11 F-2). `window.__kqCsp` keeps a copy
 * for a person who debugs the page.
 */
const CSP_RECORDER = `window.__kqCsp = [];
document.addEventListener('securitypolicyviolation', (e) => {
  const text = (e.disposition || '') + ' ' + e.effectiveDirective + ' ' + (e.blockedURI || '') + ' ' + (e.sample || '');
  window.__kqCsp.push(text);
  if (typeof window.__kqCspReport === 'function') window.__kqCspReport(text);
});`

/** The CSP violations of each page that the test has not read yet, kept outside the page. */
const cspStores = new WeakMap()

/** Gives every response of the page the Worker headers, and records CSP violations. */
async function withWorkerHeaders(page) {
  const store = []
  cspStores.set(page, store)
  await page.exposeBinding('__kqCspReport', (_source, text) => void store.push(String(text)))
  await page.addInitScript(CSP_RECORDER)
  await page.route('**/*', async (route) => {
    // An outside request never leaves the test machine; the tests still see it (the request event comes first).
    if (!route.request().url().startsWith(`${ORIGIN}/`)) {
      await route.abort('blockedbyclient').catch(() => undefined)
      return
    }
    let response
    try {
      response = await route.fetch()
    } catch {
      // The server is not up yet (waitForServer), or the page has closed.
      await route.abort().catch(() => undefined)
      return
    }
    await route.fulfill({ response, headers: { ...response.headers(), ...workerHeaders() } }).catch(() => undefined)
  })
  return page
}

/**
 * Loads axe-core into the page by evaluation. A script tag would be an inline
 * script, which the Worker CSP (script-src 'self') blocks.
 */
async function injectAxe(page) {
  await page.evaluate(readFileSync(axePath, 'utf8'))
}

/**
 * The report-only Trusted Types reports that Leaflet 1.9 makes today. They are
 * why Trusted Types are not enforced yet: enforced, the first one throws when
 * the bundle loads, and no screen renders (review 10, local trial).
 * - leaflet-src.js `Browser.svg` probe: `div.innerHTML = '<svg/>'`
 * - leaflet-src.js `Control.Scale`: `scale.innerHTML = text` ("1 km", "500 m")
 */
const KNOWN_LEAFLET_REPORTS = [
  /^report require-trusted-types-for trusted-types-sink Element innerHTML\|<svg\/>$/,
  /^report require-trusted-types-for trusted-types-sink Element innerHTML\|\d+ (?:m|km|ft|mi)$/,
]

/**
 * The CSP violations of the page since the last call, over every load of the
 * page, without the known Leaflet reports. The page reports each one to the
 * test as it happens, so a later reload does not lose it.
 */
async function cspViolations(page) {
  const store = cspStores.get(page)
  if (!store) return ['recorder missing']
  // A report sent just before this call is still on its way: let it arrive.
  await page.waitForTimeout(50).catch(() => undefined)
  const all = store.splice(0)
  return all.map((v) => v.trim()).filter((v) => !KNOWN_LEAFLET_REPORTS.some((re) => re.test(v)))
}

const PORT = 4181
const ORIGIN = `http://127.0.0.1:${PORT}`
const EXPECTED_LOGO_SHA256 = 'fd767c2b3a35e199be46409fea2f25dbc31c1cdce3eb54f5ba8ab9f1c535b1e1'
const FORBIDDEN_BUTTON_TEXT = /\b(list an item|claim|collect|reserve|book|delete|remove)\b/i

const toolsRequire = process.env.KQ_TOOLS_DIR
  ? createRequire(join(resolve(process.env.KQ_TOOLS_DIR), 'package.json'))
  : createRequire(import.meta.url)

let playwright = null
let axePath = null
try {
  playwright = toolsRequire('playwright')
  axePath = toolsRequire.resolve('axe-core/axe.min.js')
} catch {
  playwright = null
  axePath = null
}

let server = null
let browser = null
const screenRecords = new Map(
  [...cases.screens, ...(cases.supportPages ?? [])].map((s) => [
    s.id,
    {
      id: s.id,
      path: s.path,
      heading: s.heading,
      desktop: 'Not run',
      mobile: 'Not run',
      axe: 'Not run',
      sameOrigin: 'Not run',
    },
  ]),
)
const ruleRecords = new Map(cases.rules.map((r) => [r.id, 'Not run']))

async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    try {
      const page = await browser.newPage()
      const reply = await page.goto(`${ORIGIN}/data/index.json`)
      await page.close()
      if (reply && reply.ok()) return
    } catch {
      // Server not ready yet.
    }
    await new Promise((r) => setTimeout(r, 200))
  }
  throw new Error('vite preview did not start')
}

function buildReportMarkdown() {
  const lines = [
    '## Silo KQ Acceptance Run Summary',
    '',
    '| Screen | Route | Heading | 1440px | 390px no-overflow | WCAG 2.2 AA (axe) | Same-origin GET |',
    '|---|---|---|---|---|---|---|',
  ]
  for (const r of screenRecords.values()) {
    lines.push(`| ${r.id} | \`${r.path}\` | ${r.heading} | ${r.desktop} | ${r.mobile} | ${r.axe} | ${r.sameOrigin} |`)
  }
  lines.push('', '| Rule | Verdict |', '|---|---|')
  for (const [id, verdict] of ruleRecords.entries()) {
    lines.push(`| ${id} | ${verdict} |`)
  }
  const notRun = Array.isArray(cases.notAutomated) ? cases.notAutomated : []
  if (notRun.length > 0) {
    lines.push('', '| Check | Verdict |', '|---|---|')
    for (const item of notRun) lines.push(`| ${item} | Not run |`)
  }
  lines.push('')
  return lines.join('\n')
}

before(async () => {
  if (!playwright || !axePath) {
    if (process.env.CI) {
      throw new Error('Playwright and axe-core are required in CI (set KQ_TOOLS_DIR or install them).')
    }
    return
  }
  const viteCandidates = [
    join(root, 'node_modules', 'vite', 'bin', 'vite.js'),
    join(web, 'node_modules', 'vite', 'bin', 'vite.js'),
  ]
  const viteBin = viteCandidates.find((p) => existsSync(p))
  if (!viteBin) throw new Error('vite binary not found in node_modules')
  server = spawn(process.execPath, [viteBin, 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
    cwd: web,
    stdio: 'ignore',
  })
  browser = await playwright.chromium.launch()
  // Review 10: each page gets the Worker headers (CSP, report-only Trusted Types).
  const newPage = browser.newPage.bind(browser)
  browser.newPage = async (options) => withWorkerHeaders(await newPage(options))
  await waitForServer()
})

after(async () => {
  await browser?.close()
  server?.kill()
  const report = buildReportMarkdown()
  if (process.env.KQ_REPORT) {
    mkdirSync(dirname(resolve(process.env.KQ_REPORT)), { recursive: true })
    writeFileSync(resolve(process.env.KQ_REPORT), report)
  }
  if (playwright && axePath) console.log(report)
})

/** Opens a screen, waits for data/loading to settle, and captures console/network telemetry. */
async function openScreen(screenDef, viewport = { width: 1440, height: 1100 }) {
  const page = await browser.newPage({ viewport })
  const requests = []
  const failedResponses = []
  const consoleErrors = []
  const pageErrors = []

  page.on('request', (req) => requests.push({ url: req.url(), method: req.method(), type: req.resourceType() }))
  page.on('response', (res) => {
    if (res.status() >= 400) failedResponses.push({ url: res.url(), status: res.status() })
  })
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text())
  })
  page.on('pageerror', (err) => pageErrors.push(err.message))

  await page.goto(`${ORIGIN}${screenDef.path}`)
  await page.getByRole('heading', { level: 1, name: screenDef.heading }).waitFor()
  await page.waitForFunction(() => !document.querySelector('[role="status"] .tc-shimmer-block'))
  if (screenDef.path === '/zones') {
    await page.locator('path.tc-ward').first().waitFor()
  } else if (screenDef.path !== '/sign-in') {
    await page.locator('main h2').first().waitFor()
  }

  const violations = await cspViolations(page)
  assert.deepEqual(violations, [], `${screenDef.id} CSP violations: ${violations.join('; ')}`)
  return { page, requests, failedResponses, consoleErrors, pageErrors }
}

function assertCleanNetwork(screenDef, requests, failedResponses, consoleErrors, pageErrors) {
  assert.deepEqual(consoleErrors, [], `${screenDef.id} console errors: ${consoleErrors.join('; ')}`)
  assert.deepEqual(pageErrors, [], `${screenDef.id} page errors: ${pageErrors.join('; ')}`)
  assert.deepEqual(failedResponses, [], `${screenDef.id} failed responses: ${JSON.stringify(failedResponses)}`)
  assert.ok(requests.length > 0, `${screenDef.id} made no requests`)
  for (const r of requests) {
    assert.ok(r.url.startsWith(`${ORIGIN}/`), `${screenDef.id} outside request: ${r.url}`)
    assert.equal(r.method, 'GET', `${screenDef.id} non-GET request: ${r.method} ${r.url}`)
    assert.doesNotMatch(new URL(r.url).pathname, /^\/api(\/|$)/, `${screenDef.id} hit /api: ${r.url}`)
  }
}

const skip = !process.env.CI && (!playwright || !axePath) ? 'Playwright/axe-core not installed' : false

test('All 16 screens (1440px): single h1, clean telemetry, R-23 UI check, WCAG 2.2 AA', { skip }, async () => {
  const shotsDir = process.env.KQ_SHOTS ? resolve(process.env.KQ_SHOTS) : null
  if (shotsDir) mkdirSync(shotsDir, { recursive: true })

  for (const s of cases.screens) {
    const { page, requests, failedResponses, consoleErrors, pageErrors } = await openScreen(s, { width: 1440, height: 1100 })
    assertCleanNetwork(s, requests, failedResponses, consoleErrors, pageErrors)
    screenRecords.get(s.id).sameOrigin = 'Pass'

    const summary = await page.evaluate(() => {
      const h1s = [...document.querySelectorAll('h1')].map((h) => h.textContent?.trim())
      const overflow = document.documentElement.scrollWidth - window.innerWidth
      const bodyText = document.body.innerText
      const buttonLabels = [...document.querySelectorAll('button, [role="button"]')].map((el) =>
        (el.getAttribute('aria-label') || el.textContent || '').trim(),
      )
      return { h1s, overflow, bodyText, buttonLabels }
    })

    assert.equal(summary.h1s.length, 1, `${s.id} expected 1 h1, got ${summary.h1s.length}`)
    assert.equal(summary.h1s[0], s.heading, `${s.id} h1 mismatch`)
    assert.ok(summary.overflow <= 0, `${s.id} 1440px horizontal overflow: ${summary.overflow}px`)
    assert.match(summary.bodyText, /Synthetic data/i, `${s.id} missing Synthetic data banner`)
    assert.match(summary.bodyText, /Read only/i, `${s.id} missing Read only notice`)
    if (s.id !== 'S18') {
      assert.doesNotMatch(summary.bodyText, /We could not load this week/i, `${s.id} showed error card`)
    }
    for (const label of summary.buttonLabels) {
      assert.doesNotMatch(label, FORBIDDEN_BUTTON_TEXT, `${s.id} forbidden button label: ${label}`)
    }
    screenRecords.get(s.id).desktop = 'Pass'

    await injectAxe(page)
    const axeResults = await page.evaluate(async () => {
      return await globalThis.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
      })
    })
    assert.equal(
      axeResults.violations.length,
      0,
      `${s.id} axe violations:\n${axeResults.violations
        .map((v) => `- ${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
        .join('\n')}`,
    )
    screenRecords.get(s.id).axe = 'Pass (0 violations)'

    if (shotsDir) {
      await page.screenshot({ path: join(shotsDir, `${s.id}-1440.png`), fullPage: true })
    }
    await page.close()
  }
  ruleRecords.set('R-23', 'Pass')
})

test('All 16 screens (390px): no sideways scroll and same-origin GET only', { skip }, async () => {
  const shotsDir = process.env.KQ_SHOTS ? resolve(process.env.KQ_SHOTS) : null
  if (shotsDir) mkdirSync(shotsDir, { recursive: true })

  for (const s of cases.screens) {
    const { page, requests, failedResponses, consoleErrors, pageErrors } = await openScreen(s, { width: 390, height: 900 })
    assertCleanNetwork(s, requests, failedResponses, consoleErrors, pageErrors)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    assert.ok(overflow <= 0, `${s.id} 390px sideways scroll: ${overflow}px`)
    screenRecords.get(s.id).mobile = 'Pass (0px overflow)'

    if (shotsDir) {
      await page.screenshot({ path: join(shotsDir, `${s.id}-390.png`), fullPage: true })
    }
    await page.close()
  }
})

test('Keyboard pass on S2, S7 and S9', { skip }, async () => {
  // S2: Tab reaches links and Enter on a Definition link lands on its Definitions anchor.
  {
    const s2 = cases.screens.find((s) => s.id === 'S2')
    const { page } = await openScreen(s2)
    await page.keyboard.press('Tab')
    const focused = await page.evaluate(() => document.activeElement?.tagName ?? '')
    assert.notEqual(focused, 'BODY', 'S2 first Tab stayed on BODY')
    const defLink = page.locator('main').getByRole('link', { name: /Definition/i }).first()
    const href = await defLink.getAttribute('href')
    assert.ok(href && href.includes('/definitions#'), `unexpected definition href: ${href}`)
    await defLink.focus()
    await page.keyboard.press('Enter')
    await page.getByRole('heading', { level: 1, name: 'Definitions' }).waitFor()
    const hashId = href.split('#')[1]
    assert.ok(await page.locator(`[id="${hashId}"]`).count(), `missing definition anchor #${hashId}`)
    await page.close()
  }

  // S7: Never tabs into map; keyboard toggles Table only, switches measures, selects a ward in table.
  {
    const s7 = cases.screens.find((s) => s.id === 'S7')
    const { page } = await openScreen(s7)
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab')
      const inMap = await page.evaluate(() => Boolean(document.activeElement?.closest('.leaflet-container')))
      assert.equal(inMap, false, `tab stop ${i} entered the map`)
    }
    const tableOnly = page.getByRole('button', { name: 'Table only' })
    await tableOnly.focus()
    await page.keyboard.press('Enter')
    assert.equal(await tableOnly.getAttribute('aria-pressed'), 'true')
    assert.equal(await page.locator('.leaflet-container').count(), 0)
    await page.keyboard.press('Enter')
    await page.locator('path.tc-ward').first().waitFor()

    const handedOver = page.getByRole('group', { name: 'Measure on the map' }).getByRole('button', { name: 'Handed over' })
    await handedOver.focus()
    await page.keyboard.press('Enter')
    assert.equal(await handedOver.getAttribute('aria-pressed'), 'true')

    const firstWardBtn = page.getByRole('table', { name: 'Wards in a table' }).getByRole('button').first()
    const wardName = (await firstWardBtn.textContent())?.trim() ?? ''
    await firstWardBtn.focus()
    await page.keyboard.press('Enter')
    const regionText = await page.getByRole('region', { name: 'Selected ward' }).innerText()
    assert.ok(regionText.includes(wardName), `Selected ward panel missing ${wardName}`)
    await page.close()
  }

  // S9: CSV templates are keyboard-reachable, Council-supplied column is separate, upload form is off.
  {
    const s9 = cases.screens.find((s) => s.id === 'S9')
    const { page } = await openScreen(s9)
    assert.equal(await page.locator('input[type="file"]').count(), 0, 'upload input present while flag is off')
    const links = await page.locator('a[download]').evaluateAll((els) => els.map((e) => e.getAttribute('href')))
    assert.deepEqual(links, [
      '/templates/bulky_waste_collections.csv',
      '/templates/flytipping_clearance.csv',
      '/templates/reuse_shop_tonnage.csv',
    ])
    assert.equal(await page.getByRole('columnheader', { name: 'Council-supplied, not verified by TruCycle' }).count(), 1)
    const bodyText = await page.locator('main').innerText()
    assert.ok(bodyText.includes('Uploads are not open in the pilot yet'))
    await page.locator('a[download]').first().focus()
    const focusedHref = await page.evaluate(() => document.activeElement?.getAttribute('href') ?? '')
    assert.equal(focusedHref, '/templates/bulky_waste_collections.csv')
    await page.close()
  }
})

test('S7 Leaflet map privacy, ward-name + value parity (KQ-01, R-28), suppression and zoom cap', { skip }, async () => {
  const s7 = cases.screens.find((s) => s.id === 'S7')
  const { page, requests } = await openScreen(s7)
  const map = page.locator('.leaflet-container')
  await map.hover()
  await page.mouse.wheel(0, -400)
  await page.mouse.wheel(0, 800)
  await page.locator('path.tc-ward').nth(3).click({ force: true })
  await page.waitForTimeout(400)

  for (const r of requests) {
    assert.ok(r.url.startsWith(`${ORIGIN}/`), `outside request: ${r.url}`)
    assert.equal(r.method, 'GET')
    assert.notEqual(r.type, 'image', `image request: ${r.url}`)
    assert.doesNotMatch(r.url, /tile|\.png|\.jpe?g|\.webp|marker|layers/i)
  }

  const domCounts = await page.evaluate(() => ({
    wards: document.querySelectorAll('path.tc-ward').length,
    other: document.querySelectorAll(
      '.leaflet-marker-icon, .leaflet-marker-shadow, .leaflet-tile, .leaflet-popup, .leaflet-container img, .leaflet-container image, .leaflet-container circle, .leaflet-container canvas',
    ).length,
    markerPane: document.querySelector('.leaflet-marker-pane')?.children.length ?? 0,
    tilePane: document.querySelector('.leaflet-tile-pane')?.children.length ?? 0,
    links: document.querySelectorAll('.leaflet-container a').length,
    attribution: document.querySelectorAll('.leaflet-control-attribution').length,
  }))
  assert.deepEqual(domCounts, { wards: 12, other: 0, markerPane: 0, tilePane: 0, links: 0, attribution: 0 })

  for (const measure of ['Listed', 'Handed over', 'Fly-tipping reports', 'Recycling point use']) {
    await page.getByRole('group', { name: 'Measure on the map' }).getByRole('button', { name: measure }).click()
    await page.waitForTimeout(100)
    const wards = await page.evaluate((m) => {
      const table = document.querySelector('table')
      const headers = [...table.querySelectorAll('thead th')].map((h) => h.textContent)
      const col = headers.indexOf(m)
      const rows = Object.fromEntries(
        [...table.querySelectorAll('tbody tr')].map((tr) => [
          tr.querySelector('th').textContent,
          tr.children[col].querySelector('[data-visible]').textContent,
        ]),
      )
      return [...document.querySelectorAll('.tc-ward-label')].map((l) => {
        const code = l.getAttribute('data-zone')
        const path = document.querySelector(`path.tc-ward[data-zone="${code}"]`)
        const name = l.querySelector('.tc-ward-name')?.textContent?.trim() ?? ''
        const value = l.querySelector('.tc-ward-value')?.textContent?.trim() ?? ''
        return { code, name, value, cls: path?.getAttribute('class') ?? '', expected: rows[name] }
      })
    }, measure)

    assert.equal(wards.length, 12, measure)
    for (const w of wards) {
      assert.ok(w.name.length > 0, `${measure}: missing ward name for ${w.code}`)
      assert.equal(w.value, w.expected, `${measure}: map value "${w.value}" != table value "${w.expected}" for ${w.name}`)
      if (w.cls.includes('tc-ward-suppressed')) {
        assert.equal(w.value, 'Suppressed')
        assert.doesNotMatch(w.value, /\d/)
      }
    }
  }

  const wardBoxWidth = () =>
    page.evaluate(() => {
      const boxes = [...document.querySelectorAll('path.tc-ward')].map((p) => p.getBoundingClientRect())
      return Math.max(...boxes.map((b) => b.right)) - Math.min(...boxes.map((b) => b.left))
    })
  const fitted = await wardBoxWidth()
  await map.hover()
  for (let i = 0; i < 4; i++) {
    await page.mouse.wheel(0, 600)
    await page.waitForTimeout(300)
  }
  assert.ok((await wardBoxWidth()) >= fitted - 1, 'zoomed out past fitted wards')
  for (let i = 0; i < 6; i++) {
    await page.mouse.wheel(0, -600)
    await page.waitForTimeout(300)
  }
  const zoomed = await wardBoxWidth()
  assert.ok(zoomed <= fitted * 2 + 2, `zoomed in more than one step: ${fitted} to ${zoomed}`)
  await page.close()
  ruleRecords.set('R-28', 'Pass')
})

test('Rules R-24, R-25, R-26, R-27, S10 CSV export and officer 404 staff guard', { skip }, async () => {
  // R-24 here is the logo hash only. Palette is check:palette. Pixel comparison
  // against PRD section 21 is KQ-03 and is listed under notAutomated.
  const logoLf = readFileSync(join(web, 'src', 'assets', 'logo.svg'), 'utf8').replace(/\r\n/g, '\n')
  const logoSha = createHash('sha256').update(logoLf).digest('hex')
  assert.equal(logoSha, EXPECTED_LOGO_SHA256)
  ruleRecords.set('R-24', 'Pass (logo hash only)')

  // R-25: S10 CSV export happens in-browser without sending any request.
  {
    const s10 = cases.screens.find((s) => s.id === 'S10')
    const { page, requests } = await openScreen(s10)
    const countBefore = requests.length
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download CSV' }).click(),
    ])
    assert.match(download.suggestedFilename(), /\.csv$/)
    assert.equal(requests.length, countBefore, 'S10 CSV download sent a network request')
    await page.close()
    ruleRecords.set('R-25', 'Pass')
  }

  // R-26: S17 shows position and quartile only when >= 5 councils, hides when < 5, and keeps accounts board off.
  {
    const s17 = cases.screens.find((s) => s.id === 'S17')
    const { page } = await openScreen(s17)
    const text = await page.locator('main').innerText()
    assert.ok(text.includes('7 of 12 councils'))
    assert.ok(text.includes('Quartile 3 of 4'))
    assert.equal(await page.getByRole('table', { name: 'Accounts' }).count(), 0)
    await page.close()

    const smallPage = await browser.newPage({ viewport: { width: 1440, height: 1100 } })
    await smallPage.route('**/leaderboard.json', async (route) => {
      const response = await route.fetch()
      const json = await response.json()
      json.council_position = null
      await route.fulfill({ response, json })
    })
    await smallPage.goto(`${ORIGIN}${s17.path}`)
    await smallPage.getByRole('heading', { level: 1, name: s17.heading }).waitFor()
    await smallPage.waitForFunction(() => !document.querySelector('[role="status"] .tc-shimmer-block'))
    await smallPage.locator('main h2').first().waitFor()
    const smallText = await smallPage.locator('main').innerText()
    assert.ok(smallText.includes('Shown when 5 or more councils take part'))
    assert.doesNotMatch(smallText, /\d+ of \d+ councils/)
    await smallPage.close()
    ruleRecords.set('R-26', 'Pass')
  }

  // R-27: S8 displays the exact weekly non-dispatch banner.
  {
    const s8 = cases.screens.find((s) => s.id === 'S8')
    const { page } = await openScreen(s8)
    const text = await page.locator('main').innerText()
    assert.ok(text.includes('Weekly, not live. Not for dispatch.'))
    await page.close()
    ruleRecords.set('R-27', 'Pass')
  }

  // Staff guard: officer receives 404 on operations.json -> Not available on S12 and S13.
  for (const id of ['S12', 'S13']) {
    const def = cases.screens.find((s) => s.id === id)
    const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } })
    await page.route('**/operations.json', (route) => route.fulfill({ status: 404, body: 'Not found' }))
    await page.goto(`${ORIGIN}${def.path}`)
    await page.getByRole('heading', { level: 1, name: 'Not available' }).waitFor()
    assert.equal(await page.getByRole('table').count(), 0)
    await page.close()
  }
})

test('Footer support pages: no snapshot request, no form, no sideways scroll, WCAG 2.2 AA', { skip }, async () => {
  const pages = cases.supportPages
  assert.ok(Array.isArray(pages) && pages.length === 3, 'acceptance-cases.json must list the three footer pages')

  for (const s of pages) {
    for (const viewport of cases.viewports) {
      const { page, requests, failedResponses, consoleErrors, pageErrors } = await openScreen(s, viewport)
      assertCleanNetwork(s, requests, failedResponses, consoleErrors, pageErrors)
      const record = screenRecords.get(s.id)
      record.sameOrigin = 'Pass (no /data request)'
      const dataRequests = requests.filter((r) => new URL(r.url).pathname.startsWith('/data/'))
      assert.deepEqual(dataRequests, [], `${s.id} loaded a snapshot: ${JSON.stringify(dataRequests)}`)

      const summary = await page.evaluate(() => {
        const h1s = [...document.querySelectorAll('h1')].map((h) => h.textContent?.trim())
        const overflow = document.documentElement.scrollWidth - window.innerWidth
        const bodyText = document.body.innerText
        const controls = document.querySelectorAll('form, input, textarea, select, button[type="submit"]').length
        const mailto = [...document.querySelectorAll('a[href]')].filter((a) =>
          (a.getAttribute('href') || '').toLowerCase().startsWith('mailto:'),
        ).length
        return { h1s, overflow, bodyText, controls, mailto }
      })

      assert.equal(summary.h1s.length, 1, `${s.id} expected 1 h1`)
      assert.equal(summary.h1s[0], s.heading, `${s.id} h1 mismatch`)
      assert.ok(summary.overflow <= 0, `${s.id} ${viewport.width}px overflow: ${summary.overflow}px`)
      assert.match(summary.bodyText, /Synthetic data/i, `${s.id} missing Synthetic data banner`)
      assert.match(summary.bodyText, /Read only/i, `${s.id} missing Read only notice`)
      assert.equal(summary.controls, 0, `${s.id} has a form or a send control`)
      assert.equal(summary.mailto, 0, `${s.id} has a mailto link`)
      assert.doesNotMatch(summary.bodyText, /built by another silo/i, `${s.id} is still a placeholder`)
      if (viewport.width === 1440) record.desktop = 'Pass'
      if (viewport.width === 390) record.mobile = 'Pass (0px overflow)'

      if (viewport.width === 1440) {
        await injectAxe(page)
        const axeResults = await page.evaluate(async () => {
          return await globalThis.axe.run(document, {
            runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
          })
        })
        assert.equal(
          axeResults.violations.length,
          0,
          `${s.id} axe violations:\n${axeResults.violations
            .map((v) => `- ${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)
            .join('\n')}`,
        )
        record.axe = 'Pass (0 violations)'
      }
      await page.close()
    }
  }
})

test('KQ-03 screen gaps: zone filter, S5 and S8 tiles, S7 scale and north arrow, S10 pickers, S11 table', { skip }, async () => {
  const runAxe = async (page, id) => {
    await injectAxe(page)
    const results = await page.evaluate(async () =>
      globalThis.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }),
    )
    assert.equal(
      results.violations.length,
      0,
      `${id} axe violations:\n${results.violations.map((v) => `- ${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`).join('\n')}`,
    )
  }

  // Gap 1 and gap 3 on S7: the zone picker by keyboard, the scale bar, the north arrow and the export link.
  {
    const s7 = cases.screens.find((s) => s.id === 'S7')
    const { page, requests, failedResponses, consoleErrors, pageErrors } = await openScreen(s7)
    const scale = (await page.locator('.leaflet-control-scale-line').innerText()).trim()
    assert.match(scale, /^\d+ (m|km)$/, `scale bar text: ${scale}`)
    assert.equal(await page.locator('[data-north-arrow]').count(), 1)
    assert.equal(await page.getByRole('link', { name: 'Export the zones as CSV' }).getAttribute('href'), '/exports?content=zones')

    const picker = page.getByRole('button', { name: 'Zone All zones' })
    await picker.focus()
    await page.keyboard.press('Enter')
    assert.equal(await picker.getAttribute('aria-expanded'), 'true')
    await runAxe(page, 'S7 with the zone picker open')
    await page.keyboard.press('ArrowDown')
    const wardName = await page.evaluate(() => document.activeElement?.textContent?.trim() ?? '')
    await page.keyboard.press('Enter')
    const rows = page.getByRole('table', { name: 'Wards in a table' }).locator('tbody tr')
    assert.equal(await rows.count(), 1)
    assert.equal((await rows.first().locator('th').innerText()).trim(), wardName)
    assert.equal(await page.getByRole('table', { name: 'Wards in a table' }).locator('tfoot').count(), 0)
    assertCleanNetwork(s7, requests, failedResponses, consoleErrors, pageErrors)
    await page.close()
  }

  // Gap 2: S5 channel tiles. Gap 4: S8 tiles, with the banner kept.
  {
    const { page } = await openScreen(cases.screens.find((s) => s.id === 'S5'))
    assert.equal(await page.getByRole('region', { name: 'Exchanges by channel this week' }).getByRole('heading', { level: 2 }).count(), 4)
    await page.close()
  }
  {
    const { page } = await openScreen(cases.screens.find((s) => s.id === 'S8'))
    const tiles = page.getByRole('region', { name: 'Fly-tipping reports in summary' })
    assert.equal(await tiles.getByRole('heading', { level: 2 }).count(), 3)
    assert.ok((await page.locator('main').innerText()).includes('Weekly, not live. Not for dispatch.'))
    await page.close()
  }

  // Gap 5: S10 pickers. The zones table from the S7 link, made in the browser with no request.
  {
    const s10 = cases.screens.find((s) => s.id === 'S10')
    const { page, requests } = await openScreen({ ...s10, path: '/exports?content=zones' })
    assert.equal(await page.getByRole('button', { name: 'Table Zones' }).count(), 1)
    const snapshot = page.getByRole('button', { name: /^Snapshot / })
    await snapshot.click()
    assert.equal(await page.getByRole('list', { name: 'Snapshot' }).getByRole('button').count(), 1)
    await runAxe(page, 'S10 with the snapshot picker open')
    await page.keyboard.press('Escape')
    const before = requests.length
    const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download CSV' }).click()])
    assert.match(download.suggestedFilename(), /_zones\.csv$/)
    assert.equal(requests.length, before, 'S10 CSV download sent a network request')
    await page.close()
  }

  // Gap 6: S11 summary table and group picker.
  {
    const { page } = await openScreen(cases.screens.find((s) => s.id === 'S11'))
    const table = page.getByRole('table', { name: 'All definitions' })
    const all = await table.locator('tbody tr').count()
    assert.ok(all > 0)
    await page.getByRole('button', { name: 'Group All groups' }).click()
    await page.getByRole('list', { name: 'Group' }).getByRole('button', { name: 'Rates' }).click()
    const rates = await table.locator('tbody tr').count()
    assert.ok(rates > 0 && rates < all, `group filter rows: ${rates} of ${all}`)
    assert.equal(await page.locator('article').count(), all)
    await page.close()
  }
})

// --- Review 10, step 4: click through the app; no request leaves, no write --------

/** Everything a user can click: links, buttons, controls with a role, and the map wards. */
const CLICKABLE = 'a[href], button, [role="button"], [role="link"], [role="tab"], [role="menuitem"], summary, path.tc-ward'

/** The two roles that the e2e server can show: staff (operations.json answers) and officer (the Worker hint, and a 404). */
const ROLES = {
  staff: async () => undefined,
  officer: async (page) => {
    await page.route('**/data/index.json', async (route) => {
      const response = await route.fetch()
      await route.fulfill({ response, headers: { ...response.headers(), ...workerHeaders(), 'x-council-role': 'officer' } })
    })
    await page.route('**/operations.json', (route) => route.fulfill({ status: 404, body: 'Not found', headers: workerHeaders() }))
  },
}

/** Path and query of an in-app address, or null when it leaves the app. The hash is dropped. */
function appRoute(url) {
  const u = new URL(url, ORIGIN)
  return u.origin === ORIGIN ? `${u.pathname}${u.search}` : null
}

/** Waits until the screen of the route has loaded: its h1, no loading block, the wards of S7. */
async function waitForScreen(page, route) {
  await page.locator('h1').first().waitFor({ timeout: 15000 })
  await page.waitForFunction(() => !document.querySelector('[role="status"] .tc-shimmer-block'))
  if (route.startsWith('/zones')) await page.locator('path.tc-ward').first().waitFor({ timeout: 15000 })
}

/** Opens a route and waits until its screen has loaded. */
async function loadRoute(page, route) {
  await page.goto(`${ORIGIN}${route}`)
  await waitForScreen(page, route)
}

/** The number of controls on the screen once it stays the same for three reads in a row. */
async function settledControlCount(page, timeout = 8000) {
  let last = -1
  let same = 0
  const end = Date.now() + timeout
  while (Date.now() < end) {
    const n = await page.locator(CLICKABLE).count()
    if (n === last) {
      same += 1
      if (same >= 3) return n
    } else {
      last = n
      same = 0
    }
    await page.waitForTimeout(100)
  }
  return last
}

/** True when the screen shows `count` controls within the time. */
async function hasControlCount(page, count, timeout = 10000) {
  return page
    .waitForFunction(([selector, n]) => document.querySelectorAll(selector).length === n, [CLICKABLE, count], { timeout })
    .then(() => true)
    .catch(() => false)
}

/**
 * Brings the page back to the screen of the route, with the same controls as
 * when it was first loaded (review 11 F-2): history first, then a fresh load.
 * Returns the number of controls found when they are not the same.
 */
async function backToScreen(page, route, count) {
  if (appRoute(page.url()) === route && (await page.locator(CLICKABLE).count()) === count) return null
  if (appRoute(page.url()) !== route) await page.goBack().catch(() => null)
  if (appRoute(page.url()) === route) {
    await waitForScreen(page, route).catch(() => undefined)
    if (await hasControlCount(page, count, 5000)) return null
  }
  // The screen is not back, or a click changed its controls (a toggle): load it again.
  await loadRoute(page, route)
  if (await hasControlCount(page, count)) return null
  return page.locator(CLICKABLE).count()
}

test('Behaviour: every route of each role, every link and button clicked; no outside request or navigation, GET only', { skip }, async () => {
  const seeds = [...cases.screens, ...(cases.supportPages ?? [])].map((s) => s.path).concat(['/no-such-route'])
  const problems = []
  const stats = {}
  // Each role at desktop width; staff at phone width too, for the controls that only a small screen shows.
  for (const [role, width] of [['staff', 1440], ['officer', 1440], ['staff', 390]]) {
    const setUp = ROLES[role]
    const run = `${role} ${width}px`
    const page = await browser.newPage({ viewport: { width, height: width > 500 ? 1100 : 900 } })
    await setUp(page)
    const context = page.context()
    let where = ''
    const record = (what) => problems.push(`${run} ${where}: ${what}`)
    page.on('request', (req) => {
      const url = req.url()
      if (url.startsWith(`blob:${ORIGIN}/`) || url.startsWith('data:')) return
      if (!url.startsWith(`${ORIGIN}/`)) record(`outside request ${req.method()} ${url}`)
      if (req.method() !== 'GET') record(`non-GET request ${req.method()} ${url}`)
    })
    page.on('framenavigated', (frame) => {
      const url = frame.url()
      if (frame === page.mainFrame() && url !== 'about:blank' && appRoute(url) === null) record(`navigation to ${url}`)
    })
    context.on('page', (other) => record(`new window ${other.url()}`))
    page.on('dialog', (dialog) => void dialog.dismiss())
    // A second channel: Chromium logs each blocked request of the enforced CSP.
    page.on('console', (msg) => {
      if (msg.type() === 'error' && /Content Security Policy/.test(msg.text()) && !/\[Report Only\]/.test(msg.text())) record(`CSP console error: ${msg.text().slice(0, 200)}`)
    })

    const queue = [...seeds]
    const visited = new Set()
    let clicked = 0
    let skipped = 0
    let repeated = 0
    const seenLinks = new Set()
    while (queue.length) {
      const route = queue.shift()
      if (visited.has(route)) continue
      visited.add(route)
      where = route
      await loadRoute(page, route)
      // Every link of the screen stays in the app; each one is a route to visit.
      // A `download` link is a file, not a route: it is clicked below, not visited.
      const links = await page.locator('a[href]').evaluateAll((as) => as.map((a) => ({ href: a.href, file: a.hasAttribute('download') })))
      for (const { href, file } of links) {
        if (href.startsWith(`blob:${ORIGIN}/`)) continue
        const next = appRoute(href)
        if (next === null) record(`link that leaves the app: ${href}`)
        else if (!file && !visited.has(next)) queue.push(next)
      }
      // Review 11 F-2: the count of a screen that has finished loading; each return to it must show the same count.
      const count = await settledControlCount(page)
      for (let i = 0; i < count; i++) {
        // Back to the screen after a link took the page elsewhere, or a click changed its controls.
        const found = await backToScreen(page, route, count)
        if (found !== null) {
          record(`the screen came back with ${found} controls, not ${count}; control #${i} and later not clicked`)
          break
        }
        const target = page.locator(CLICKABLE).nth(i)
        // A missing control is a failure: the test would not know what it did not click.
        if ((await target.count()) === 0) {
          record(`control #${i} of ${count} is missing`)
          continue
        }
        if (!(await target.isVisible()) || (await target.isDisabled().catch(() => false))) {
          skipped += 1
          continue
        }
        // A link with the same markup as one already clicked (the menu and footer of every screen) is clicked once per role.
        const markup = await target.evaluate((e) => (e.tagName === 'A' ? e.outerHTML : null))
        if (markup !== null && seenLinks.has(markup)) {
          repeated += 1
          continue
        }
        if (markup !== null) seenLinks.add(markup)
        try {
          await target.click({ timeout: 3000 })
        } catch {
          // Something covers it (an open menu): reload the screen and try once more.
          await loadRoute(page, route)
          try {
            await page.locator(CLICKABLE).nth(i).click({ timeout: 3000 })
          } catch {
            // A control shown only on focus (the skip link): the keyboard activates it.
            try {
              await page.locator(CLICKABLE).nth(i).focus({ timeout: 3000 })
              await page.keyboard.press('Enter')
            } catch (error) {
              record(`could not click ${await page.locator(CLICKABLE).nth(i).evaluate((e) => e.outerHTML.slice(0, 80)).catch(() => `#${i}`)}: ${String(error).split('\n')[0]}`)
              continue
            }
          }
        }
        clicked += 1
        await page.waitForTimeout(80)
        await page.keyboard.press('Escape').catch(() => undefined)
        const next = appRoute(page.url())
        if (next !== null && !visited.has(next)) queue.push(next)
      }
      const violations = await cspViolations(page)
      if (violations.length) record(`CSP violations: ${violations.join('; ')}`)
    }
    await page.waitForTimeout(300)
    where = 'end'
    const late = await cspViolations(page)
    if (late.length) record(`CSP violations: ${late.join('; ')}`)
    for (const seed of seeds) if (!visited.has(seed)) problems.push(`${run}: route not visited: ${seed}`)
    stats[run] = { routes: visited.size, clicked, repeated, skipped }
    await page.close()
  }
  console.log(`# behaviour: ${JSON.stringify(stats)}`)
  assert.deepEqual(problems, [], problems.join('\n'))
  for (const [role, s] of Object.entries(stats)) {
    assert.ok(s.routes >= seeds.length, `${role}: only ${s.routes} routes`)
    assert.ok(s.clicked >= 50, `${role}: only ${s.clicked} clicks`)
  }
  ruleRecords.set('R-23', 'Pass')
})
