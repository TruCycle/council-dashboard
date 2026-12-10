// KQ synthetic-preview acceptance. Missing dependencies or Chromium fail this
// run; they never turn acceptance into skipped tests. Build first: npm run build.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { after, before, test as nodeTest } from 'node:test'
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import axe from 'axe-core'
import { preview } from 'vite'

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, '../..')
const web = join(root, 'web')
const cases = JSON.parse(readFileSync(join(here, 'acceptance-cases.json'), 'utf8'))
const artifacts = process.env.KQ_ARTIFACTS ? resolve(process.env.KQ_ARTIFACTS) : mkdtempSync(join(tmpdir(), 'council-kq-'))
const port = Number(process.env.KQ_PORT ?? 4183)
const origin = `http://127.0.0.1:${port}`
const evidence = { origin, browser: 'Chromium', syntheticPreview: true, invocation: process.execArgv, expectedScreenCases: cases.screens.length * cases.viewports.length, plannedTests: [], testResults: [], failures: [], screens: [], interactions: [] }
let server
let browser

function test(name, run) {
  evidence.plannedTests.push(name)
  nodeTest(name, async () => {
    try {
      await run()
      evidence.testResults.push({ name, result: 'pass' })
    } catch (error) {
      evidence.testResults.push({ name, result: 'fail', error: error.stack ?? String(error) })
      throw error
    }
  })
}

async function saveFailure(page, error) {
  const file = `failure-${evidence.failures.length + 1}.png`
  let screenshot = null
  try { await page.screenshot({ path: join(artifacts, file), fullPage: true }); screenshot = file } catch { /* Keep the original failure if the page itself is unavailable. */ }
  evidence.failures.push({ url: page.url(), error: error.stack ?? String(error), screenshot })
}

function assertHealth(requests, errors) {
  assertRequests(requests)
  assert.deepEqual(errors, [], 'Unexpected browser console or page errors')
}

before(async () => {
  assert.ok(readFileSync(join(web, 'dist/data/index.json'), 'utf8'), 'A synthetic preview build is required: npm run build')
  mkdirSync(artifacts, { recursive: true })
  server = await preview({ root: web, configFile: join(web, 'vite.config.ts'), preview: { host: '127.0.0.1', port, strictPort: true } })
  browser = await chromium.launch()
  console.log(`KQ artifacts: ${artifacts}`)
})

after(async () => {
  await browser?.close()
  if (server) await new Promise((done, reject) => server.httpServer.close((error) => error ? reject(error) : done()))
  evidence.completeRun = evidence.testResults.length === evidence.plannedTests.length
  evidence.allTestsPassed = evidence.completeRun && evidence.testResults.every((result) => result.result === 'pass')
  evidence.screenCasesReached = evidence.screens.length
  writeFileSync(join(artifacts, 'results.json'), `${JSON.stringify(evidence, null, 2)}\n`)
  if (process.env.KQ_REPORT) {
    const report = resolve(process.env.KQ_REPORT)
    mkdirSync(dirname(report), { recursive: true })
    const lines = ['# KQ browser run', '', `Complete run: ${evidence.completeRun}. All selected checks passed: ${evidence.allTestsPassed}.`, `Executed ${evidence.testResults.length} of ${evidence.plannedTests.length} registered tests; screen cases reached: ${evidence.screenCasesReached}/${evidence.expectedScreenCases}.`, '', '| Check | Result |', '|---|---|', ...evidence.testResults.map((result) => `| ${result.name.replaceAll('|', '/')} | ${result.result} |`), '', 'Synthetic preview only. Automated axe results do not establish full WCAG conformance. Visual fidelity and deployed Worker isolation have separate evidence.']
    writeFileSync(report, `${lines.join('\n')}\n`)
  }
})

