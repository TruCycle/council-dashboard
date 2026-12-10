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
  return readFileSync(path, 'utf8').split(/\r?\n/)
}

/**
 * Lists the files under the web folder `webDir` that Vite can bundle or run.
 * Under `src/` nothing is skipped: a folder whose name starts with "." or is
 * "dist" or "node_modules" is read, and also returned in `refused`. Outside
 * `src/`, the build output (`dist`), dot folders and node_modules are skipped.
 */
export function listWebSources(webDir, extensions) {
  const files = []
  const refused = []
  const walk = (dir, inSrc) => {
    let entries
    try {
      entries = readdirSync(dir)
    } catch {
      return
    }
    for (const name of entries) {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) {
        const odd = name === 'node_modules' || name === 'dist' || name.startsWith('.')
        if (inSrc && odd) refused.push(path)
        if (name === 'node_modules' || (!inSrc && odd)) continue
        walk(path, inSrc || (dir === webDir && name === 'src'))
      } else if (extensions.some((ext) => name.endsWith(ext))) {
        files.push(path)
      }
    }
  }
  walk(webDir, false)
  return { files, refused }
}
