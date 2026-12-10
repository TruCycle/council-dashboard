// Rule R-24: the web app uses only the colours of design/tokens.json.
// Usage: node scripts/check-palette.mjs [dir ...]   (default: web/src)
//        node scripts/check-palette.mjs --css <file ...>   (built CSS)
//
// Two layers. The source scan finds literal colours and classes that are not
// tokens. The CSS scan reads the built stylesheet, so a colour that comes
// from a Tailwind default class is found also.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { listFiles, readLines } from './lib.mjs'

const tokens = JSON.parse(readFileSync(new URL('../design/tokens.json', import.meta.url), 'utf8'))

function expand(hex) {
  const h = hex.toUpperCase().slice(1)
  if (h.length === 3 || h.length === 4) return '#' + [...h.slice(0, 3)].map((x) => x + x).join('')
  return '#' + h.slice(0, 6)
}
function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map((n) => Number(n).toString(16).padStart(2, '0')).join('').toUpperCase()
}

const allowed = new Set([...Object.values(tokens.brand), ...tokens.zoneSteps].map(expand))
// The colours inside the token shadows.
for (const shadow of Object.values(tokens.shadow)) {
  for (const m of shadow.matchAll(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/g)) allowed.add(rgbToHex(m[1], m[2], m[3]))
}

const HEX = /(?<![A-Za-z0-9])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9a-zA-Z_-])/g
const RGB = /\brgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/gi
const OTHER_SPACE = /\b(hsla?|hwb|lab|lch|oklab|oklch|color-mix|color)\(/i
// Tailwind default palette classes, and black and white.
const DEFAULT_CLASS =
  /\b(?:text|bg|border|ring|fill|stroke|outline|decoration|divide|from|via|to|shadow|accent|caret|placeholder)-(?:(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}|black|white)\b/
const NAMED =
  /(?:color|background|background-color|border-color|fill|stroke)\s*[:=]\s*["']?(red|blue|green|black|white|gray|grey|orange|yellow|purple|pink|tomato|teal|navy|silver|maroon|olive|lime|aqua|fuchsia)\b/i
/** Mint is a fill only. It is never a text colour. */
const MINT_TEXT = /\btext-tc-brand-mint(?![A-Za-z])/

/** Returns the colours in `text` that are not tokens. */
export function findBadColours(text) {
  const bad = []
  for (const m of text.matchAll(HEX)) if (!allowed.has(expand(m[0]))) bad.push(m[0])
  for (const m of text.matchAll(RGB)) {
    const hex = rgbToHex(m[1], m[2], m[3])
    // rgb(0 0 0 / 0) is Tailwind's transparent placeholder.
    if (!allowed.has(hex) && !/rgba?\(\s*0[\s,]+0[\s,]+0[\s,/]+0\s*\)/.test(m.input.slice(m.index, m.index + 24))) bad.push(hex)
  }
  if (OTHER_SPACE.test(text)) bad.push('colour function')
  return bad
}

/** Returns the problems of one source line. */
export function findSourceProblems(line) {
  const bad = findBadColours(line)
  const cls = line.match(DEFAULT_CLASS)
  if (cls) bad.push(`default class ${cls[0]}`)
  const named = line.match(NAMED)
  if (named) bad.push(`named colour ${named[1]}`)
  if (MINT_TEXT.test(line)) bad.push('mint used as a text colour')
  return bad
}

export function checkDirs(dirs) {
  const problems = []
  let files = 0
  for (const dir of dirs) {
    for (const file of listFiles(dir, ['.ts', '.tsx', '.js', '.jsx', '.css', '.html'])) {
      if (/\.test\.[jt]sx?$/.test(file)) continue
      files += 1
      readLines(file).forEach((line, i) => {
        for (const p of findSourceProblems(line)) problems.push(`${file}:${i + 1} ${p}`)
      })
    }
  }
  return { problems, files }
}

export function checkCss(files) {
  const problems = []
  for (const file of files) {
    const bad = new Set(findBadColours(readFileSync(file, 'utf8')))
    for (const colour of bad) problems.push(`${file} ${colour}`)
  }
  return problems
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  let problems
  let label
  if (args[0] === '--css') {
    const files = args.slice(1).length ? args.slice(1) : listFiles('web/dist', ['.css'])
    if (files.length === 0) {
      console.error('No built CSS found. Run the build first.')
      process.exit(1)
    }
    problems = checkCss(files)
    label = `built CSS, ${files.length} files`
  } else {
    const dirs = args.length ? args : ['web/src']
    const result = checkDirs(dirs)
    problems = result.problems
    label = `${dirs.join(', ')}; ${result.files} files`
  }
  if (problems.length) {
    console.error('Colours that are not in design/tokens.json:')
    for (const p of problems) console.error(`  ${p}`)
    process.exit(1)
  }
  console.log(`Palette check passed (${label}).`)
}
