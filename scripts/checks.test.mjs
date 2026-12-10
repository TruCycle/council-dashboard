import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findBundleProblems, namesOfOtherCouncils } from './check-bundle.mjs'
import { checkCss, findBadColours, findSourceProblems } from './check-palette.mjs'
import { findDataFileProblems, findR23Problems, findUploadModuleProblems } from './check-r23.mjs'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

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
