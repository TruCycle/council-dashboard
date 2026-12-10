import { Badge } from './Badge'
import { Button } from './Button'
import { Card } from './Card'

interface LoadErrorCardProps {
  readonly onRetry: () => void
  /** The snapshot id, when it is known. The officer quotes it in a report. */
  readonly reference?: string
  /**
   * True (default): the card is an alert, so a screen reader says it when it
   * comes. False for a sample of the card, as on S18.
   */
  readonly announce?: boolean
}

/** The state "could not load". Nothing is shown as zero. */
export function LoadErrorCard({ onRetry, reference, announce = true }: LoadErrorCardProps) {
  return (
    <div role={announce ? 'alert' : undefined}>
      <Card
        eyebrow={<Badge tone="danger">Could not load</Badge>}
        title="The data did not load"
        caption={`Nothing is shown as zero. Try again. If this continues, report a data issue${
          reference ? ` with reference ${reference}` : ''
        }.`}
      >
        <Button variant="primary" className="mt-3" onClick={onRetry}>
          Try again
        </Button>
      </Card>
    </div>
  )
}
