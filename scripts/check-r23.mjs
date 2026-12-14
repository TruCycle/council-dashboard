// Rule R-23: the dashboard is read-only. No screen, route or call lets a
// council user list, claim, collect, edit or remove an item.
// Usage: node scripts/check-r23.mjs [dir ...]   (default: web)
//
// Each dir is a web folder. The check reads every file that Vite can bundle
// or run: all of src/ (also dot files), index.html, vite.config.ts and
// devServer.ts (.ts, .tsx, .js, .jsx, .mjs, .css, .html and similar). A dot
// folder, `dist` or `node_modules` under src/ is a failure. Test files
// (*.test.*, *.spec.*, *.e2e.*, src/test/) are not read, and app code may
// not import them. HTML entities and JS escapes are decoded before the word
// checks. The r23-text-ok mark does not work on a line with a button or link.
//
// The check is an allow-list. In the web app, network code may exist only in
// `web/src/data/`. Every other file must have no network call, no form and no
// outside address. The Worker has its own router tests (silo KC): each method
// other than GET and HEAD must return 405, except the one upload route.
//
// One narrow exception (silo KF, council uploads, behind UPLOADS_ENABLED):
// - `web/src/data/upload.ts` may hold ONE request: the exact POST line
//   UPLOAD_POST_LINE, to the same-origin path `/upload/<dataset>`, with
//   `Content-Type: text/csv`. The line must come after the dataset check
//   UPLOAD_GUARD_LINE. No other method, path, header or request.
// - `web/src/parts/UploadForm.tsx` may hold `<input type="file" ... />` on one
//   line, with no other input type and no spread. No other form control.
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { listWebSources } from './lib.mjs'
import { collectConstants, findParsedProblems, foldLookAlikes, isParsedFile } from './r23-ast.mjs'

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
/** A CSS address that is not a relative path: a scheme, `//` or `\` in url(), image-set(), image(), cross-fade() or src(). */
const CSS_ADDRESS = /(?:\burl|\bimage-set|\bimage|\bcross-fade|\bsrc)\s*\(\s*['"]?\s*(?:[a-z][\w+.-]*:|\/\/|\\)/i
const ITEM_ACTION =
  /\b(list|relist|re-list|unlist|delist|claim|collect|reserve|request|edit|amend|change|update|remove|delete|withdraw|book|hide|unhide|archive|cancel|approve|reject|publish|unpublish|hand\s+over|give\s+away|transfer|assign|block|flag|restore|reopen|close|mark)\s+(an?\s+|this\s+|that\s+|the\s+|your\s+|their\s+|a\s+new\s+)?(items?|listings?|offers?|posts?)\b/i
/** A word that names an item action on its own, as a button or link label. */
const ACTION_WORD =
  /\b(claim|collect|reserve|book|relist|unlist|unpublish|hand\s+over|give\s+away|mark\s+(?:as\s+)?(collected|handed\s+over|picked\s+up|reserved|given|gone|taken|done|complete|available|unavailable))\b(?!\w)/i
/**
 * More action words. They are also names in code (`map.delete`, `Request`),
 * so they are checked only in text: string literals and JSX text.
 */
const LABEL_WORD = /\b(remove|pick\s*up|reserve|book|request|take|delete)\b(?!\w)/i
/**
 * Text in an existing screen that uses a LABEL_WORD and is not an action.
 * Each entry is the exact text. A new entry is reviewed first.
 */
export const LABEL_WORD_ALLOWED = [
  // web/src/parts/UploadForm.tsx: the result of a refused upload.
  'The server did not take the file (status ${phase.status}). Nothing was published.',
  // web/src/screens/S17Leaderboard.tsx: "take part" in the leaderboard.
  'Among the councils that take part, by the overall handover rate.',
  'Shown when ${MIN_COUNCILS_FOR_POSITION} or more councils take part',
]

/** A line that holds a button or a link. The r23-text-ok mark does not work on it. */
const CONTROL_LINE = /<(?:button|[A-Z]\w*Button|a|[A-Z]\w*Link)\b|\brole\s*=\s*\{?\s*['"`](?:button|link|menuitem)['"`]/

/** Computed access to a global object, or the global object as a value. */
const GLOBAL_ACCESS = [
  /\b(?:window|globalThis|self|top|parent|frames)\s*(?:\?\.)?\s*\[/,
  /(?:[=:,(?]|\breturn|=>)\s*(?:window|globalThis|self)\s*(?:$|[;,)}\]])/,
]
/** A request made by an element: an image, a script, a frame, a media file. */
const ELEMENT_REQUEST = [
  /\bnew\s+(?:Image|Audio)\s*\(/,
  /\.(?:src|srcset|action|formAction|ping|poster)\s*=(?!=)/,
  /\bsetAttribute(?:NS)?\s*\(\s*(?:[^,]*,\s*)?['"`](?:src|srcset|href|action|formaction|ping|poster|data)['"`]/i,
]
const FORM_TAGS = new Set(['input', 'textarea', 'select', 'form', 'button', 'option', 'datalist', 'fieldset', 'output'])
const REQUEST_TAGS = new Set(['img', 'image', 'script', 'iframe', 'frame', 'link', 'object', 'embed', 'audio', 'video', 'source', 'track', 'picture', 'meta', 'base', 'portal'])
/** A submit button or a submit call. */
const SUBMIT = /\btype\s*[:=]\s*\{?\s*['"`]submit['"`]|\b(?:requestSubmit|formAction|formaction)\b|\.submit\s*\(/
/** An import of a test file or a test library. */
const IMPORT_SPEC = /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*|@import\s+(?:url\(\s*)?)['"`]([^'"`]+)['"`]/g
const TEST_SPEC = /(?:^|[/.])(?:test|spec|e2e|__tests__|__mocks__)(?:[/.]|$)|^(?:vitest|@vitest\/|@testing-library\/|msw|jsdom)/

/** The files of web/src/data/. A new file there is reviewed first, then added here. */
export const DATA_FILES = [
  'assertSnapshot.ts',
  // Silo KG: the ward boundary file of S7 (same-origin GET, as source.ts).
  'boundary.ts',
  'guards.ts',
  'outcomeParts.ts',
  'showcase.ts',
  'source.ts',
  'upload.ts',
  'useShowcase.ts',
]

/** The one file that may send a POST, and the one line that sends it. */
export const UPLOAD_MODULE = 'web/src/data/upload.ts'
const UPLOAD_POST_LINE =
  /^\s*const response = await fetch\(`\/upload\/\$\{dataset\}`, \{ method: 'POST', headers: \{ 'Content-Type': 'text\/csv' \}, body: csv, credentials: 'same-origin', signal \}\)\s*$/
/** The check of the dataset against UPLOAD_DATASETS. It must come before the POST line. */
const UPLOAD_GUARD_LINE = /^\s*if \(!isUploadDataset\(dataset\)\) throw new RangeError\('Unknown upload dataset'\)\s*$/
/** The one file that may hold a form control: a file input, on one line. */
export const UPLOAD_FORM = 'web/src/parts/UploadForm.tsx'
const FILE_INPUT_LINE = /^\s*<input type="file"(?:\s+[a-zA-Z][\w-]*=(?:"[^"]*"|\{[^{}]*\}))*\s*\/>\s*$/

function isFile(file, path) {
  const f = file.replaceAll('\\', '/')
  return f === path || f.endsWith(`/${path}`)
}

/** True for the one file-input line that UploadForm.tsx may hold. */
function isAllowedFileInput(file, body) {
  return isFile(file, UPLOAD_FORM) && FILE_INPUT_LINE.test(body) && (body.match(/\btype=/g) ?? []).length === 1 && (body.match(/</g) ?? []).length === 1
}

/** Test helpers (web/src/test/). They may mock the network; app code may not import them. */
export function isTestHelper(file) {
  return /(^|\/)web\/src\/test\//.test(file.replaceAll('\\', '/'))
}
const TEST_IMPORT = /\bfrom\s+['"][^'"]*\/test\/[^'"]*['"]|\bimport\s*\(\s*['"][^'"]*\/test\//
/** In the data module: a computed key (`{ ['meth' + 'od']: x }`). Type index signatures and mapped types pass. */
const COMPUTED_KEY = /(?:^|[{,])\s*\[(?!\s*[\w$]+\s*:)(?![^\]]*\bin\b)[^\]]*\]\s*\??:/
/** In the data module: an object built from keys at run time. */
const DYNAMIC_OBJECT = /\bObject\s*\.\s*(?:assign|defineProperty|defineProperties|setPrototypeOf)\b|\bReflect\s*\.\s*(?:set|defineProperty|apply|construct)\b/

export function isDataModule(file) {
  return /(^|\/)web\/src\/data\//.test(file.replaceAll('\\', '/'))
}

/** The line without a line comment (`//` that is not part of an address). */
function code(line) {
  return line.replace(/\r$/, '').replace(/(^|[^:'"`\\])\/\/.*$/, '$1').replace(/\/\*.*?\*\//g, '')
}

const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', shy: '' }

/**
 * Decodes HTML entities and JS escapes, and drops empty JSX expressions
 * (`Cl{''}aim`). Then (review 9 m-1) a `_` in a Tailwind `content-[…]` class
 * is a space, as Tailwind shows it, and look-alike letters are folded
 * (foldLookAlikes: NFKC, Cyrillic and Greek look-alikes).
 */
export function decodeText(text) {
  return foldLookAlikes(decodeEscapes(text)).replace(/content-\[[^\]]*\]/g, (m) => m.replace(/(?<!\\)_/g, ' '))
}

function decodeEscapes(text) {
  return text
    .replace(/\{\s*(['"`])\1\s*\}|\{\s*\/\*.*?\*\/\s*\}/g, '')
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);?/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&([a-z]+);/gi, (m, name) => NAMED_ENTITIES[name.toLowerCase()] ?? m)
    .replace(/\\u\{([0-9a-f]+)\}|\\u([0-9a-f]{4})|\\x([0-9a-f]{2})/gi, (_, a, b, c) => String.fromCodePoint(Number.parseInt(a ?? b ?? c, 16)))
    .replace(/[\u00ad\u200b-\u200d\u2060\ufeff]/g, '')
}

/** The text parts of a line: string literals, and JSX text that is not code. */
function textParts(body) {
  const parts = []
  for (const m of body.matchAll(/'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)) parts.push(m[1] ?? m[2] ?? m[3] ?? '')
  const outside = body.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`/g, ' ').replace(/\{[^{}]*\}/g, ' ')
  for (const m of outside.matchAll(/(?:^|(?<!=)>)([^<>]*)(?=<|$)/g)) {
    const segment = m[1] ?? ''
    if (!/[(){};=[\]]|\.\w|\w\.|=>|\b(?:const|let|var|import|export|return|type|interface)\b/.test(segment)) parts.push(segment)
  }
  return parts.map(decodeText)
}

/** The problems of each `createElement` call on a line. */
function createElementProblems(body) {
  const problems = []
  for (const m of body.matchAll(/\bcreateElement(?:NS)?\s*\(\s*([^)]*)/g)) {
    const args = m[1] ?? ''
    const literal = /^(?:['"`][^'"`]*['"`]\s*,\s*)?(['"`])([a-zA-Z][\w-]*)\1\s*(?:,|$)/.exec(args.trim())
    const tag = literal?.[2]?.toLowerCase()
    if (!tag) problems.push('form control')
    else if (FORM_TAGS.has(tag)) problems.push('form control')
    else if (REQUEST_TAGS.has(tag)) problems.push('request by an element')
  }
  return problems
}

/** True when an import on the line names a test file or a test library. */
function importsTestFile(body) {
  for (const m of body.matchAll(IMPORT_SPEC)) if (TEST_SPEC.test(m[1] ?? '')) return true
  return false
}

/**
 * The calls of fetch in `text`, each with its arguments, split at top-level
 * commas. `closed` is false when the call does not end in `text`. String
 * literals are skipped.
 */
export function fetchCalls(text) {
  const calls = []
  const re = /\bfetch\b/g
  let m
  while ((m = re.exec(text))) {
    let i = m.index + m[0].length
    while (/\s/.test(text[i] ?? '')) i++
    if (text[i] !== '(') {
      calls.push({ index: m.index, end: i, direct: false, args: [], closed: true })
      continue
    }
    const args = []
    let depth = 0
    let current = ''
    let closed = false
    for (i += 1; i < text.length; i++) {
      const ch = text[i]
      if (ch === "'" || ch === '"' || ch === '`') {
        let j = i + 1
        while (j < text.length && text[j] !== ch) j += text[j] === '\\' ? 2 : 1
        current += text.slice(i, j + 1)
        i = j
        continue
      }
      if (ch === '(' || ch === '{' || ch === '[') depth++
      if (ch === ')' || ch === '}' || ch === ']') {
        if (depth === 0 && ch === ')') {
          closed = true
          break
        }
        depth--
      }
      if (ch === ',' && depth === 0) {
        args.push(current.trim())
        current = ''
        continue
      }
      current += ch
    }
    if (current.trim()) args.push(current.trim())
    calls.push({ index: m.index, end: i, direct: true, args, closed })
    re.lastIndex = i
  }
  return calls
}

/** The problems of one fetch call in the data module. */
function fetchCallProblems(call) {
  if (!call.direct) return ['fetch used other than as a direct call in the data module']
  const problems = []
  const [url = '', init, ...rest] = call.args
  if (/\bnew\s+Request\b/.test(url)) problems.push('Request object in the data module')
  if (rest.length > 0) problems.push('fetch with more than two arguments in the data module')
  if (init !== undefined && (!init.startsWith('{') || /\.\.\./.test(init))) problems.push('request init that is not an object literal in the data module')
  return problems
}

/** Returns the reasons why `line` of `file` breaks R-23. */
export function findR23Problems(file, line) {
  const problems = []
  const text = line.replace(NAMESPACE, '')
  const body = code(text)
  if (isTestHelper(file)) {
    // Mocks of fetch are allowed here. The other rules still apply.
  } else {
    if (TEST_IMPORT.test(body)) problems.push('app code imports a test helper')
    else if (importsTestFile(body)) problems.push('app code imports a test file')
    if (GLOBAL_ACCESS.some((pattern) => pattern.test(body))) problems.push('computed access to a global object')
    if (!isDataModule(file)) {
      for (const [pattern, reason] of NETWORK) if (pattern.test(body)) problems.push(reason)
    } else if (isFile(file, UPLOAD_MODULE) && UPLOAD_POST_LINE.test(body)) {
      // The one POST of the upload exception. Nothing else on the line.
    } else {
      for (const [pattern, reason] of DATA_WRITE) if (pattern.test(body)) problems.push(reason)
      if (isFile(file, UPLOAD_MODULE) && /\bfetch\b/.test(body)) problems.push('request in the upload module other than the one POST')
      if (COMPUTED_KEY.test(body) || DYNAMIC_OBJECT.test(body)) problems.push('computed key in the data module')
      // A call that ends on this line. A call over more lines is checked per file.
      for (const call of fetchCalls(body)) if (call.closed) problems.push(...fetchCallProblems(call))
    }
  }
  if (NETWORK_IMPORT.test(body)) problems.push('network library import')
  if (ELEMENT_REQUEST.some((pattern) => pattern.test(body))) problems.push('request by an element')
  const made = createElementProblems(body)
  if (made.includes('request by an element') && !problems.includes('request by an element')) problems.push('request by an element')
  const formControl = (FORM_CONTROL.test(body) && !isAllowedFileInput(file, body)) || made.includes('form control') || SUBMIT.test(body)
  if (formControl) problems.push('form control')
  if (OUTSIDE.test(text)) problems.push('outside address')
  if (CSS_ADDRESS.test(text)) problems.push('CSS address that is not a relative path')
  if (RESIDENT_API.test(text)) problems.push('resident API or site address')
  // A sentence that says what cannot be done is marked by its author. The
  // mark does not work on a line with a button or a link.
  if (!line.includes('r23-text-ok:') || CONTROL_LINE.test(body)) {
    const decoded = decodeText(text)
    if (ITEM_ACTION.test(decoded)) problems.push('item action text')
    else if (ACTION_WORD.test(decodeText(body))) problems.push('item action word')
    else if (textParts(body).some((part) => LABEL_WORD.test(part) && !LABEL_WORD_ALLOWED.includes(part.trim()))) {
      problems.push('item action word')
    }
  }
  return problems
}

/** The fetch calls of a data module file that run over more than one line. */
export function findDataCallProblems(file, lines) {
  if (!isDataModule(file) || isFile(file, UPLOAD_MODULE)) return []
  const text = lines.map((line) => code(line)).join('\n')
  const problems = []
  for (const call of fetchCalls(text)) {
    // A call on one line is checked by findR23Problems.
    if (call.closed && !text.slice(call.index, call.end).includes('\n')) continue
    const start = text.slice(0, call.index).split('\n').length
    for (const reason of fetchCallProblems(call)) problems.push(`${file}:${start} ${reason}`)
    if (!call.closed) problems.push(`${file}:${start} fetch call that does not end`)
  }
  return problems
}

/** A file in web/src/data/ that is not on the allow-list. */
export function findDataFileProblems(files) {
  return files
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) => isDataModule(f) && !isTestFile(f))
    .filter((f) => !DATA_FILES.includes(f.replace(/^.*web\/src\/data\//, '')))
    .map((f) => `${f} new file in the data module (not on the allow-list of scripts/check-r23.mjs)`)
}

/**
 * The file rules of the upload module: at most one POST line, and the dataset
 * check comes before it.
 */
export function findUploadModuleProblems(file, lines) {
  if (!isFile(file, UPLOAD_MODULE)) return []
  const posts = lines.flatMap((line, i) => (UPLOAD_POST_LINE.test(code(line)) ? [i] : []))
  const guard = lines.findIndex((line) => UPLOAD_GUARD_LINE.test(code(line)))
  const problems = []
  if (posts.length > 1) problems.push(`${file} more than one POST in the upload module`)
  if (posts.length === 1 && !(guard >= 0 && guard < posts[0])) problems.push(`${file} the POST comes before the dataset check`)
  return problems
}

/** A test file. Not bundled: app code may not import it (see findR23Problems). */
export function isTestFile(file) {
  return /\.(test|spec|e2e)\.[cm]?[jt]sx?$/.test(file)
}

/** The extensions of the files that Vite can bundle or run. */
export const WEB_EXTENSIONS = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts', '.css', '.html', '.vue', '.svelte']

/**
 * All the R-23 problems of one web file, given its text. Each problem starts
 * with `<file>:<line>` or `<file>`. `project` (collectConstants of
 * r23-ast.mjs) lets the parsed rules fold constants of other modules.
 */
export function findFileProblems(file, text, project) {
  const lines = text.split(/\r?\n/)
  const problems = []
  problems.push(...findUploadModuleProblems(file, lines))
  problems.push(...findDataCallProblems(file, lines))
  lines.forEach((line, i) => {
    for (const reason of findR23Problems(file, line)) problems.push(`${file}:${i + 1} ${reason}`)
  })
  // The parsed rules (scripts/r23-ast.mjs): script files under web/src only.
  for (const { line, reason } of findParsedProblems(file, text, project)) problems.push(`${file}:${line} ${reason}`)
  return problems
}

/** Each dir is a web folder (it holds `src/`, `index.html`, `vite.config.ts`). */
export function checkDirs(dirs) {
  const problems = []
  let files = 0
  for (const dir of dirs) {
    const { files: all, refused } = listWebSources(dir, WEB_EXTENSIONS)
    for (const folder of refused) problems.push(`${folder} folder not allowed under web/src (a dot folder, dist or node_modules)`)
    problems.push(...findDataFileProblems(all))
    // Node config of Tailwind and PostCSS: not bundled, not run by the app.
    const read = all.filter((file) => !isTestFile(file) && !/(^|[\\/])(tailwind|postcss)\.config\./.test(file)).map((file) => [file, readFileSync(file, 'utf8')])
    // The exported string constants of all modules, so a name or a label split over modules is folded.
    const project = collectConstants(read.filter(([file]) => isParsedFile(file)))
    for (const [file, text] of read) {
      files += 1
      problems.push(...findFileProblems(file, text, project))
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
