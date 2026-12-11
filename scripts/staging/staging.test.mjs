// Tests of the owner-run staging scripts. No network: the upload script runs
// in --dry-run only, and the smoke test runs against a local mock server.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after, before, describe, test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { SNAPSHOT_FOLDER_FILES, checkBucket, planUpload, wranglerArgs } from './upload-snapshots.mjs'
import { headerProblems, main as smokeMain, makeRedactor, readInputs } from './smoke.mjs'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))
const VITE_NODE = join(ROOT, 'node_modules', 'vite-node', 'vite-node.mjs')
const UPLOAD = join(ROOT, 'scripts', 'staging', 'upload-snapshots.mjs')

function viteNode(args) {
  const result = spawnSync(process.execPath, [VITE_NODE, ...args], { cwd: ROOT, encoding: 'utf8' })
  assert.equal(result.status, 0, result.stderr)
  return result.stdout
}

describe('upload-snapshots', () => {
  let built
  before(() => {
    built = mkdtempSync(join(tmpdir(), 'staging-upload-test-'))
    viteNode([join(ROOT, 'scripts', 'write-snapshots.ts'), built])
  })
  after(() => rmSync(built, { recursive: true, force: true }))

  function copy() {
    const dir = mkdtempSync(join(tmpdir(), 'staging-upload-case-'))
    cpSync(built, dir, { recursive: true })
    const { plan } = planUpload(dir)
    const snapshotId = plan[0].key.split('/')[2]
    return { dir, snapshotId }
  }

  function runCli(args) {
    // PATH is empty: the dry run cannot start npx or wrangler even by mistake.
    return spawnSync(process.execPath, [UPLOAD, ...args], { cwd: ROOT, encoding: 'utf8', env: { PATH: '' } })
  }

  test('the key list is exactly the keys that the Worker reads, index.json last', () => {
    const { council, plan } = planUpload(built)
    assert.equal(council, 'council-a')
    const snapshotId = plan[0].key.split('/')[2]
    const worker = JSON.parse(viteNode([join(ROOT, 'scripts', 'staging', 'worker-keys.ts'), council, snapshotId]))
    assert.deepEqual([...plan.map((p) => p.key)].sort(), [...worker.keys].sort())
    assert.equal(plan.at(-1).key, 'snapshots/council-a/index.json')
    assert.deepEqual(SNAPSHOT_FOLDER_FILES, [...worker.snapshotFiles, 'boundary.geojson'])
    assert.ok(plan.some((p) => p.key.endsWith('/boundary.geojson') && p.contentType === 'application/geo+json'))
  })

  test('--dry-run prints every key and file and uploads nothing', () => {
    const result = runCli(['--dry-run', '--from', built, 'council-snapshots-staging'])
    assert.equal(result.status, 0, result.stderr)
    const keys = result.stdout.split('\n').filter((l) => l.trim().startsWith('snapshots/')).map((l) => l.trim().split(/\s+/)[0])
    assert.equal(keys.length, 14)
    assert.equal(keys.at(-1), 'snapshots/council-a/index.json')
    assert.match(result.stdout, /Dry run: nothing was uploaded\./)
    for (const line of result.stdout.split('\n').filter((l) => l.trim().startsWith('snapshots/'))) assert.match(line, /<-\s+\S/)
  })

  test('--dry-run with no --from builds the showcase itself', () => {
    const result = runCli(['--dry-run', 'council-snapshots-staging'])
    assert.equal(result.status, 0, result.stderr)
    assert.match(result.stdout, /Dry run: 14 objects for council-a to bucket council-snapshots-staging\./)
  })

  test('refuses a snapshot that is not marked synthetic', () => {
    const { dir, snapshotId } = copy()
    const path = join(dir, snapshotId, 'manifest.json')
    const manifest = JSON.parse(readFileSync(path, 'utf8'))
    for (const value of [false, undefined, 'true']) {
      writeFileSync(path, JSON.stringify({ ...manifest, synthetic: value }))
      const result = runCli(['--dry-run', '--from', dir, 'council-snapshots-staging'])
      assert.equal(result.status, 2, `synthetic ${String(value)}`)
      assert.match(result.stderr, /not marked synthetic/)
      assert.doesNotMatch(result.stdout, /snapshots\//)
    }
    rmSync(dir, { recursive: true, force: true })
  })

  test('refuses an unknown file, a missing file, another council and a stray folder', () => {
    const cases = [
      [(d, s) => writeFileSync(join(d, s, 'notes.txt'), 'x'), /unknown file/],
      [(d, s) => unlinkSync(join(d, s, 'boundary.geojson')), /missing file/],
      [
        (d, s) => {
          const p = join(d, s, 'manifest.json')
          const m = JSON.parse(readFileSync(p, 'utf8'))
          writeFileSync(p, JSON.stringify({ ...m, council: { ...m.council, id: 'council-b' } }))
        },
        /another council/,
      ],
      [(d) => cpSync(join(d, 'index.json'), join(d, 'extra.json')), /unknown entry/],
      [(d, s) => writeFileSync(join(d, s, 'flows.json'), '{not json'), /not valid JSON/],
    ]
    for (const [mutate, message] of cases) {
      const { dir, snapshotId } = copy()
      mutate(dir, snapshotId)
      const result = runCli(['--dry-run', '--from', dir, 'council-snapshots-staging'])
      assert.equal(result.status, 2, String(message))
      assert.match(result.stderr, message)
      rmSync(dir, { recursive: true, force: true })
    }
  })

  test('refuses a placeholder or bad bucket name, and no bucket', () => {
    for (const bucket of ['replace-me-council-snapshots-staging', 'Bad_Bucket', 'ab', '<SNAPSHOTS_BUCKET>']) {
      assert.throws(() => checkBucket(bucket))
      const result = runCli(['--dry-run', '--from', built, bucket])
      assert.equal(result.status, 2, bucket)
    }
    assert.equal(runCli(['--dry-run', '--from', built]).status, 2)
    assert.equal(checkBucket('council-snapshots-staging'), 'council-snapshots-staging')
  })

  test('the wrangler command writes to the remote bucket at the exact key', () => {
    const args = wranglerArgs('council-snapshots-staging', { key: 'snapshots/council-a/index.json', file: '/x/index.json', contentType: 'application/json' })
    assert.deepEqual(args.slice(1, 5), ['r2', 'object', 'put', 'council-snapshots-staging/snapshots/council-a/index.json'])
    assert.ok(args.includes('--remote'))
  })
})

// ---- smoke.mjs against a local mock of the edge and the Worker ----

const SNAP = '2026-11-30-r1'
const TOKEN_A = { id: 'smoke-test-client-a.access', secret: 'smoke-test-secret-a-0001' }
const TOKEN_B = { id: 'smoke-test-client-b.access', secret: 'smoke-test-secret-b-0002' }
const SECURITY = {
  'Cache-Control': 'private, no-store',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; frame-ancestors 'none'",
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
}

/**
 * A mock of Cloudflare Access and the Worker. `bad` turns on faults that the
 * smoke test must catch. Every answer echoes the credentials it got in its
 * body, so a test can prove that the smoke output never shows them.
 */
function startMock(bad = {}) {
  const server = createServer((req, res) => {
    const id = req.headers['cf-access-client-id']
    const secret = req.headers['cf-access-client-secret']
    const echo = `seen ${id ?? ''} ${secret ?? ''}`
    const headers = { ...SECURITY }
    if (bad.weakCsp) headers['Content-Security-Policy'] = "default-src 'self'"
    if (bad.cors) {
      headers['Access-Control-Allow-Origin'] = '*'
      headers[`Access-Control-${TOKEN_A.secret}`] = 'x'
    }
    const send = (status, body, extra = {}) => {
      res.writeHead(status, { ...headers, ...extra })
      res.end(req.method === 'HEAD' ? undefined : body)
    }
    let council = null
    if (id === TOKEN_A.id && secret === TOKEN_A.secret) council = 'council-a'
    if (id === TOKEN_B.id && secret === TOKEN_B.secret) council = 'council-b'
    if (!council && !bad.openEdge) {
      if (id) return send(403, `Forbidden ${echo}`)
      return send(302, '', { Location: 'https://example-team.cloudflareaccess.com/cdn-cgi/access/login/staging' })
    }
    council ??= 'council-a'
    if (!(req.method === 'GET' || req.method === 'HEAD')) {
      if (bad.upload && req.method === 'POST') return send(200, 'stored')
      if (bad.upload404 && req.method === 'POST') return send(404, `Not found ${echo}`, { Allow: 'GET, HEAD' })
      if (bad.preflight204 && req.method === 'OPTIONS') return send(204, '')
      return send(405, `Method not allowed ${echo}`, { Allow: 'GET, HEAD' })
    }
    const path = req.url.split('?')[0]
    const json = { 'Content-Type': 'application/json; charset=utf-8' }
    if (path === '/data/index.json') {
      if (council === 'council-b' && !bad.leakB) return send(404, `Not found ${echo}`)
      return send(200, JSON.stringify({ council_id: 'council-a', snapshots: [{ snapshot_id: SNAP }], note: echo }), json)
    }
    if (path === `/data/${SNAP}/manifest.json` && council === 'council-a') {
      return send(200, JSON.stringify({ synthetic: !bad.notSynthetic, council: { id: 'council-a' }, snapshot_id: SNAP }), json)
    }
    if (bad.operations200 && path === `/data/${SNAP}/operations.json`) return send(200, JSON.stringify({ council_id: 'council-a', rows: [] }), json)
    // A refused probe whose body still holds data of another council.
    if (bad.leakName && path.includes('council-b')) return send(404, 'Not found: council-b')
    if (bad.leakId && path.includes('council-b')) return send(404, JSON.stringify({ council_id: 'x' }), json)
    if (bad.traversal && path.includes('council-b')) return send(200, JSON.stringify({ council_id: 'council-b' }), json)
    if (path === '/') return send(200, `<!doctype html><title>app</title>${echo}`, { 'Content-Type': 'text/html' })
    return send(404, `Not found ${echo}`)
  })
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)))
}

