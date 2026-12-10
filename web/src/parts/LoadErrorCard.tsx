import { Badge } from './Badge'
import { Button } from './Button'
import { Card } from './Card'

interface LoadErrorCardProps {
  readonly onRetry: () => void
  /** The snapshot id, when it is known. The officer quotes it in a report. */
  readonly reference?: string
}

/** The state "could not load". Nothing is shown as zero. */
export function LoadErrorCard({ onRetry, reference }: LoadErrorCardProps) {
  return (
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
  )
}
