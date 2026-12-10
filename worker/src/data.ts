// GET|HEAD /data/<rest>: one stored file of the token council, byte for byte.
// No query, filter, sum or other computed figure: the query string is ignored.
import type { Tenant } from './claims'
import { plain } from './headers'
import { BOUNDARY_FILE, dataKey, parseDataPath } from './paths'
import type { SnapshotStore } from './types'

/** Files that only role `staff` may read. An officer gets 404. */
const STAFF_ONLY_FILES: ReadonlySet<string> = new Set(['operations.json'])

export async function handleData(url: URL, tenant: Tenant, snapshots: SnapshotStore): Promise<Response> {
  const target = parseDataPath(url.pathname)
  if (!target) return plain(404)
  if (target.kind === 'file' && STAFF_ONLY_FILES.has(target.file) && tenant.role !== 'staff') return plain(404)

  const object = await snapshots.get(dataKey(tenant.council, target))
  if (!object || !object.body) return plain(404)

  // The content type is set here, never taken from stored metadata.
  const isBoundary = target.kind === 'file' && target.file === BOUNDARY_FILE
  const headers: Record<string, string> = {
    'Content-Type': isBoundary ? 'application/geo+json; charset=utf-8' : 'application/json; charset=utf-8',
  }
  if (typeof object.size === 'number') headers['Content-Length'] = String(object.size)
  // Review 4 minor 4: the role of the verified token, on the index only. The
  // web app asks for operations.json only when this says "staff", so an
  // officer screen makes no request that ends in a 404. It is a hint and gives
  // no data: the staff-only check above still decides each request.
  if (target.kind === 'index') headers['X-Council-Role'] = tenant.role
  return new Response(object.body, { status: 200, headers })
}
