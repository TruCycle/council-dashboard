// The deploy build of the web app: the Worker assets (worker/wrangler.toml,
// [assets] directory = ../web/dist). It is the preview build without the
// showcase data: web/public/data is not copied. The other public files (the
// upload templates) are copied. Then run `npm run check:deploy`.
// Usage: node scripts/build-deploy.mjs
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, resolve, sep } from 'node:path'
import { build } from 'vite'

const web = resolve('web')
const publicDir = join(web, 'public')
const staged = mkdtempSync(join(tmpdir(), 'council-deploy-public-'))
try {
  execFileSync('npm', ['run', 'typecheck', '-w', 'web'], { stdio: 'inherit' })
  cpSync(publicDir, staged, {
    recursive: true,
    filter: (source) => {
      const path = relative(publicDir, source)
      return path !== 'data' && !path.startsWith(`data${sep}`)
    },
  })
  // Tailwind and PostCSS find their config from the working folder.
  process.chdir(web)
  await build({
    root: web,
    configFile: join(web, 'vite.config.ts'),
    publicDir: staged,
    build: { outDir: join(web, 'dist'), emptyOutDir: true },
  })
} finally {
  rmSync(staged, { recursive: true, force: true })
}
