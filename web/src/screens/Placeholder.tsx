import type { Role } from '@council/contracts'
import type { ReactNode } from 'react'
import { Badge, Card, CouncilShell } from '../parts'

/**
 * The frame of a page that shows no data. It reads no snapshot file: a page
 * must not load data that it does not show.
 */
export function StaticPage({
  title,
  lead,
  role,
  children,
}: {
  title: string
  lead: string
  role?: Role
  children: ReactNode
}) {
  return (
    <CouncilShell title={title} lead={lead} council="" role={role}>
      {children}
    </CouncilShell>
  )
}

interface PlaceholderProps {
  readonly title: string
  /** The screen id of the PRD, when the page is a numbered screen. */
  readonly screen?: string
  /** A page for TruCycle staff. Any other role gets "Not available". */
  readonly staffOnly?: boolean
  /** Default: officer. Silo KC will supply the role from the verified token. */
  readonly role?: Role
}

/** A page that another silo builds. The route exists so that the menu works. */
export function Placeholder({ title, screen, staffOnly, role = 'officer' }: PlaceholderProps) {
  if (staffOnly && role !== 'staff') return <NotAvailable />
  return (
    <StaticPage title={title} lead="This page is not built yet." role={role}>
      <Card
        tone="empty"
        eyebrow={screen ? <Badge tone="neutral">Screen {screen}</Badge> : undefined}
        title="This screen is built by another silo"
        className="py-8"
      >
        <p className="mx-auto mt-2 max-w-xl">It shows no data yet. The other screens of the menu are not changed.</p>
      </Card>
    </StaticPage>
  )
}

/** What a council officer sees at the address of a staff page. */
export function NotAvailable() {
  return (
    <StaticPage title="Not available" lead="This page is not part of the council dashboard.">
      <Card tone="empty" title="You cannot open this page" className="py-8">
        <p className="mx-auto mt-2 max-w-xl">Use the menu to open a screen of your council.</p>
      </Card>
    </StaticPage>
  )
}

export function NotFound() {
  return (
    <StaticPage title="Page not found" lead="This address is not a screen of the dashboard.">
      <Card tone="empty" title="No screen at this address" className="py-8">
        <p className="mx-auto mt-2 max-w-xl">Use the menu to open a screen.</p>
      </Card>
    </StaticPage>
  )
}