async function open(path, viewport = cases.viewports[0], { officer = false, smallCouncil = false } = {}) {
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce' })
  const requests = []
  const errors = []
  page.on('request', (request) => requests.push({ url: request.url(), method: request.method(), type: request.resourceType() }))
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (response) => {
    if (response.status() < 400) return
    if (officer && new URL(response.url()).pathname.endsWith('/operations.json') && response.status() === 404) return
    errors.push(`HTTP ${response.status()}: ${response.url()}`)
  })
  page.on('console', (message) => {
    if (!['error', 'warning'].includes(message.type())) return
    if (officer && message.location().url.endsWith('/operations.json') && message.text().includes('404')) return
    errors.push(`${message.type()}: ${message.text()} @ ${message.location().url}`)
  })
  if (officer) await page.route('**/data/*/operations.json', (route) => route.fulfill({ status: 404, body: 'Not found\n' }))
  if (smallCouncil) await page.route('**/data/*/leaderboard.json', async (route) => {
    const response = await route.fetch()
    const json = await response.json()
    json.council_position = null
    await route.fulfill({ response, json })
  })
  try {
  await page.goto(`${origin}${path}`)
  await page.waitForLoadState('networkidle')
  await page.getByRole('heading', { level: 1 }).waitFor()
  await page.evaluate(() => document.fonts.ready)
  // S18 intentionally demonstrates a load-error card alongside the other
  // states. Elsewhere this card means the actual screen failed to load.
  if (path !== '/states') assert.equal(await page.getByText('The data did not load', { exact: true }).count(), 0, `${path}: data failed`)
  assert.equal(await page.locator('vite-error-overlay').count(), 0, `${path}: framework overlay`)
  return { page, requests, errors }
  } catch (error) { await saveFailure(page, error); await page.close(); throw error }
}

function assertRequests(requests) {
  assert.ok(requests.length > 0)
  for (const request of requests) {
    assert.equal(new URL(request.url).origin, origin, `Outside request: ${request.url}`)
    assert.equal(request.method, 'GET', `Write request: ${request.url}`)
    assert.doesNotMatch(new URL(request.url).pathname, /^\/api(?:\/|$)/, 'The dashboard must not call a resident API')
  }
}

async function assertNoLabelOverlap(page, width) {
  // Leaflet positions new tooltips after the measure's layer is mounted.
  await page.waitForFunction(() => {
    const boxes = [...document.querySelectorAll('.tc-ward-tooltip')].map((label) => label.getBoundingClientRect())
    return boxes.length === 12 && new Set(boxes.map(({ x, y }) => `${x},${y}`)).size === boxes.length
  })
  const overlaps = await page.locator('.tc-ward-tooltip').evaluateAll((elements) => {
    const boxes = elements.map((element) => ({ name: element.querySelector('.tc-ward-name')?.textContent, box: element.getBoundingClientRect() }))
    const pairs = []
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j]
      const width = Math.min(a.box.right, b.box.right) - Math.max(a.box.left, b.box.left)
      const height = Math.min(a.box.bottom, b.box.bottom) - Math.max(a.box.top, b.box.top)
      if (width > 0.5 && height > 0.5) pairs.push({ first: a.name, second: b.name, width, height })
    }
    return pairs
  })
  assert.deepEqual(overlaps, [], `${width}px ward label boxes must not overlap`)
}