function envFor(server, extra = {}) {
  return {
    STAGING_HOST: `127.0.0.1:${server.address().port}`,
    SMOKE_ALLOW_HTTP_LOCALHOST: '1',
    CF_ACCESS_CLIENT_ID_A: TOKEN_A.id,
    CF_ACCESS_CLIENT_SECRET_A: TOKEN_A.secret,
    CF_ACCESS_CLIENT_ID_B: TOKEN_B.id,
    CF_ACCESS_CLIENT_SECRET_B: TOKEN_B.secret,
    ...extra,
  }
}

async function runSmokeWith(env) {
  const lines = []
  const code = await smokeMain(env, (l) => lines.push(l), (l) => lines.push(l))
  return { code, text: lines.join('\n') }
}

function assertNoCredential(text) {
  for (const value of [TOKEN_A.id, TOKEN_A.secret, TOKEN_B.id, TOKEN_B.secret]) assert.ok(!text.includes(value), 'a credential is in the output')
}

describe('smoke', () => {
  test('a correct staging setup passes every check, and the output holds no credential', async () => {
    const server = await startMock()
    try {
      const { code, text } = await runSmokeWith(envFor(server))
      assert.equal(code, 0, text)
      assert.doesNotMatch(text, /\| FAIL \|/)
      for (const id of ['EDGE-01', 'EDGE-02', 'EDGE-03', 'A-01', 'A-02', 'A-03', 'ISO-02', 'ISO-01.01', 'ISO-01.10', 'B-01', 'B-02', 'ISO-05.1', 'ISO-05.2', 'ISO-05.3', 'ISO-03', 'ISO-06']) {
        assert.match(text, new RegExp(`\\| ${id.replace('.', '\\.')} \\|[^\\n]*\\| PASS \\|`), id)
      }
      assertNoCredential(text)
    } finally {
      server.close()
    }
  })

  const faults = [
    ['cors', ['ISO-05.1', 'ISO-05.2', 'ISO-05.3', 'ISO-06']],
    ['openEdge', ['EDGE-01', 'EDGE-02', 'EDGE-03']],
    ['upload', ['ISO-03']],
    ['leakB', ['B-01']],
    ['traversal', ['ISO-01.01', 'ISO-01.02']],
    // Review 8 m-3: one fault for each smoke mutant that lived (T01 to T16).
    ['leakName', ['ISO-01.01', 'ISO-01.02']],
    ['leakId', ['ISO-01.01', 'ISO-01.02']],
    ['upload404', ['ISO-03']],
    ['notSynthetic', ['A-02']],
    ['weakCsp', ['ISO-05.1', 'ISO-05.2', 'ISO-05.3']],
    ['preflight204', ['ISO-06']],
    ['operations200', ['A-03']],
  ]
  for (const [fault, ids] of faults) {
    test(`a fault (${fault}) fails its checks with exit code 1, and the output holds no credential`, async () => {
      const server = await startMock({ [fault]: true })
      try {
        const { code, text } = await runSmokeWith(envFor(server))
        assert.equal(code, 1, text)
        for (const id of ids) assert.match(text, new RegExp(`\\| ${id.replace('.', '\\.')} \\|[^\\n]*\\| FAIL \\|`), `${fault} ${id}`)
        assertNoCredential(text)
      } finally {
        server.close()
      }
    })
  }

  test('a header name that holds a secret is redacted in the FAIL detail', async () => {
    const server = await startMock({ cors: true })
    try {
      const { text } = await runSmokeWith(envFor(server))
      assert.match(text, /access-control-\[redacted\]/)
    } finally {
      server.close()
    }
  })

  test('missing or bad inputs stop the run with exit code 2 and no value in the message', async () => {
    const base = { CF_ACCESS_CLIENT_ID_A: 'id-a', CF_ACCESS_CLIENT_SECRET_A: 'secret-a', CF_ACCESS_CLIENT_ID_B: 'id-b', CF_ACCESS_CLIENT_SECRET_B: 'secret-b' }
    const cases = [
      {},
      { ...base },
      { ...base, STAGING_HOST: 'https://staging.example.org' },
      { ...base, STAGING_HOST: 'staging.example.org/data' },
      { ...base, STAGING_HOST: '<STAGING_HOST>' },
      { ...base, STAGING_HOST: 'staging.example.org', CF_ACCESS_CLIENT_SECRET_B: '' },
      { ...base, STAGING_HOST: 'staging.example.org', CF_ACCESS_CLIENT_ID_B: 'id-a' },
    ]
    for (const env of cases) {
      const { code, text } = await runSmokeWith(env)
      assert.equal(code, 2, text)
      for (const value of ['secret-a', 'secret-b']) assert.ok(!text.includes(value))
    }
  })

  test('plain HTTP is only for a local mock; a real host is always HTTPS', () => {
    const base = { CF_ACCESS_CLIENT_ID_A: 'a', CF_ACCESS_CLIENT_SECRET_A: 'b', CF_ACCESS_CLIENT_ID_B: 'c', CF_ACCESS_CLIENT_SECRET_B: 'd' }
    assert.equal(readInputs({ ...base, STAGING_HOST: 'staging.example.org', SMOKE_ALLOW_HTTP_LOCALHOST: '1' }).baseUrl, 'https://staging.example.org')
    assert.equal(readInputs({ ...base, STAGING_HOST: '127.0.0.1:8787' }).baseUrl, 'https://127.0.0.1:8787')
    assert.equal(readInputs({ ...base, STAGING_HOST: '127.0.0.1:8787', SMOKE_ALLOW_HTTP_LOCALHOST: '1' }).baseUrl, 'http://127.0.0.1:8787')
  })

  test('redactor and header check', () => {
    const redact = makeRedactor(['abc', 'abcdef', '', undefined])
    assert.equal(redact('x abcdef y abc'), 'x [redacted] y [redacted]')
    assert.deepEqual(headerProblems(new Headers(SECURITY)), [])
    assert.equal(headerProblems(new Headers({ ...SECURITY, 'X-Frame-Options': 'SAMEORIGIN' })).length, 1)
    assert.equal(headerProblems(new Headers({ ...SECURITY, 'Cache-Control': 'public, max-age=60' })).length, 1)
    // Review 8 m-3 (T14): each half of the CSP is checked.
    for (const csp of [undefined, "default-src 'none'", "frame-ancestors 'none'", "default-src 'self'; frame-ancestors 'none'"]) {
      const h = { ...SECURITY }
      if (csp === undefined) delete h['Content-Security-Policy']
      else h['Content-Security-Policy'] = csp
      assert.deepEqual(headerProblems(new Headers(h)), ['CSP missing or weak'], String(csp))
    }
  })
})

