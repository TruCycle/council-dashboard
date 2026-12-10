// Tenant isolation, layer 0: the built web app holds no data of another
// council. The fixtures put a canary string in council B. If it, or another
// council id, is in the bundle, the build fails.
// Usage: node scripts/check-bundle.mjs [dir]   (default: web/dist)
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { listFiles } from './lib.mjs'

const FORBIDDEN = [
  [/CANARY-/, 'canary of another council'],
  [/\bcouncil-[b-z]\b/, 'id of another council'],
  [/\b[b-z]-w\d{2}\b/, 'ward code of another council'],
]

export function findBundleProblems(text) {
  return FORBIDDEN.filter(([pattern]) => pattern.test(text)).map(([, reason]) => reason)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ?? 'web/dist'
  const files = listFiles(dir, ['.js', '.css', '.html', '.json', '.geojson', '.map'])
  if (files.length === 0) {
    console.error(`No built files in ${dir}. Run the build first.`)
    process.exit(1)
  }
  const problems = files.flatMap((file) =>
    findBundleProblems(readFileSync(file, 'utf8')).map((reason) => `${file} ${reason}`),
  )
  if (problems.length) {
    console.error('The bundle holds data of another council:')
    for (const p of problems) console.error(`  ${p}`)
    process.exit(1)
  }
  console.log(`Bundle check passed (${dir}; ${files.length} files).`)
}