for (const viewport of cases.viewports) {
  for (const screen of cases.screens) {
    test(`${screen.id} ${viewport.width}px: content, overflow, console, requests and axe`, async () => {
      const { page, requests, errors } = await open(screen.path, viewport)
      try {
        assert.equal(new URL(page.url()).pathname, screen.path)
        assert.match(await page.title(), screen.id === 'S12' || screen.id === 'S13' ? /TruCycle staff console/ : /TruCycle council dashboard/)
        assert.equal(await page.getByRole('heading', { level: 1 }).count(), 1)
        assert.equal(await page.getByRole('heading', { level: 1 }).innerText(), screen.heading)
        if (screen.id === 'S11') {
          const states = page.getByRole('region', { name: 'Publication states' })
          const cards = await states.locator(':scope > section').all()
          assert.deepEqual(await states.getByRole('heading', { level: 2 }).allTextContents(), [
            'Not captured', 'Suppressed', 'No published snapshot',
          ])
          const bounds = []
          for (const card of cards) {
            assert.ok(await card.isVisible())
            bounds.push(await card.boundingBox())
          }
          assert.equal(bounds.length, 3)
          for (const [i, current] of bounds.entries()) {
            assert.ok(current && current.x >= 0 && current.x + current.width <= viewport.width + 1)
            if (i === 0) continue
            const previous = bounds[i - 1]
            if (viewport.width === 390) {
              assert.ok(current.y >= previous.y + previous.height, 'Mobile state cards stack without overlap')
            } else {
              assert.equal(current.y, previous.y, 'Desktop state cards share one row')
              assert.ok(current.x >= previous.x + previous.width)
            }
          }
          await states.screenshot({ path: join(artifacts, `S11-states-${viewport.width}.png`) })
        }
        assert.ok(await page.getByText(/Synthetic data/).first().isVisible())
        assert.ok(await page.getByText(/read.only/i).first().isVisible())
        const controls = await page.locator('button,[role="button"]').evaluateAll((buttons) =>
          buttons.flatMap((button) => [button.textContent ?? '', button.getAttribute('aria-label') ?? '']),
        )
        for (const label of controls) assert.doesNotMatch(label, /\b(list an item|claim|collect|reserve|book|delete|remove)\b/i, `${screen.id}: item-action control`)
        const dimensions = await page.evaluate(() => ({ viewport: innerWidth, page: document.documentElement.scrollWidth }))
        assert.ok(dimensions.page <= dimensions.viewport + 1, `${screen.id}: page overflow ${JSON.stringify(dimensions)}`)
        assertRequests(requests)
        assert.deepEqual(errors, [], `${screen.id}: browser errors`)
        await page.addScriptTag({ content: axe.source })
        const audit = await page.evaluate(async () => globalThis.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }))
        const violations = audit.violations.map(({ id, impact, help, nodes }) => ({ id, impact, help, targets: nodes.map((n) => n.target) }))
        const image = `${screen.id}-${viewport.width}.png`
        await page.screenshot({ path: join(artifacts, image), fullPage: true })
        evidence.screens.push({ screen: screen.id, path: screen.path, viewport, dimensions, requests: requests.length, browserErrors: errors, axeViolations: violations, screenshot: image })
        assert.deepEqual(violations, [], `${screen.id}: axe violations`)
        assertHealth(requests, errors)
      } catch (error) { await saveFailure(page, error); throw error } finally { await page.close() }
    })
  }
}

test('S2 keyboard: definition link opens and focuses the named entry', async () => {
  const { page, requests, errors } = await open('/')
  try {
    const definition = page.locator('main a[href^="/definitions#"]').first()
    const href = await definition.getAttribute('href')
    await definition.focus()
    await page.keyboard.press('Enter')
    await page.waitForURL(`**${href}`)
    await page.waitForFunction((id) => document.activeElement?.id === id, href.split('#')[1])
    const focus = await page.evaluate(() => ({ id: document.activeElement?.id, tag: document.activeElement?.tagName, heading: document.activeElement?.querySelector('h3')?.textContent }))
    assert.equal(focus.id, href.split('#')[1])
    assert.equal(focus.tag, 'ARTICLE')
    assert.ok(focus.heading?.trim(), 'The focus target contains the named definition heading')
    assertHealth(requests, errors)
    evidence.interactions.push({ id: 'S2-keyboard-definition', result: 'pass' })
  } catch (error) { await saveFailure(page, error); throw error } finally { await page.close() }
})

