// TEST HELPER. Only tests import this file. It serves a snapshot as the JSON
// files of `/data/`, in place of the network.
import { SNAPSHOT_FILES, type SnapshotFile, type SnapshotIndex } from '@council/contracts'
import { vi, type MockInstance } from 'vitest'
import { SNAPSHOT_KEYS } from '../data/source'
import type { Showcase } from '../data/showcase'
import { standin } from './standin'

type Reply = { status?: number; body?: unknown; text?: string }
export type Overrides = Record<string, Reply | undefined>

/** The files of `/data/` for one snapshot: path to JSON value. */
export function snapshotFiles(data: Showcase): Record<string, unknown> {
  const { manifest } = data
  const index: SnapshotIndex = {
    council_id: manifest.council.id,
    snapshots: [
      {
        snapshot_id: manifest.snapshot_id,
        week_start: manifest.week_start,
        revision: manifest.revision,
        published_at: manifest.published_at,
      },
    ],
  }
  const files: Record<string, unknown> = { '/data/index.json': index }
  for (const file of SNAPSHOT_FILES) files[`/data/${manifest.snapshot_id}/${file}`] = data[SNAPSHOT_KEYS[file]]
  return files
}

function reply(found: Reply | undefined): Response {
  if (!found) return new Response('Not found', { status: 404 })
  const text = found.text ?? JSON.stringify(found.body)
  return new Response(text, { status: found.status ?? 200, headers: { 'content-type': 'application/json' } })
}

/**
 * Replaces the network with the files of `data`. `overrides` changes the
 * reply of single paths. An aborted signal rejects, as the browser does.
 */
export function serveSnapshot(data: Showcase = standin, overrides: Overrides = {}): MockInstance<typeof globalThis.fetch> {
  const files = snapshotFiles(data)
  return vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    if (init?.signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'))
    const path = String(input)
    const found = path in overrides ? overrides[path] : path in files ? { body: files[path] } : undefined
    return Promise.resolve(reply(found))
  })
}

export function filePath(data: Showcase, file: SnapshotFile): string {
  return `/data/${data.manifest.snapshot_id}/${file}`
}
