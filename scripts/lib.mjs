import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

/** Lists files under `dir` whose name ends with one of `extensions`. */
export function listFiles(dir, extensions) {
  let out = []
  let entries
  try {
    entries = readdirSync(dir)
  } catch {
    return out
  }
  for (const name of entries) {
    if (name === 'node_modules' || name === 'dist' || name.startsWith('.')) continue
    const path = join(dir, name)
    if (statSync(path).isDirectory()) out = out.concat(listFiles(path, extensions))
    else if (extensions.some((ext) => name.endsWith(ext))) out.push(path)
  }
  return out
}

export function readLines(path) {
  return readFileSync(path, 'utf8').split('\n')
}
