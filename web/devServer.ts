// A plugin for the dev and preview servers of Vite. It is not part of the
// app bundle and makes no request.
//
// By default both servers answer an unknown path with index.html and status
// 200, so that the routes of the app work. For a file under `/data/` that is
// wrong: the data guard of the app would get an HTML page in place of a
// missing snapshot file. This plugin answers 404 for each path under
// `<base>data/` that is not a file in the data folder. Every other path is not
// changed. In a deployment the Worker serves `/data/`, not these servers.
import { statSync } from 'node:fs'
import { resolve, sep } from 'node:path'
import type { Connect, Plugin, ResolvedConfig } from 'vite'

function isFile(path: string): boolean {
  try {
    return statSync(path).isFile()
  } catch {
    return false
  }
}

export function dataNotFound(): Plugin {
  let config: ResolvedConfig | undefined

  /** `folder` is the folder that holds `data/`: public in dev, the build output in preview. */
  const guard =
    (folder: () => string): Connect.NextHandleFunction =>
    (req, res, next) => {
      const prefix = `${config?.base ?? '/'}data/`
      const path = (req.url ?? '').split(/[?#]/)[0] ?? ''
      if (!path.startsWith(prefix)) return next()
      let name = ''
      try {
        name = decodeURIComponent(path.slice(prefix.length))
      } catch {
        name = ''
      }
      const root = folder() ? resolve(folder(), 'data') : ''
      const file = root ? resolve(root, name) : ''
      if (root && file.startsWith(root + sep) && isFile(file)) return next()
      res.statusCode = 404
      res.setHeader('content-type', 'text/plain; charset=utf-8')
      res.end('Not found')
    }

  return {
    name: 'data-not-found',
    configResolved(resolved) {
      config = resolved
    },
    // Added directly, not in a returned function: it runs before the
    // fallback of Vite to index.html.
    configureServer(server) {
      server.middlewares.use(guard(() => config?.publicDir ?? ''))
    },
    configurePreviewServer(server) {
      server.middlewares.use(guard(() => (config ? resolve(config.root, config.build.outDir) : '')))
    },
  }
}
