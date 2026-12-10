import type { Operations } from '@council/contracts'
import { useCallback, useState, type ReactNode } from 'react'
import type { Showcase } from '../data/source'
import { useShowcase, useStaffAccess } from '../data/useShowcase'
import { CouncilShell, LoadErrorCard, LoadingState, ScopeLine } from '../parts'
import { NotAvailable } from './Placeholder'

interface StaffScreenProps {
  readonly title: string
  readonly lead: string
  readonly children: (data: Showcase, operations: Operations) => ReactNode
}

/**
 * The frame of a staff screen (S12, S13). It asks the Worker for
 * operations.json each time the page opens. The Worker decides: a 404 gives
 * "Not available", as for any other page that a council officer cannot
 * open. Any other failure, or a bad file, is the load error card. Only after
 * the Worker has served the file does the page load the council files.
 */
export function StaffScreen({ title, lead, children }: StaffScreenProps) {
  const { access, retry: recheck } = useStaffAccess('fresh')
  const staff = access.status === 'staff'
  const { state, retry: reload } = useShowcase(staff)
  const [focusRequest, setFocusRequest] = useState(0)
  const retry = useCallback(() => {
    recheck()
    reload()
    setFocusRequest((n) => n + 1)
  }, [recheck, reload])

  if (access.status === 'officer') return <NotAvailable />

  const manifest = staff && state.status === 'ready' ? state.data.manifest : null
  // The staff file must be of the snapshot that the council files are of.
  const mismatch = staff && manifest !== null && access.snapshotId !== manifest.snapshot_id
  const failed = access.status === 'error' || (staff && state.status === 'error') || mismatch

  let body: ReactNode = <LoadingState label={`Loading ${title}`} variant="page" />
  if (failed) body = <LoadErrorCard onRetry={retry} reference={manifest?.snapshot_id} />
  else if (staff && state.status === 'ready') body = children(state.data, access.operations)

  return (
    <CouncilShell
      title={title}
      lead={lead}
      role={staff ? 'staff' : undefined}
      focusRequest={focusRequest}
      council={manifest?.council.name ?? ''}
      synthetic={manifest?.synthetic ?? true}
      scope={manifest && !failed ? <ScopeLine manifest={manifest} /> : undefined}
    >
      {body}
    </CouncilShell>
  )
}
