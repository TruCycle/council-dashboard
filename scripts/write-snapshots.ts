// Writes the published showcase snapshot as static files for the web app.
// Usage: vite-node scripts/write-snapshots.ts [out dir]   (default: web/public/data)
//
// The web app reads `/data/index.json`, then `/data/<snapshot id>/<file>`.
// It never names a council: in a deployment the Worker maps `/data/` to the
// folder of the council in the verified token. Only published cells are
// written. The raw counts of the fixtures never leave this process.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { SNAPSHOT_FILES, type SnapshotIndex } from '@council/contracts'
import { showcaseBoundary, showcaseFiles } from '@council/fixtures/showcase'

const out = process.argv[2] ?? 'web/public/data'
const manifest = showcaseFiles['manifest.json'] as (typeof showcaseFiles)['manifest.json'] & {
  council: { id: string }
  snapshot_id: string
  week_start: string
  revision: number
  published_at: string
  synthetic: boolean
}
if (manifest.synthetic !== true) throw new Error('Only a synthetic snapshot can be written here.')

rmSync(out, { recursive: true, force: true })
const dir = join(out, manifest.snapshot_id)
mkdirSync(dir, { recursive: true })
for (const file of SNAPSHOT_FILES) {
  writeFileSync(join(dir, file), JSON.stringify(showcaseFiles[file]))
}
writeFileSync(join(dir, 'boundary.geojson'), JSON.stringify(showcaseBoundary))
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
writeFileSync(join(out, 'index.json'), JSON.stringify(index))
console.log(`Wrote ${SNAPSHOT_FILES.length + 2} files to ${out} (snapshot ${manifest.snapshot_id}).`)
