// The council dashboard Worker. Read only, one council per verified token.
//
// Order of checks on every request:
//   1. configuration (missing or bad → 500, never allow)
//   2. method for the path family (other → 405 with Allow)
//   3. Access token in `Cf-Access-Jwt-Assertion` (missing or invalid → 401;
//      key set not reachable → 503). No cookie fallback: Access always sends
//      this header to the origin, and a cookie would be sent cross-site too.
//   4. council and role from the token claims (not allowed → 403)
//   5. route: /data/* (storage), /upload/<dataset> (quarantine), else ASSETS
//      (only a path in its exact spelling, see `serveApp`)
// When the server flag UPLOADS_ENABLED is not exactly "true" (owner decision
// D-38), an /upload path is not special: it goes through the same steps as any
// unknown path outside /data/ (405, 401, 503, 403, then ASSETS), so it gets
// the same answer. No body is read and the upload store is not touched.
// Every response passes through `finalize` (security headers, no CORS).
import { finalize, plain } from './headers'
import { councilFromServiceToken, verifyAccessKeyAuthorization } from './access-keys'
import { councilFromClaims } from './claims'
import { readConfig, type Config } from './config'
import { handleData } from './data'
import { JwksCache, verifyAccessJwt, type JwksFetcher } from './jwt'
import { isDataFamily, isServableAppPath, isUploadFamily, rawPathname } from './paths'
import { handleUpload } from './upload'
import type { AssetsFetcher, Env, ExecutionContextLike } from './types'

export type { Env } from './types'

export interface WorkerDeps {
  fetchJwks: JwksFetcher
  now: () => number
  newId: () => string
}

const READ_METHODS = ['GET', 'HEAD']
const UPLOAD_METHODS = ['POST']

/** Fetches the team key set. Used in a deployment only; tests inject a fake. */
export const fetchJwksOverNetwork: JwksFetcher = async (url) => {
  const response = await fetch(url, { headers: { accept: 'application/json' }, redirect: 'error' })
  if (!response.ok) throw new Error('key set not available')
  return response.json()
}

/** Asks ASSETS for an app file. Conditional headers are removed (no 304, no store). */
async function serveApp(request: Request, url: URL, assets: AssetsFetcher): Promise<Response> {
  // Only the exact spelling reaches ASSETS: a path that the URL parser changed
  // (dot segments, an encoded dot, a backslash) is an unknown path (review 5 m-B).
  if (rawPathname(request.url) !== url.pathname) return plain(404)
  if (!isServableAppPath(url.pathname)) return plain(404)
  const headers = new Headers(request.headers)
  for (const name of ['if-none-match', 'if-modified-since', 'if-match', 'if-unmodified-since', 'if-range', 'range']) {
    headers.delete(name)
  }
  const response = await assets.fetch(new Request(url.toString(), { method: request.method, headers }))
  if (response.status === 404) {
    void response.body?.cancel().catch(() => undefined)
    return plain(404)
  }
  return response
}

function withAuthVary(response: Response, config: Config): Response {
  if (!config.accessKeyAuthEnabled) return response
  const headers = new Headers(response.headers)
  const existing = (headers.get('Vary') ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter((v) => v && v.toLowerCase() !== 'authorization')
  headers.set('Vary', [...existing, 'Authorization'].join(', '))
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

export function createWorker(deps: Partial<WorkerDeps> = {}) {
  const now = deps.now ?? (() => Date.now())
  const newId = deps.newId ?? (() => crypto.randomUUID())
  const jwks = new JwksCache(deps.fetchJwks ?? fetchJwksOverNetwork, now)

  async function route(request: Request, env: Env): Promise<Response> {
    const config = readConfig(env)
    if (!config) return plain(500)

    const url = new URL(request.url)
    // Flag off: an /upload path is routed like any other unknown app path.
    const upload = config.uploadsEnabled && isUploadFamily(url.pathname)
    const allowed = upload ? UPLOAD_METHODS : READ_METHODS
    if (!allowed.includes(request.method)) return withAuthVary(plain(405, { Allow: allowed.join(', ') }), config)

    if (request.headers.has('Cf-Access-Jwt-Assertion')) {
      const token = request.headers.get('Cf-Access-Jwt-Assertion') ?? ''
      if (!token) return withAuthVary(plain(401), config)
      const verified = await verifyAccessJwt(token, {
        teamDomain: config.teamDomain,
        audience: config.audience,
        keys: jwks,
        nowSeconds: Math.floor(now() / 1000),
      })
      if (!verified.ok) return withAuthVary(plain(verified.reason === 'unavailable' ? 503 : 401), config)

      const tenant =
        councilFromClaims(verified.payload, config.allowedCouncils, config.emailMap) ??
        councilFromServiceToken(verified.payload, config.allowedCouncils, config.serviceTokenMap)
      if (!tenant) return withAuthVary(plain(403), config)

      if (upload) {
        return withAuthVary(
          await handleUpload(request, url, tenant, verified.payload, { uploads: config.uploads, snapshots: config.snapshots, newId, now }),
          config,
        )
      }
      if (isDataFamily(url.pathname)) return withAuthVary(await handleData(url, tenant, config.snapshots), config)
      return withAuthVary(await serveApp(request, url, config.assets), config)
    }

    if (config.accessKeyAuthEnabled && config.accessKeyMap) {
      const tenant = await verifyAccessKeyAuthorization(
        request.headers.get('Authorization'),
        config.accessKeyMap,
        config.allowedCouncils,
        now(),
      )
      if (!tenant) {
        return plain(401, {
          'WWW-Authenticate': 'Basic realm="TruCycle Council Dashboard", charset="UTF-8"',
          Vary: 'Authorization',
        })
      }
      // Access-key logins are strictly read-only: quarantine CSV uploads remain person-bound.
      if (upload) return plain(403, { Vary: 'Authorization' })
      if (isDataFamily(url.pathname)) return withAuthVary(await handleData(url, tenant, config.snapshots), config)
      return withAuthVary(await serveApp(request, url, config.assets), config)
    }

    return plain(401)
  }

  return {
    // The context is not used: no background work, no Cache API.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    async fetch(request: Request, env: Env, ctx?: ExecutionContextLike): Promise<Response> {
      let response: Response
      try {
        response = await route(request, env)
      } catch {
        response = plain(500)
      }
      return finalize(request, response)
    },
  }
}

export default createWorker()
