import { useCallback, useEffect, useState } from 'react'
import { loadShowcase, type Showcase } from './source'

export type ShowcaseState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: Showcase }

/**
 * Loads the snapshot through source.ts. `retry` loads it again. When the
 * screen goes away, the requests of the screen are cancelled.
 */
export function useShowcase(): { state: ShowcaseState; retry: () => void } {
  const [state, setState] = useState<ShowcaseState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setState({ status: 'loading' })
    loadShowcase(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setState({ status: 'ready', data })
      },
      () => {
        // A cancelled load is not an error: the screen is gone.
        if (!controller.signal.aborted) setState({ status: 'error' })
      },
    )
    return () => controller.abort()
  }, [attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  return { state, retry }
}
