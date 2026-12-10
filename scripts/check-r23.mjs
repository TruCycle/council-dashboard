// Rule R-23: the dashboard is read-only. No screen, route or call lets a
// council user list, claim, collect, edit or remove an item.
// Usage: node scripts/check-r23.mjs [dir ...]   (default: web/src worker/src)
//
// The one write that the plan allows is the council data upload. A file whose
// path contains "upload" may send a POST. No other file may.
import { fileURLToPath } from 'node:url'
import { listFiles, readLines } from './lib.mjs'

const ITEM_ACTION =
  /\b(list|claim|collect|reserve|request|edit|remove|delete|withdraw)\s+(an?\s+|this\s+|the\s+|your\s+)?items?\b/i
const WRITE_METHOD = /method\s*:\s*['"`](PUT|PATCH|DELETE)['"`]/i
const POST_METHOD = /method\s*:\s*['"`]POST['"`]/i
const RESIDENT_API = /api(-staging)?\.trucycle\.co\.uk/i

/** Returns the reasons why `line` of `file` breaks R-23. */
export function findR23Problems(file, line) {
  if (line.includes('r23-ok:')) return []
  const problems = []
  if (ITEM_ACTION.test(line)) problems.push('item action text')
  if (WRITE_METHOD.test(line)) problems.push('write method')
  if (POST_METHOD.test(line) && !/upload/i.test(file)) problems.push('POST outside the upload route')
  if (RESIDENT_API.test(line)) problems.push('call to the resident API')
  return problems
}

export function checkDirs(dirs) {
  const problems = []
  for (const dir of dirs) {
    for (const file of listFiles(dir, ['.ts', '.tsx', '.html'])) {
      if (/\.test\.tsx?$/.test(file)) continue
      readLines(file).forEach((line, i) => {
        for (const reason of findR23Problems(file, line)) {
          problems.push(`${file}:${i + 1} ${reason}`)
        }
      })
    }
  }
  return problems
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dirs = process.argv.slice(2).length ? process.argv.slice(2) : ['web/src', 'worker/src']
  const problems = checkDirs(dirs)
  if (problems.length) {
    console.error('Rule R-23 (read only) is broken:')
    for (const p of problems) console.error(`  ${p}`)
    process.exit(1)
  }
  console.log(`R-23 check passed (${dirs.join(', ')}).`)
}
