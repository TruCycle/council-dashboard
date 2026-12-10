// Rule R-23: the dashboard is read-only. No screen, route or call lets a
// council user list, claim, collect, edit or remove an item.
// Usage: node scripts/check-r23.mjs [dir ...]   (default: web)
//
// The check is an allow-list. In the web app, network code may exist only in
// `web/src/data/`. Every other file must have no network call, no form and no
// outside address. The Worker has its own router tests (silo KC): each method
// other than GET and HEAD must return 405, except the one upload route.
import { fileURLToPath } from 'node:url'
import { listFiles, readLines } from './lib.mjs'

const NETWORK = [
  [/\bfetch\s*\(/, 'network call (fetch)'],
  [/\bXMLHttpRequest\b/, 'network call (XMLHttpRequest)'],
  [/\bsendBeacon\b/, 'network call (sendBeacon)'],
  [/\b(WebSocket|EventSource)\b/, 'network connection'],
  [/\baxios\b|\.(post|put|patch|delete)\s*\(/, 'write call'],
  [/<form\b/i, 'form'],
  [/\bmethod\b\s*[:=]/i, 'request method'],
]
/** Any address with a host. The SVG and XHTML namespaces are not addresses. */
const OUTSIDE = /(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}/i
const NAMESPACE = /https?:\/\/www\.w3\.org\//i
const RESIDENT_API = /trucycle\.co\.uk/i
const ITEM_ACTION =
  /\b(list|claim|collect|reserve|request|edit|remove|delete|withdraw)\s+(an?\s+|this\s+|the\s+|your\s+|a\s+new\s+)?(items?|listing)\b/i

export function isDataModule(file) {
  return /(^|\/)web\/src\/data\//.test(file.replaceAll('\\', '/'))
}

/** Returns the reasons why `line` of `file` breaks R-23. */
export function findR23Problems(file, line) {
  const problems = []
  const text = line.replace(NAMESPACE, '')
  if (!isDataModule(file)) {
    for (const [pattern, reason] of NETWORK) if (pattern.test(text)) problems.push(reason)
  } else if (/['"`](POST|PUT|PATCH|DELETE)['"`]/i.test(text)) {
    problems.push('write method in the data module')
  }
  if (OUTSIDE.test(text)) problems.push('outside address')
  if (RESIDENT_API.test(text)) problems.push('resident API or site address')
  // A sentence that says what cannot be done is marked by its author.
  if (ITEM_ACTION.test(text) && !line.includes('r23-text-ok:')) problems.push('item action text')
  return problems
}

export function checkDirs(dirs) {
  const problems = []
  let files = 0
  for (const dir of dirs) {
    for (const file of listFiles(dir, ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.html'])) {
      if (/\.test\.[jt]sx?$/.test(file) || /(^|\/)(vite|tailwind|postcss)\.config\./.test(file)) continue
      files += 1
      readLines(file).forEach((line, i) => {
        for (const reason of findR23Problems(file, line)) problems.push(`${file}:${i + 1} ${reason}`)
      })
    }
  }
  return { problems, files }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dirs = process.argv.slice(2).length ? process.argv.slice(2) : ['web']
  const { problems, files } = checkDirs(dirs)
  if (problems.length) {
    console.error('Rule R-23 (read only) is broken:')
    for (const p of problems) console.error(`  ${p}`)
    process.exit(1)
  }
  console.log(`R-23 check passed (${dirs.join(', ')}; ${files} files).`)
}
