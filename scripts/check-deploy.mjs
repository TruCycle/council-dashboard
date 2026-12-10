// The Worker assets must not hold the showcase data. The preview build
// (`npm run build`) copies web/public/data into web/dist/data for the local
// preview. The deploy build (`npm run build:deploy`) does not. In a deployment
// the Worker serves /data/ from the snapshot store, never from the assets.
// Usage: node scripts/check-deploy.mjs [dir]   (default: web/dist)
import { existsSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

function allFiles(dir) {
  let out = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) out = out.concat(allFiles(path))
    else out.push(path)
  }
  return out
}

/** The reasons why the build in `dir` may not be the Worker assets. */
export function findDeployProblems(dir) {
  if (!existsSync(join(dir, 'index.html'))) return ['no index.html: run npm run build:deploy first']
  const problems = []
  if (existsSync(join(dir, 'data'))) problems.push('data/ folder in the deploy build')
  for (const file of allFiles(dir)) {
    const path = relative(dir, file).replaceAll('\\', '/')
    if (/\.(json|geojson)$/i.test(path)) problems.push(`data file ${path}`)
  }
  return problems
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2] ?? 'web/dist'
  const problems = findDeployProblems(dir)
  if (problems.length) {
    console.error(`The deploy build in ${dir} is not safe for the Worker assets:`)
    for (const p of problems) console.error(`  ${p}`)
    process.exit(1)
  }
  console.log(`Deploy check passed (${dir}: no data folder, no data file).`)
}
