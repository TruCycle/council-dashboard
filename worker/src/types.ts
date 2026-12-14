// Small interfaces for the Worker bindings. They are a subset of the Cloudflare
// types (R2Bucket, Fetcher), so tests can use in-memory fakes.

/** What `SNAPSHOTS.get` returns for a found object (R2ObjectBody subset). */
export interface StoredObject {
  body: ReadableStream<Uint8Array> | null
  size?: number
}

/** Read side of an R2-style bucket. */
export interface SnapshotStore {
  get(key: string): Promise<StoredObject | null>
}

export interface PutOptions {
  httpMetadata?: { contentType?: string }
  customMetadata?: Record<string, string>
}

export interface ListOptions {
  prefix: string
  limit: number
}

/** R2 `list` result subset. */
export interface ListResult {
  objects: { key: string }[]
  truncated: boolean
}

/**
 * The upload bucket (R2-style). `put` stores a file in quarantine. `list` is
 * used only to count the files of one council and one day (the daily limit).
 * No get, no delete.
 */
export interface UploadStore {
  put(key: string, value: Uint8Array, options?: PutOptions): Promise<unknown>
  list(options: ListOptions): Promise<ListResult>
}

/** The static assets binding (`[assets] binding = "ASSETS"`). */
export interface AssetsFetcher {
  fetch(request: Request): Promise<Response>
}

/** Bindings and vars from wrangler.toml. All are checked before use. */
export interface Env {
  ACCESS_TEAM_DOMAIN?: unknown
  ACCESS_AUD?: unknown
  ALLOWED_COUNCILS?: unknown
  /** L3 stage 1: `address=council[:role]` or `@domain=council[:role]`, split by `;`. A Worker secret, never in the repo. */
  COUNCIL_EMAIL_MAP?: unknown
  /** Optional Cloudflare Access Service Token mapping: `<client_id>=<council>[:<role>]`, split by `;`. Worker secret. */
  COUNCIL_SERVICE_TOKEN_MAP?: unknown
  /** Default-off flag (`"true"` enables Worker-native Basic/Bearer access keys alongside Cloudflare Access JWTs). */
  ACCESS_KEY_AUTH_ENABLED?: unknown
  /** Hashed access keys when `ACCESS_KEY_AUTH_ENABLED` is `"true"`: `<key_id>:<sha256_hex>=<council>[:<role>]@<utc_iso>`. Worker secret. */
  COUNCIL_ACCESS_KEYS?: unknown
  /** The server upload flag. Uploads are on only for the exact string "true". */
  UPLOADS_ENABLED?: unknown
  SNAPSHOTS?: unknown
  UPLOADS?: unknown
  ASSETS?: unknown
}

export interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void
  passThroughOnException?(): void
}
