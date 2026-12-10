// Uploads the synthetic showcase snapshot to the staging SNAPSHOTS bucket.
// OWNER-RUN ONLY. It needs `wrangler login` on the owner's machine. No agent
// and no CI job runs it without --dry-run.
//
// Usage:
//   node scripts/staging/upload-snapshots.mjs [--dry-run] [--from <dir>] <bucket>
//
//   <bucket>     The SNAPSHOTS bucket name (the staging values sheet, row R2-1).
//   --dry-run    Print the keys and the files. Upload nothing. No network.
//   --from <dir> Use a folder made by `scripts/write-snapshots.ts`. Without
//                it, the script makes a new folder from the showcase fixture.
//
// The keys are the keys that the Worker reads (worker/src/paths.ts dataKey,
// worker/src/wards.ts):
//   snapshots/<council>/index.json
//   snapshots/<council>/<snapshot id>/<file>      (the contract SNAPSHOT_FILES)
//   snapshots/<council>/<snapshot id>/boundary.geojson
// The council comes from the folder (index.json and each manifest), never
// from an argument.
//
// Refusal (exit 2, nothing uploaded): a snapshot whose manifest is not
// `"synthetic": true`, a council or snapshot id that does not match, a
// missing file, an unknown file, or a bad bucket name.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/**
 * The files of one snapshot folder, in the order of the contract
 * (`SNAPSHOT_FILES` in contracts/src/index.ts), then the boundary.
 * `npm run test:scripts` checks this list against the contract and the Worker.
 */
export const SNAPSHOT_FOLDER_FILES = Object.freeze([
  'manifest.json',
  'overview.json',
  'outcomes.json',
  'funnel.json',
  'flows.json',
  'zones.json',
  'flytipping.json',
  'chain.json',
  'leaderboard.json',
  'council-data.json',
  'exports.json',
  'operations.json',
  'boundary.geojson',
])

/** The contract safe id (contracts/src/index.ts SAFE_ID). */
const SAFE_ID = /^[a-z0-9][a-z0-9-]{0,62}$/
/** An R2 bucket name: 3 to 63 lower-case letters, digits and hyphens. */
const BUCKET = /^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/

export class UploadRefused extends Error {}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    throw new UploadRefused(`not valid JSON: ${path}`)
  }
}

/** Refuses a bucket name that is not an R2 name or is still a placeholder. */
export function checkBucket(bucket) {
  if (typeof bucket !== 'string' || !BUCKET.test(bucket)) throw new UploadRefused('bucket name is not a valid R2 bucket name')
  if (/replace[-_]?me/i.test(bucket)) throw new UploadRefused('bucket name is still a placeholder (REPLACE_ME)')
  return bucket
}

/**
 * Reads a folder made by `scripts/write-snapshots.ts` and returns the upload
 * plan: `[{ key, file, contentType }]`. The snapshot files come first and
 * index.json comes last, so the index never names a snapshot that is not
 * stored yet. Throws UploadRefused on any problem.
 */
export function planUpload(dir) {
  const indexPath = join(dir, 'index.json')
  if (!existsSync(indexPath)) throw new UploadRefused('no index.json in the folder')
  const index = readJson(indexPath)
  const council = index?.council_id
  if (typeof council !== 'string' || !SAFE_ID.test(council)) throw new UploadRefused('index.json has no safe council_id')
  const listed = Array.isArray(index.snapshots) ? index.snapshots.map((s) => s?.snapshot_id) : []
  if (listed.length === 0) throw new UploadRefused('index.json lists no snapshot')
  for (const id of listed) {
    if (typeof id !== 'string' || !SAFE_ID.test(id)) throw new UploadRefused('index.json lists a snapshot id that is not safe')
  }

  const entries = readdirSync(dir).filter((name) => name !== 'index.json')
  for (const name of entries) {
    if (!listed.includes(name)) throw new UploadRefused(`unknown entry in the folder: ${name}`)
  }

  const plan = []
  for (const snapshotId of listed) {
    const folder = join(dir, snapshotId)
    if (!existsSync(folder) || !statSync(folder).isDirectory()) throw new UploadRefused(`no folder for snapshot ${snapshotId}`)
    const manifest = readJson(join(folder, 'manifest.json'))
    // The mark: only a snapshot whose manifest says synthetic is uploaded.
    if (manifest?.synthetic !== true) throw new UploadRefused(`snapshot ${snapshotId} is not marked synthetic`)
    if (manifest?.council?.id !== council) throw new UploadRefused(`snapshot ${snapshotId} names another council`)
    if (manifest?.snapshot_id !== snapshotId) throw new UploadRefused(`snapshot ${snapshotId} has another snapshot_id in its manifest`)
    const present = readdirSync(folder)
    for (const name of present) {
      if (!SNAPSHOT_FOLDER_FILES.includes(name)) throw new UploadRefused(`unknown file in snapshot ${snapshotId}: ${name}`)
    }
    for (const name of SNAPSHOT_FOLDER_FILES) {
      if (!present.includes(name)) throw new UploadRefused(`missing file in snapshot ${snapshotId}: ${name}`)
      const file = join(folder, name)
      readJson(file) // every file must parse
      plan.push({
        key: `snapshots/${council}/${snapshotId}/${name}`,
        file,
        contentType: name.endsWith('.geojson') ? 'application/geo+json' : 'application/json',
      })
    }
  }
  plan.push({ key: `snapshots/${council}/index.json`, file: indexPath, contentType: 'application/json' })
  return { council, plan }
}