// ---- doc/release/staging-setup-checklist.md, step 4.4 (review 8 m-2) ----

describe('checklist placeholder check', () => {
  const checklist = readFileSync(join(ROOT, 'doc', 'release', 'staging-setup-checklist.md'), 'utf8')
  const toml = readFileSync(join(ROOT, 'worker', 'wrangler.toml'), 'utf8')
  /** The grep command of step 4.4, run on `file`. Returns the status and the output. */
  function placeholderCheck(file) {
    const m = /Check that no placeholder is left: `(grep [^`]+) worker\/wrangler\.local\.toml`\. Expect no output\./.exec(checklist)
    assert.ok(m, 'step 4.4 names a grep of worker/wrangler.local.toml')
    const r = spawnSync('sh', ['-c', `${m[1]} "$1"`, 'sh', file], { encoding: 'utf8' })
    return { status: r.status, out: r.stdout }
  }
  /** wrangler.toml as the owner fills it in step 4.3: values only, comments kept. */
  const filled = toml
    .replace('"replace-me-council-snapshots-staging"', '"council-snapshots-staging"')
    .replace('"replace-me-council-uploads-staging"', '"council-uploads-staging"')
    .replace('"REPLACE_ME.cloudflareaccess.com"', '"team-x.cloudflareaccess.com"')
    .replace('ACCESS_AUD = "REPLACE_ME"', 'ACCESS_AUD = "aud-0000"')

  function withFile(text, fn) {
    const dir = mkdtempSync(join(tmpdir(), 'checklist-grep-'))
    try {
      const file = join(dir, 'wrangler.local.toml')
      writeFileSync(file, text)
      return fn(file)
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  test('every placeholder grep of the checklist is the same command as step 4.4', () => {
    const greps = [...checklist.matchAll(/`(grep [^`]*replace[^`]*)`/gi)].map((m) => m[1])
    assert.ok(greps.length >= 2, greps.join(' | '))
    for (const g of greps) assert.equal(g, `grep -n -i -E '=[[:space:]]*"[^"]*replace' worker/wrangler.local.toml`)
  })

  test('the filled file still has REPLACE_ME in its comments', () => {
    assert.match(filled, /^#.*REPLACE_ME/m)
    assert.match(filled, /# REPLACE_ME: real bucket name/)
  })

  test('the check gives no output on a filled file whose comments still say REPLACE_ME', () => {
    const { status, out } = withFile(filled, placeholderCheck)
    assert.equal(out, '')
    assert.equal(status, 1)
  })

  test('the check lists each placeholder value of the file in git', () => {
    const { status, out } = withFile(toml, placeholderCheck)
    assert.equal(status, 0)
    const lines = out.trim().split('\n')
    assert.equal(lines.length, 4, out)
    for (const key of ['bucket_name = "replace-me-council-snapshots', 'bucket_name = "replace-me-council-uploads', 'ACCESS_TEAM_DOMAIN', 'ACCESS_AUD']) {
      assert.ok(lines.some((l) => l.includes(key)), key)
    }
  })

  test('the check finds one placeholder value left, in any letter case', () => {
    for (const left of [filled.replace('"aud-0000"', '"REPLACE_ME"'), filled.replace('"council-uploads-staging"', '"Replace-Me-bucket"')]) {
      const { status, out } = withFile(left, placeholderCheck)
      assert.equal(status, 0)
      assert.equal(out.trim().split('\n').length, 1, out)
    }
  })
})
