import type { Manifest } from '@council/contracts'
import { formatDateTime, formatDayMonth, formatWeek } from '../lib/format'

const LABEL =
  'inline-flex min-h-11 items-center rounded-tc-md border border-tc-brand-line bg-tc-brand-surface px-3.5 text-sm font-medium text-tc-brand-ink'

/**
 * The scope of every figure on the screen: the council, the week and the
 * snapshot. The council is a label and never a choice: it comes from the
 * verified sign-in (tenant isolation).
 */
export function ScopeLine({ manifest }: { manifest: Manifest }) {
  return (
    <div role="group" aria-label="Scope" className="flex flex-wrap items-center gap-2">
      <span className={LABEL}>
        <span className="sr-only">Council: </span>
        {manifest.council.name}
      </span>
      <span className={LABEL}>Week {formatWeek(manifest.week_start)}</span>
      <p className="w-full text-[13px] leading-5 text-tc-brand-muted">
        Snapshot published {formatDateTime(manifest.published_at)} · Next snapshot{' '}
        {formatDayMonth(manifest.next_snapshot_at)} · Method {manifest.method_version} · Boundaries{' '}
        {manifest.boundary_version}
        {manifest.revision > 1 ? ` · Revision ${manifest.revision}` : ''}
      </p>
    </div>
  )
}