test('S11 mobile: the dictionary table scrolls locally and search preserves keyboard navigation', async () => {
  const { page, requests, errors } = await open('/definitions', cases.viewports[1])
  try {
    const index = page.getByRole('table', { name: 'Metric dictionary' })
    const search = page.getByRole('searchbox', { name: 'Search metrics' })
    const scrollRegion = page.getByRole('region', { name: 'Metric dictionary' })
    await scrollRegion.focus()
    await page.keyboard.press('ArrowRight')
    await page.waitForFunction(() => document.activeElement?.scrollLeft > 0)
    const initialRequests = requests.length
    await search.fill('zz-no-metric')
    await page.getByText('No matching metrics.', { exact: true }).waitFor()
    assert.equal(await index.count(), 0)
    await search.fill('c3')
    const link = index.getByRole('link')
    assert.equal(await link.count(), 1)
    assert.deepEqual(await index.getByRole('columnheader').allTextContents(), ['Metric', 'Meaning', 'Source', 'Known limits'])
    assert.equal(requests.length, initialRequests, 'Filtering the bundled index makes no network request')
    await search.scrollIntoViewIfNeeded()
    await page.screenshot({ path: join(artifacts, 'S11-search-390.png') })
    const href = await link.getAttribute('href')
    assert.ok(href?.startsWith('/definitions#'))
    await link.focus()
    await page.keyboard.press('Enter')
    await page.waitForURL(`**${href}`)
    await page.waitForFunction((id) => document.activeElement?.id === id, href.split('#')[1])
    assertHealth(requests, errors)
    evidence.interactions.push({ id: 'S11-mobile-metric-index', result: 'pass' })
  } catch (error) { await saveFailure(page, error); throw error } finally { await page.close() }
})

for (const viewport of cases.viewports) {
  test(`S7 ${viewport.width}px: labelled wards, keyboard selection, measure and table alternative`, async () => {
    const { page, requests, errors } = await open('/zones', viewport)
    try {
      await page.locator('path.tc-ward').first().waitFor()
      assert.equal(await page.locator('path.tc-ward').count(), 12)
      const names = await page.locator('.tc-ward-name').allTextContents()
      assert.equal(names.length, 12)
      for (const name of names) assert.ok(name.trim(), 'Every map ward has a name')
      await assertNoLabelOverlap(page, viewport.width)
      const rowButtons = page.getByRole('table', { name: 'Wards in a table' }).getByRole('button')
      const wardName = await rowButtons.first().innerText()
      assert.ok(names.includes(wardName))
      await rowButtons.first().focus()
      await page.keyboard.press('Enter')
      assert.equal(await rowButtons.first().getAttribute('aria-pressed'), 'true')
      const selected = page.getByRole('region', { name: 'Selected ward', exact: true })
      assert.ok(await selected.getByText(wardName, { exact: true }).isVisible())
      for (const measure of ['Listed', 'Handed over', 'Fly-tipping reports', 'Recycling point use']) {
        await page.getByRole('group', { name: 'Measure on the map' }).getByRole('button', { name: measure, exact: true }).click()
        const labels = await page.evaluate((label) => {
          const table = document.querySelector('table')
          const headings = [...table.querySelectorAll('thead th')].map((el) => el.textContent)
          const column = headings.indexOf(label)
          const rows = new Map([...table.querySelectorAll('tbody tr')].map((tr) => [tr.querySelector('th').textContent, tr.children[column].querySelector('[data-visible]')?.textContent]))
          return [...document.querySelectorAll('.tc-ward-label')].map((el) => {
            const name = el.querySelector('.tc-ward-name')?.textContent
            return { name, value: el.querySelector('.tc-ward-value')?.textContent, table: rows.get(name) }
          })
        }, measure)
        await assertNoLabelOverlap(page, viewport.width)
        assert.equal(labels.length, 12)
        for (const ward of labels) assert.equal(ward.value, ward.table, `${measure}: ${ward.name}`)
      }
      assert.equal(await page.locator('.leaflet-marker-icon, .leaflet-marker-shadow, .leaflet-tile, .leaflet-popup, .leaflet-container img, .leaflet-container image, .leaflet-container circle, .leaflet-container canvas, .leaflet-control-attribution').count(), 0)
      assert.equal(await page.locator('.leaflet-marker-pane > *, .leaflet-tile-pane > *, .leaflet-container a').count(), 0)
      const mapTabStops = await page.locator('.leaflet-container').evaluate((el) => [...el.querySelectorAll('[tabindex],a,button,input')].filter((node) => node.tabIndex >= 0).length + (el.tabIndex >= 0 ? 1 : 0))
      assert.equal(mapTabStops, 0, 'The table is the keyboard path')
      await page.screenshot({ path: join(artifacts, `S7-labels-selected-${viewport.width}.png`), fullPage: true })
      await page.getByRole('button', { name: 'Table only', exact: true }).focus()
      await page.keyboard.press('Enter')
      assert.equal(await page.locator('.leaflet-container').count(), 0)
      assert.ok(await page.getByRole('table', { name: 'Wards in a table' }).isVisible())
      assertRequests(requests)
      assert.deepEqual(errors, [])
      evidence.interactions.push({ id: 'S7-map-keyboard-table', width: viewport.width, result: 'pass' })
    } catch (error) { await saveFailure(page, error); throw error } finally { await page.close() }
  })
}

