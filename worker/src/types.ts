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

/** Write side of an R2-style bucket. Only `put` is used: no list, no delete. */
export interface UploadStore {
  put(key: string, value: Uint8Array, options?: PutOptions): Promise<unknown>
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
  /** Server capability: only the exact string 'true' enables uploads. */
  UPLOADS_ENABLED?: unknown
  SNAPSHOTS?: unknown
  UPLOADS?: unknown
  ASSETS?: unknown
}

export interface ExecutionContextLike {
  waitUntil(promise: Promise<unknown>): void
  passThroughOnException?(): void
}
