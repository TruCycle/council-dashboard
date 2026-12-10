// The council dashboard Worker. Read only, one council per verified token.
//
// Order of checks on every request:
//   1. configuration (missing or bad → 500, never allow)
//   2. method for the path family (other → 405 with Allow)
//   3. Access token in `Cf-Access-Jwt-Assertion` (missing or invalid → 401;
//      key set not reachable → 503). No cookie fallback: Access always sends
//      this header to the origin, and a cookie would be sent cross-site too.
//   4. council and role from the one claim source of CLAIM_SOURCE: the token
//      claims ("token_claims") or COUNCIL_MAP by the verified email or
//      service token name ("email_map"). Not allowed or not found → 403.
//   5. route: /data/* (storage), /upload/<dataset> (quarantine), else ASSETS
//      (only a path in its exact spelling, see `serveApp`)
// When the server flag UPLOADS_ENABLED is not exactly "true" (owner decision
// D-38), an /upload path is not special: it goes through the same steps as any
// unknown path outside /data/ (405, 401, 503, 403, then ASSETS), so it gets
// the same answer. No body is read and the upload store is not touched.
// Every response passes through `finalize` (security headers, no CORS).
import { finalize, plain } from './headers'
import { tenantFromPayload } from './claims'
import { readConfig } from './config'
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
    if (!allowed.includes(request.method)) return plain(405, { Allow: allowed.join(', ') })

    const token = request.headers.get('Cf-Access-Jwt-Assertion')
    if (!token) return plain(401)
    const verified = await verifyAccessJwt(token, {
      teamDomain: config.teamDomain,
      audience: config.audience,
      keys: jwks,
      nowSeconds: Math.floor(now() / 1000),
    })
    if (!verified.ok) return plain(verified.reason === 'unavailable' ? 503 : 401)

    const tenant = tenantFromPayload(verified.payload, config)
    if (!tenant) return plain(403)

    if (upload) {
      return handleUpload(request, url, tenant, verified.payload, { uploads: config.uploads, snapshots: config.snapshots, newId, now })
    }
    if (isDataFamily(url.pathname)) return handleData(url, tenant, config.snapshots)
    return serveApp(request, url, config.assets)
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
