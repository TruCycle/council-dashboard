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
  // Any use of fetch, also an alias (`const load = fetch`, `window.fetch`).
  [/\bfetch\b/, 'network call (fetch)'],
  [/\bXMLHttpRequest\b/, 'network call (XMLHttpRequest)'],
  [/\bsendBeacon\b/, 'network call (sendBeacon)'],
  [/\b(WebSocket|EventSource)\b/, 'network connection'],
  [/\b(axios|ky|ofetch|superagent|useSWR|useSWRMutation|useQuery|useMutation)\b/, 'network library'],
  [/\bimport\s*\(/, 'dynamic import'],
  [/\.(post|put|patch|delete)\s*\(/, 'write call'],
  [/<form\b/i, 'form'],
  [/\bmethod\b\s*[:=]/i, 'request method'],
]
/** Libraries that make requests. Not allowed anywhere in the web app. */
const NETWORK_IMPORT = /\bfrom\s+['"](axios|ky|ofetch|swr|swr\/[\w/]*|@tanstack\/[\w-]+|superagent|got|node-fetch|undici|graphql-request|@apollo\/client|socket\.io-client)['"]|\brequire\s*\(\s*['"](axios|ky|swr|superagent|got|node-fetch|undici)['"]/
/** Form controls: a council user never enters data. */
const FORM_CONTROL = /<(form|input|textarea|select)\b/i
/** In the data module: only fetch, only GET, never a body or a method. */
const DATA_WRITE = [
  [/['"`](POST|PUT|PATCH|DELETE)['"`]/i, 'write method in the data module'],
  [/(?:^|[{,\s])(method|body)\s*[:,}]/, 'request method or body in the data module'],
  [/\b(XMLHttpRequest|sendBeacon|WebSocket|EventSource|axios|ky|useSWR)\b/, 'network call other than fetch in the data module'],
]
/** Any address with a host. The SVG and XHTML namespaces are not addresses. */
const OUTSIDE = /(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}/i
const NAMESPACE = /https?:\/\/www\.w3\.org\//i
const RESIDENT_API = /trucycle\.co\.uk/i
const ITEM_ACTION =
  /\b(list|claim|collect|reserve|request|edit|remove|delete|withdraw|book)\s+(an?\s+|this\s+|the\s+|your\s+|a\s+new\s+)?(items?|listing)\b/i
/** A word that names an item action on its own, as a button or link label. */
const ACTION_WORD =
  /\b(claim|collect|reserve|book|mark\s+as\s+(collected|handed\s+over|picked\s+up|reserved))\b(?!\w)/i

/** The files of web/src/data/. A new file there is reviewed first, then added here. */
export const DATA_FILES = [
  'assertSnapshot.ts',
  // Silo KG: the ward boundary file of S7 (same-origin GET, as source.ts).
  'boundary.ts',
  'guards.ts',
  'outcomeParts.ts',
  'showcase.ts',
  'source.ts',
  'useShowcase.ts',
]

/** Test helpers (web/src/test/). They may mock the network; app code may not import them. */
export function isTestHelper(file) {
  return /(^|\/)web\/src\/test\//.test(file.replaceAll('\\', '/'))
}
const TEST_IMPORT = /\bfrom\s+['"][^'"]*\/test\/[^'"]*['"]|\bimport\s*\(\s*['"][^'"]*\/test\//

export function isDataModule(file) {
  return /(^|\/)web\/src\/data\//.test(file.replaceAll('\\', '/'))
}

/** The line without a line comment (`//` that is not part of an address). */
function code(line) {
  return line.replace(/(^|[^:'"`\\])\/\/.*$/, '$1').replace(/\/\*.*?\*\//g, '')
}

/** Returns the reasons why `line` of `file` breaks R-23. */
export function findR23Problems(file, line) {
  const problems = []
  const text = line.replace(NAMESPACE, '')
  const body = code(text)
  if (isTestHelper(file)) {
    // Mocks of fetch are allowed here. The other rules still apply.
  } else if (!isDataModule(file)) {
    if (TEST_IMPORT.test(body)) problems.push('app code imports a test helper')
    for (const [pattern, reason] of NETWORK) if (pattern.test(body)) problems.push(reason)
  } else {
    for (const [pattern, reason] of DATA_WRITE) if (pattern.test(body)) problems.push(reason)
  }
  if (NETWORK_IMPORT.test(body)) problems.push('network library import')
  if (FORM_CONTROL.test(body)) problems.push('form control')
  if (OUTSIDE.test(text)) problems.push('outside address')
  if (RESIDENT_API.test(text)) problems.push('resident API or site address')
  // A sentence that says what cannot be done is marked by its author.
  if (!line.includes('r23-text-ok:')) {
    if (ITEM_ACTION.test(text)) problems.push('item action text')
    else if (ACTION_WORD.test(body)) problems.push('item action word')
  }
  return problems
}

/** A file in web/src/data/ that is not on the allow-list. */
export function findDataFileProblems(files) {
  return files
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) => isDataModule(f) && !/\.test\.[jt]sx?$/.test(f))
    .filter((f) => !DATA_FILES.includes(f.replace(/^.*web\/src\/data\//, '')))
    .map((f) => `${f} new file in the data module (not on the allow-list of scripts/check-r23.mjs)`)
}

export function checkDirs(dirs) {
  const problems = []
  let files = 0
  for (const dir of dirs) {
    const all = listFiles(dir, ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts', '.html', '.vue', '.svelte'])
    problems.push(...findDataFileProblems(all))
    for (const file of all) {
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
