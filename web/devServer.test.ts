// The dev and preview servers must answer 404 for a data file that does not
// exist. With the default fallback they send index.html (status 200), and the
// data guard would see an HTML page in place of a missing file (review M7).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createServer, preview, type PreviewServer, type ViteDevServer } from 'vite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { dataNotFound } from './devServer'

let root: string

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), 'cd-web-'))
  const html = '<!doctype html><html><body><div id="root"></div></body></html>'
  writeFileSync(join(root, 'index.html'), html)
  for (const dir of ['public', 'dist']) {
    mkdirSync(join(root, dir, 'data', '2026-11-30-r1'), { recursive: true })
    writeFileSync(join(root, dir, 'data', 'index.json'), '{"snapshots":[]}')
    writeFileSync(join(root, dir, 'data', '2026-11-30-r1', 'manifest.json'), '{}')
    if (dir === 'dist') writeFileSync(join(root, dir, 'index.html'), html)
  }
})
afterAll(() => rmSync(root, { recursive: true, force: true }))

function base(server: { httpServer: unknown }): string {
  const { port } = (server.httpServer as { address(): AddressInfo }).address()
  return `http://127.0.0.1:${port}`
}

async function statuses(origin: string): Promise<Record<string, number>> {
  const out: Record<string, number> = {}
  for (const path of [
    '/data/index.json',
    '/data/2026-11-30-r1/manifest.json',
    '/data/2026-11-30-r1/zones.json',
    '/data/2026-11-23-r1/manifest.json',
    '/data/nothing',
    '/data/',
    '/data/%2e%2e%2findex.html',
    '/data/index.json?x=1',
    '/zones',
    '/',
  ]) {
    const response = await fetch(`${origin}${path}`, { headers: { accept: 'text/html,application/json' } })
    out[path] = response.status
    await response.arrayBuffer()
  }
  return out
}

const EXPECTED = {
  '/data/index.json': 200,
  '/data/2026-11-30-r1/manifest.json': 200,
  '/data/2026-11-30-r1/zones.json': 404,
  '/data/2026-11-23-r1/manifest.json': 404,
  '/data/nothing': 404,
  '/data/': 404,
  '/data/%2e%2e%2findex.html': 404,
  '/data/index.json?x=1': 200,
  '/zones': 200,
  '/': 200,
}

describe('dataNotFound (M7)', () => {
  it('makes the preview server answer 404 for a missing data file, and keeps the app fallback', async () => {
    const server: PreviewServer = await preview({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [dataNotFound()],
      preview: { host: '127.0.0.1', port: 0 },
    })
    try {
      expect(await statuses(base(server))).toEqual(EXPECTED)
    } finally {
      await server.close()
    }
  })

  it('makes the dev server answer 404 for a missing data file, and keeps the app fallback', async () => {
    const server: ViteDevServer = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [dataNotFound()],
      server: { host: '127.0.0.1', port: 0, ws: false },
      optimizeDeps: { noDiscovery: true },
    })
    await server.listen()
    try {
      expect(await statuses(base(server))).toEqual(EXPECTED)
    } finally {
      await server.close()
    }
  })
})
