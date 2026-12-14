// Generates an offline hashed access-key credential pair for the Council Dashboard Worker.
// Writes nothing to disk and makes zero network requests.
// Usage: node scripts/mint-access-key.mjs --id <key_id> --council <council_id> [--role officer|staff] [--days 14] [--origin https://dashboard.trucycle.co.uk]
import { createHash, randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const KEY_ID_RE = /^[a-z0-9][a-z0-9_-]{1,63}$/
const COUNCIL_ID_RE = /^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]$|^[a-z0-9]$/
const ROLES = new Set(['officer', 'staff'])

/** Generates a single hashed Worker secret line + tester credential bundle. */
export function buildAccessKeyBundle({
  id,
  council,
  role = 'officer',
  days = 14,
  origin = 'https://dashboard.trucycle.co.uk',
  nowMs = Date.now(),
}) {
  if (typeof id !== 'string' || !KEY_ID_RE.test(id)) {
    throw new Error('id must match ^[a-z0-9][a-z0-9_-]{1,63}$')
  }
  if (typeof council !== 'string' || !COUNCIL_ID_RE.test(council) || council.length > 64) {
    throw new Error('council must match safe lowercase slug id')
  }
  if (!ROLES.has(role)) {
    throw new Error('role must be officer or staff')
  }
  if (!Number.isInteger(days) || days < 1 || days > 365) {
    throw new Error('days must be an integer between 1 and 365')
  }
  if (typeof origin !== 'string' || !/^https:\/\/[a-z0-9.-]+$/i.test(origin)) {
    throw new Error('origin must be an https:// origin without trailing slash')
  }

  const secret = randomBytes(32).toString('base64url')
  const sha256Hex = createHash('sha256').update(secret, 'utf8').digest('hex')
  const expiresAtIso = `${new Date(nowMs + days * 86_400_000).toISOString().slice(0, 19)}Z`

  return {
    keyId: id,
    secret,
    bearerToken: `${id}.${secret}`,
    workerSecretEntry: `${id}:${sha256Hex}=${council}:${role}@${expiresAtIso}`,
    expiresAtIso,
    origin,
  }
}

function parseCliArgs(argv) {
  const out = {}
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (!arg || !arg.startsWith('--')) continue
    const key = arg.slice(2)
    const val = argv[i + 1]
    if (!val || val.startsWith('--')) throw new Error(`Missing value for --${key}`)
    out[key] = val
    i += 1
  }
  return out
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = parseCliArgs(process.argv.slice(2))
  const days = args.days === undefined ? 14 : Number.parseInt(args.days, 10)
  const bundle = buildAccessKeyBundle({
    id: args.id ?? '',
    council: args.council ?? '',
    role: args.role ?? 'officer',
    days,
    origin: args.origin ?? 'https://dashboard.trucycle.co.uk',
  })

  console.log('# 1. Add this line to Cloudflare Worker secret COUNCIL_ACCESS_KEYS:')
  console.log(bundle.workerSecretEntry)
  console.log('')
  console.log('# 2. Browser sign-in credentials (when ACCESS_KEY_AUTH_ENABLED="true"):')
  console.log(`Username: ${bundle.keyId}`)
  console.log(`Password: ${bundle.secret}`)
  console.log(`Expires:  ${bundle.expiresAtIso}`)
  console.log('')
  console.log('# 3. Programmatic API test commands (read-only /data/*):')
  console.log(`curl -sS -H "Authorization: Bearer ${bundle.bearerToken}" "${bundle.origin}/data/index.json"`)
}