/** The wrangler arguments for one object (wrangler 4: `--remote` writes to Cloudflare, not to a local store). */
export function wranglerArgs(bucket, item) {
  return ['wrangler@4', 'r2', 'object', 'put', `${bucket}/${item.key}`, '--file', item.file, '--content-type', item.contentType, '--remote']
}

function buildShowcase() {
  const out = mkdtempSync(join(tmpdir(), 'council-staging-snapshots-'))
  const viteNode = join(ROOT, 'node_modules', 'vite-node', 'vite-node.mjs')
  const result = spawnSync(process.execPath, [viteNode, join(ROOT, 'scripts', 'write-snapshots.ts'), out], { cwd: ROOT, stdio: ['ignore', 'pipe', 'inherit'] })
  if (result.status !== 0) {
    rmSync(out, { recursive: true, force: true })
    throw new Error('scripts/write-snapshots.ts failed')
  }
  return out
}

function parseArgs(argv) {
  const options = { dryRun: false, from: null, bucket: null }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--dry-run') options.dryRun = true
    else if (arg === '--from') options.from = argv[++i] ?? null
    else if (arg.startsWith('-')) throw new UploadRefused(`unknown option ${arg}`)
    else if (options.bucket === null) options.bucket = arg
    else throw new UploadRefused('more than one bucket name')
  }
  if (!options.bucket) throw new UploadRefused('give the SNAPSHOTS bucket name')
  return options
}

export function main(argv) {
  let options
  try {
    options = parseArgs(argv)
    checkBucket(options.bucket)
  } catch (error) {
    console.error(`Refused: ${error.message}`)
    console.error('Usage: node scripts/staging/upload-snapshots.mjs [--dry-run] [--from <dir>] <bucket>')
    return 2
  }
  const madeHere = options.from === null
  const dir = madeHere ? buildShowcase() : resolve(options.from)
  try {
    let planned
    try {
      planned = planUpload(dir)
    } catch (error) {
      if (!(error instanceof UploadRefused)) throw error
      console.error(`Refused: ${error.message}. Nothing was uploaded.`)
      return 2
    }
    const { council, plan } = planned
    console.log(`${options.dryRun ? 'Dry run' : 'Upload'}: ${plan.length} objects for ${council} to bucket ${options.bucket}.`)
    for (const item of plan) {
      const shown = madeHere ? item.file.slice(dir.length + 1) : item.file
      console.log(`  ${item.key}  <-  ${shown}`)
    }
    if (options.dryRun) {
      console.log('Dry run: nothing was uploaded.')
      return 0
    }
    for (const item of plan) {
      const result = spawnSync('npx', wranglerArgs(options.bucket, item), { stdio: 'inherit', shell: process.platform === 'win32' })
      if (result.status !== 0) {
        console.error(`Upload stopped at ${item.key}. index.json is uploaded last, so the Worker still reads the old index (or none).`)
        return 1
      }
    }
    console.log(`Uploaded ${plan.length} objects.`)
    return 0
  } finally {
    if (madeHere) rmSync(dir, { recursive: true, force: true })
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2))
}
