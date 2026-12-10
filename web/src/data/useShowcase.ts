import { useCallback, useEffect, useState } from 'react'
import { loadShowcase, type Showcase } from './source'

export type ShowcaseState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; data: Showcase }

/** Loads the snapshot through source.ts. `retry` loads it again. */
export function useShowcase(): { state: ShowcaseState; retry: () => void } {
  const [state, setState] = useState<ShowcaseState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let live = true
    setState({ status: 'loading' })
    loadShowcase().then(
      (data) => live && setState({ status: 'ready', data }),
      () => live && setState({ status: 'error' }),
    )
    return () => {
      live = false
    }
  }, [attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  return { state, retry }
}
