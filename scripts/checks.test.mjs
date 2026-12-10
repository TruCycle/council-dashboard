import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findBundleProblems } from './check-bundle.mjs'
import { findBadColours, findSourceProblems } from './check-palette.mjs'
import { findR23Problems } from './check-r23.mjs'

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
  assert.deepEqual(findR23Problems(DATA, "fetch(u, { method: 'POST' })"), ['write method in the data module'])
})

test('r23: an outside address fails everywhere, and a namespace passes', () => {
  assert.deepEqual(findR23Problems(DATA, "fetch('https://example.com/collect')"), ['outside address'])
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
