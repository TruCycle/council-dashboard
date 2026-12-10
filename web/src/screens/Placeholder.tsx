import type { Role } from '@council/contracts'
import { Badge, Card } from '../parts'
import { Screen } from './Screen'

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
    <Screen title={title} lead="This page is not built yet." scope={false} role={role}>
      {() => (
        <Card
          tone="empty"
          eyebrow={screen ? <Badge tone="neutral">Screen {screen}</Badge> : undefined}
          title="This screen is built by another silo"
          className="py-8"
        >
          <p className="mx-auto mt-2 max-w-xl">It shows no data yet. The other screens of the menu are not changed.</p>
        </Card>
      )}
    </Screen>
  )
}

/** What a council officer sees at the address of a staff page. */
export function NotAvailable() {
  return (
    <Screen title="Not available" lead="This page is not part of the council dashboard." scope={false}>
      {() => (
        <Card tone="empty" title="You cannot open this page" className="py-8">
          <p className="mx-auto mt-2 max-w-xl">Use the menu to open a screen of your council.</p>
        </Card>
      )}
    </Screen>
  )
}

export function NotFound() {
  return (
    <Screen title="Page not found" lead="This address is not a screen of the dashboard." scope={false}>
      {() => (
        <Card tone="empty" title="No screen at this address" className="py-8">
          <p className="mx-auto mt-2 max-w-xl">Use the menu to open a screen.</p>
        </Card>
      )}
    </Screen>
  )
}
