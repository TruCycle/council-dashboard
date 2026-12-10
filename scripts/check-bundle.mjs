// Tenant isolation, layer 0: the built web app holds no data of another
// council. The fixtures put a canary string in council B. If it, or another
// council id, name, ward, partner id or partner code name is in the bundle,
// the build fails. The raw model of the fixtures (`showcaseRaw`) and the
// fixture random source (`mulberry32`) must not be in the bundle either: the
// web app reads published cells only.
// Usage: node scripts/check-bundle.mjs [dir]   (default: web/dist)
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { listFiles } from './lib.mjs'

/** The showcase council. Every other council of the fixtures is forbidden. */
export const SHOWCASE_COUNCIL = 'council-a'

const FIXED = [
  [/CANARY-/, 'canary of another council'],
  [/\bcouncil-[b-z]\b/, 'id of another council'],
  [/\b[b-z]-w\d{2}\b/, 'ward code of another council'],
  [/\borg-[b-z]-\d+\b/, 'partner id of another council'],
  [/\bshowcaseRaw\b/, 'raw fixture model (showcaseRaw)'],
  [/\bmulberry32\b/, 'fixture random source (mulberry32)'],
]

function escape(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * The names of the councils other than the showcase council, read from the
 * text of fixtures/src/councils.ts: council name, ward names, partner labels.
 */
export function namesOfOtherCouncils(source) {
  const names = []
  const blocks = source.split(/\bid:\s*'(?=council-)/).slice(1)
  for (const block of blocks) {
    const id = block.match(/^council-[a-z0-9-]+/)?.[0]
    if (!id || id === SHOWCASE_COUNCIL) continue
    const name = block.match(/\bname:\s*'([^']+)'/)?.[1]
    if (name) names.push([name, `name of ${id}`])
    const wards = block.match(/wardList\('[a-z]',\s*\[([\s\S]*?)\]\)/)?.[1] ?? ''
    for (const m of wards.matchAll(/['`]([^'`$]+?)(?:\s*\$\{[^}]*\})?['`]/g)) names.push([m[1].trim(), `ward name of ${id}`])
    for (const m of block.matchAll(/label:\s*['`]Partner · ([^'`$]+)['`]/g)) names.push([m[1].trim(), `partner code name of ${id}`])
  }
  return names.filter(([n]) => n.length >= 4)
}

function loadForbidden() {
  let source = ''
  try {
    source = readFileSync(new URL('../fixtures/src/councils.ts', import.meta.url), 'utf8')
  } catch {
    // No fixtures: only the fixed patterns apply.
  }
  const derived = namesOfOtherCouncils(source).map(([name, reason]) => [new RegExp(`\\b${escape(name)}\\b`), reason])
  return [...FIXED, ...derived]
}

const FORBIDDEN = loadForbidden()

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
  console.log(`Bundle check passed (${dir}; ${files.length} files, ${FORBIDDEN.length} patterns).`)
}
