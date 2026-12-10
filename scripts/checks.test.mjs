import assert from 'node:assert/strict'
import { test } from 'node:test'
import { findBadColours } from './check-palette.mjs'
import { findR23Problems } from './check-r23.mjs'

test('palette: token colours pass in any letter case', () => {
  assert.deepEqual(findBadColours('color: #232323; background: #8ee3a8; border: #FFF'), [])
})

test('palette: a colour outside the tokens fails', () => {
  assert.deepEqual(findBadColours('color: #1A73E8'), ['#1A73E8'])
  assert.deepEqual(findBadColours('color: #abc'), ['#abc'])
  assert.deepEqual(findBadColours('color: rgb(0, 0, 0)'), ['rgb()/hsl()'])
})

test('palette: an id that looks like a colour but is longer does not match', () => {
  assert.deepEqual(findBadColours('href="#232323abc"'), [])
})

test('r23: item actions fail', () => {
  for (const text of ['<button>List an item</button>', 'Claim this item', 'collect items', 'Remove item']) {
    assert.deepEqual(findR23Problems('web/src/screens/S02.tsx', text), ['item action text'])
  }
})

test('r23: read-only text passes', () => {
  for (const text of ['Read only · No item actions', 'Items listed in the week', 'Listed', 'Handed over (recorded)']) {
    assert.deepEqual(findR23Problems('web/src/screens/S02.tsx', text), [])
  }
})

test('r23: write methods fail, and POST passes only in an upload file', () => {
  assert.deepEqual(findR23Problems('web/src/a.ts', "fetch(u, { method: 'DELETE' })"), ['write method'])
  assert.deepEqual(findR23Problems('web/src/a.ts', "fetch(u, { method: 'POST' })"), [
    'POST outside the upload route',
  ])
  assert.deepEqual(findR23Problems('worker/src/upload.ts', "fetch(u, { method: 'POST' })"), [])
})

test('r23: a call to the resident API fails', () => {
  assert.deepEqual(findR23Problems('web/src/a.ts', "fetch('https://api.trucycle.co.uk/items')"), [
    'call to the resident API',
  ])
})

test('r23: a marked line passes', () => {
  assert.deepEqual(findR23Problems('web/src/a.ts', "'You cannot list an item here.' // r23-ok: notice"), [])
})
