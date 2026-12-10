import type { Operations } from '@council/contracts'
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { loadOperations, loadShowcase, loadSnapshotList, type Showcase, type SnapshotEntry } from './source'

export type ShowcaseState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: Showcase }

/**
 * Loads the snapshot through source.ts: the newest, or `snapshotId` when it
 * is given (it must be in the index). `retry` loads it again. When the
 * screen goes away, the requests of the screen are cancelled. With
 * `enabled` false nothing is loaded (the state stays "loading").
 */
export function useShowcase(enabled = true, snapshotId?: string): { state: ShowcaseState; retry: () => void } {
  const [state, setState] = useState<ShowcaseState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    setState({ status: 'loading' })
    loadShowcase(controller.signal, snapshotId).then(
      (data) => {
        if (!controller.signal.aborted) setState({ status: 'ready', data })
      },
      () => {
        // A cancelled load is not an error: the screen is gone.
        if (!controller.signal.aborted) setState({ status: 'error' })
      },
    )
    return () => controller.abort()
  }, [attempt, enabled, snapshotId])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  return { state, retry }
}

export type SnapshotListState = { status: 'loading' } | { status: 'error' } | { status: 'ready'; snapshots: SnapshotEntry[] }

/** The snapshots of the index, newest first (the snapshot picker of S10). */
export function useSnapshotList(): SnapshotListState {
  const [state, setState] = useState<SnapshotListState>({ status: 'loading' })
  useEffect(() => {
    const controller = new AbortController()
    loadSnapshotList(controller.signal).then(
      (snapshots) => {
        if (!controller.signal.aborted) setState({ status: 'ready', snapshots })
      },
      () => {
        if (!controller.signal.aborted) setState({ status: 'error' })
      },
    )
    return () => controller.abort()
  }, [])
  return state
}

// ---------------------------------------------------------------------------
// Staff access: may this browser show the staff screens?
// ---------------------------------------------------------------------------
//
// The web app cannot read the token. The Worker is the authority: it serves
// operations.json to role staff and answers 404 to every other role. So the
// app asks for that file (`loadOperations`) and keeps the last answer for
// the visit. The answer only shows or hides menu entries and pages; it gives
// no data. Each staff page asks again, and the Worker checks each request.

export type StaffAccess =
  /** Not asked yet in this visit. */
  | { status: 'unknown' }
  /** A staff page is asking now. */
  | { status: 'checking' }
  | { status: 'staff'; snapshotId: string; operations: Operations }
  /** The Worker answered 404. */
  | { status: 'officer' }
  /** Any other answer: an error, never a role. */
  | { status: 'error' }

/**
 * - `read`: the last answer only, no request. For the shell and the pages
 *   with no data.
 * - `once`: asks when there is no answer yet in this visit. For the council
 *   data screens, so that the menu can show the staff entries.
 * - `fresh`: asks on each visit of the page and on `retry`. For S12 and S13.
 */
export type StaffAccessMode = 'read' | 'once' | 'fresh'

let shared: StaffAccess = { status: 'unknown' }
const listeners = new Set<() => void>()

function publish(next: StaffAccess): void {
  shared = next
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

const readShared = () => shared

/** Forgets the last answer. Tests call it between tests. */
export function resetStaffAccess(): void {
  publish({ status: 'unknown' })
}

export function useStaffAccess(mode: StaffAccessMode = 'read'): { access: StaffAccess; retry: () => void } {
  const access = useSyncExternalStore(subscribe, readShared, readShared)
  const [attempt, setAttempt] = useState(0)
  // The attempt whose answer has come. Until then a `fresh` page is "checking".
  const [answered, setAnswered] = useState<number | null>(null)

  useEffect(() => {
    if (mode === 'read') return
    if (mode === 'once' && shared.status !== 'unknown') return
    const controller = new AbortController()
    const done = (next: StaffAccess) => {
      if (controller.signal.aborted) return
      publish(next)
      setAnswered(attempt)
    }
    // Promise.resolve: a load that throws at once is an error state too.
    Promise.resolve()
      .then(() => loadOperations(controller.signal))
      .then(
        (result) => done(result.status === 'staff' ? result : { status: 'officer' }),
        () => done({ status: 'error' }),
      )
    return () => controller.abort()
  }, [mode, attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  if (mode === 'fresh' && answered !== attempt) return { access: { status: 'checking' }, retry }
  return { access, retry }
}