test('S7: zoom remains bounded to fitted wards plus one step', async () => {
  const { page, requests, errors } = await open('/zones')
  try {
    await page.locator('path.tc-ward').first().waitFor()
    const width = () => page.locator('path.tc-ward').evaluateAll((paths) => {
      const boxes = paths.map((path) => path.getBoundingClientRect())
      return Math.max(...boxes.map((b) => b.right)) - Math.min(...boxes.map((b) => b.left))
    })
    const fitted = await width()
    await page.locator('.leaflet-container').hover()
    await page.mouse.wheel(0, 4000)
    await page.waitForTimeout(500)
    assert.ok(await width() >= fitted - 1)
    await page.mouse.wheel(0, -6000)
    await page.waitForTimeout(500)
    assert.ok(await width() <= fitted * 2 + 2)
    assertHealth(requests, errors)
    evidence.interactions.push({ id: 'S7-bounded-zoom', result: 'pass' })
  } catch (error) { await saveFailure(page, error); throw error } finally { await page.close() }
})

test('S9 keyboard: template downloads; upload control remains absent', async () => {
  const { page, requests, errors } = await open('/council-data')
  try {
    assert.equal(await page.locator('input[type="file"],form').count(), 0)
    assert.equal(await page.getByRole('columnheader', { name: 'Council-supplied, not verified by TruCycle' }).count(), 1)
    assert.ok(await page.getByText('Uploads are not open in the pilot yet. The rules and the templates are here so that you can prepare your files.', { exact: true }).isVisible())
    const templates = page.locator('a[download][href^="/templates/"]')
    assert.equal(await templates.count(), 3)
    for (let i = 0; i < 3; i++) {
      const link = templates.nth(i)
      await link.focus()
      const downloadEvent = page.waitForEvent('download')
      await page.keyboard.press('Enter')
      const download = await downloadEvent
      const content = readFileSync(await download.path(), 'utf8')
      assert.ok(content.trim().includes(','))
      assert.equal(content.trim().split(/\r?\n/).length, 1, 'Template is header-only')
    }
    assertRequests(requests)
    assert.deepEqual(errors, [])
    evidence.interactions.push({ id: 'S9-keyboard-templates', result: 'pass' })
  } catch (error) { await saveFailure(page, error); throw error } finally { await page.close() }
})

test('S10: CSV download contains published suppression and provenance', async () => {
  const { page, requests, errors } = await open('/exports')
  try {
    const requestsBeforeDownload = requests.length
    const downloadEvent = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Download CSV', exact: true }).click()
    const download = await downloadEvent
    assert.match(download.suggestedFilename(), /\.csv$/)
    const content = readFileSync(await download.path(), 'utf8')
    assert.match(content, /Suppressed/)
    assert.match(content, /snapshot|source|TruCycle/i)
    assert.equal(requests.length, requestsBeforeDownload, 'The in-browser CSV download must not send a request')
    assert.ok(await page.getByRole('status').filter({ hasText: 'Downloaded' }).isVisible())
    assertRequests(requests)
    assert.deepEqual(errors, [])
    evidence.interactions.push({ id: 'S10-csv', result: 'pass', file: download.suggestedFilename() })
  } catch (error) { await saveFailure(page, error); throw error } finally { await page.close() }
})

