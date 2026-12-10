// Rule R-24: the web app uses only the colours of design/tokens.json.
// Usage: node scripts/check-palette.mjs [dir ...]   (default: web/src)
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { listFiles, readLines } from './lib.mjs'

const tokens = JSON.parse(
  readFileSync(new URL('../design/tokens.json', import.meta.url), 'utf8'),
)
const allowed = new Set(
  [...Object.values(tokens.brand), ...tokens.zoneSteps].map((hex) => hex.toUpperCase()),
)

function expand(hex) {
  const h = hex.toUpperCase()
  return h.length === 4 ? `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}` : h
}

/** Returns the colours in `text` that are not tokens. */
export function findBadColours(text) {
  const bad = []
  for (const match of text.matchAll(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g)) {
    if (!allowed.has(expand(match[0]))) bad.push(match[0])
  }
  if (/\b(?:rgb|hsl)a?\(/.test(text) && !text.includes('palette-ok')) bad.push('rgb()/hsl()')
  return bad
}

export function checkDirs(dirs) {
  const problems = []
  for (const dir of dirs) {
    for (const file of listFiles(dir, ['.ts', '.tsx', '.css', '.html'])) {
      readLines(file).forEach((line, i) => {
        for (const colour of findBadColours(line)) problems.push(`${file}:${i + 1} ${colour}`)
      })
    }
  }
  return problems
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dirs = process.argv.slice(2).length ? process.argv.slice(2) : ['web/src']
  const problems = checkDirs(dirs)
  if (problems.length) {
    console.error('Colours that are not in design/tokens.json:')
    for (const p of problems) console.error(`  ${p}`)
    process.exit(1)
  }
  console.log(`Palette check passed (${dirs.join(', ')}).`)
}
