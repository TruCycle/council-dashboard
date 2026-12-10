import { Badge, Card } from '../parts'
import { Screen } from './Screen'

interface PlaceholderProps {
  readonly title: string
  /** The screen id of the PRD, when the page is a numbered screen. */
  readonly screen?: string
  readonly staff?: boolean
}

/** A page that another silo builds. The route exists so that the menu works. */
export function Placeholder({ title, screen, staff }: PlaceholderProps) {
  return (
    <Screen title={title} lead="This page is not built yet." scope={false} staff={staff}>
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