test('Officer UI: staff screens and menu remain unavailable after operations 404', async () => {
  for (const path of ['/staff/operations', '/staff/admin']) {
    const { page, requests, errors } = await open(path, cases.viewports[0], { officer: true })
    try {
      assert.ok(await page.getByText('Not available', { exact: true }).isVisible())
      assert.equal(await page.getByRole('link', { name: 'Operations', exact: true }).count(), 0)
      assert.equal(await page.getByRole('link', { name: 'Admin', exact: true }).count(), 0)
      assert.deepEqual(errors, [])
      assertHealth(requests, errors)
    } catch (error) { await saveFailure(page, error); throw error } finally { await page.close() }
  }
  evidence.interactions.push({ id: 'officer-ui-404', result: 'pass', note: 'Response simulation; Worker isolation is tested separately.' })
})

test('S1: council continue navigation opens Overview; no password control', async () => {
  const { page, requests, errors } = await open('/sign-in')
  try {
    assert.equal(await page.locator('input[type="password"]').count(), 0)
    await page.getByRole('link', { name: 'Continue with your council account' }).click()
    await page.getByRole('heading', { level: 1, name: 'Overview' }).waitFor()
    await page.waitForLoadState('networkidle')
    assertHealth(requests, errors)
    evidence.interactions.push({ id: 'S1-continue', result: 'pass', note: 'Static navigation only; Access sign-in is outside this preview.' })
  } catch (error) { await saveFailure(page, error); throw error } finally { await page.close() }
})

test('S17: accounts board stays off and council position is hidden below five councils', async () => {
  const { page, requests, errors } = await open('/leaderboard')
  try {
    assert.ok(await page.getByText('7 of 12 councils', { exact: true }).isVisible())
    assert.ok(await page.getByText('Quartile 3 of 4', { exact: true }).isVisible())
    assert.equal(await page.getByRole('heading', { name: 'Accounts', exact: true }).count(), 0)
    assert.equal(await page.getByRole('table', { name: 'Accounts', exact: true }).count(), 0)
    assertHealth(requests, errors)
  } catch (error) { await saveFailure(page, error); throw error } finally { await page.close() }
  const small = await open('/leaderboard', cases.viewports[0], { smallCouncil: true })
  try {
    assert.ok(await small.page.getByText('Shown when 5 or more councils take part', { exact: true }).isVisible())
    assert.equal(await small.page.getByText(/Quartile \d of 4/).count(), 0)
    assert.equal(await small.page.getByText(/\d+ of \d+ councils/).count(), 0)
    assertHealth(small.requests, small.errors)
    evidence.interactions.push({ id: 'S17-flags-cohort', result: 'pass', note: 'Small-cohort UI response simulation; builder threshold is tested separately.' })
  } catch (error) { await saveFailure(small.page, error); throw error } finally { await small.page.close() }
})

test('R-24: source logo matches the live asset provenance', async () => {
  const logo = readFileSync(join(web, 'src/assets/logo.svg'), 'utf8').replace(/\r\n/g, '\n')
  assert.equal(createHash('sha256').update(logo).digest('hex'), 'fd767c2b3a35e199be46409fea2f25dbc31c1cdce3eb54f5ba8ab9f1c535b1e1')
})

test('R-27: fly-tipping states weekly and not for dispatch', async () => {
  const { page, requests, errors } = await open('/fly-tipping')
  try {
    assert.ok(await page.getByText('Weekly, not live. Not for dispatch.', { exact: true }).isVisible())
    assertHealth(requests, errors)
    evidence.interactions.push({ id: 'R27-weekly-not-dispatch', result: 'pass' })
  } catch (error) { await saveFailure(page, error); throw error } finally { await page.close() }
})
