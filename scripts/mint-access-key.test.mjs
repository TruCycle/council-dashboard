import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildAccessKeyBundle } from './mint-access-key.mjs'

const HERE = dirname(fileURLToPath(import.meta.url))

test('mint-access-key: produces valid hashed secret line and high-entropy secret', () => {
  const nowMs = Date.parse('2026-12-14T20:00:00Z')
  const bundle = buildAccessKeyBundle({
    id: 'tester-demo',
    council: 'council-a',
    role: 'officer',
    days: 14,
    origin: 'https://dashboard.trucycle.co.uk',
    nowMs,
  })
  assert.equal(bundle.keyId, 'tester-demo')
  assert.ok(bundle.secret.length >= 40)
  assert.equal(bundle.expiresAtIso, '2026-12-28T20:00:00Z')
  assert.equal(bundle.bearerToken, `tester-demo.${bundle.secret}`)
  const expectedHash = createHash('sha256').update(bundle.secret, 'utf8').digest('hex')
  assert.equal(bundle.workerSecretEntry, `tester-demo:${expectedHash}=council-a:officer@2026-12-28T20:00:00Z`)
})

test('mint-access-key: refuses unsafe inputs, bad origins, and trailing characters in --days', () => {
  for (const bad of [
    { id: 'bad.dot', council: 'council-a' },
    { id: 'x', council: 'council-a' },
    { id: 'valid-id', council: '../council-b' },
    { id: 'valid-id', council: 'council-a', role: 'admin' },
    { id: 'valid-id', council: 'council-a', days: 0 },
    { id: 'valid-id', council: 'council-a', origin: 'http://dashboard.trucycle.co.uk' },
  ]) {
    assert.throws(() => buildAccessKeyBundle(bad))
  }
  assert.throws(() =>
    execFileSync(
      process.execPath,
      [join(HERE, 'mint-access-key.mjs'), '--id', 'valid-id', '--council', 'council-a', '--days', '14abc'],
      { stdio: 'pipe' },
    ),
  )
})
