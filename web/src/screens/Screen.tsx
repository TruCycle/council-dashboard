import type { Role } from '@council/contracts'
import { useCallback, useState, type ReactNode } from 'react'
import type { Showcase } from '../data/source'
import { useShowcase, useStaffAccess } from '../data/useShowcase'
import { CouncilShell, LoadErrorCard, LoadingState, ScopeLine } from '../parts'

interface ScreenProps {
  readonly title: string
  readonly lead: string
  /** False for a screen with no scope line (for example S18). */
  readonly scope?: boolean
  /** Default: officer. Silo KC will supply the role from the verified token. */
  readonly role?: Role
  readonly children: (data: Showcase, retry: () => void) => ReactNode
}

/**
 * The frame of a data screen. It loads the snapshot through source.ts and
 * shows the shell in each state: loading (a skeleton), could not load, ready.
 */
export function Screen({ title, lead, scope = true, role, children }: ScreenProps) {
  const { state, retry: load } = useShowcase()
  // Asks the Worker once in a visit whether the staff entries may show.
  useStaffAccess('once')
  // After "Try again" the button goes away. The shell then puts the focus on the h1.
  const [focusRequest, setFocusRequest] = useState(0)
  const retry = useCallback(() => {
    load()
    setFocusRequest((n) => n + 1)
  }, [load])
  const manifest = state.status === 'ready' ? state.data.manifest : null
  return (
    <CouncilShell
      title={title}
      lead={lead}
      role={role}
      focusRequest={focusRequest}
      council={manifest?.council.name ?? ''}
      // The banner says "Synthetic data" until a manifest says that it is not.
      synthetic={manifest?.synthetic ?? true}
      scope={scope && manifest ? <ScopeLine manifest={manifest} /> : undefined}
    >
      {state.status === 'loading' ? <LoadingState label={`Loading ${title}`} variant="page" /> : null}
      {state.status === 'error' ? <LoadErrorCard onRetry={retry} /> : null}
      {state.status === 'ready' ? children(state.data, retry) : null}
    </CouncilShell>
  )
}
