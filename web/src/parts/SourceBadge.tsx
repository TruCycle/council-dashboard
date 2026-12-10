import type { SourceKind } from '@council/contracts'
import { Badge } from './Badge'

const LABELS: Record<SourceKind, string> = {
  trucycle: 'TruCycle',
  council_upload: 'Council upload',
}

/** Where a figure comes from. A council figure is never added to a TruCycle count. */
export function SourceBadge({ source }: { source: SourceKind }) {
  return (
    <Badge tone={source === 'trucycle' ? 'soft' : 'neutral'}>
      <span className="sr-only">Source: </span>
      {LABELS[source]}
    </Badge>
  )
}
