import { classNames } from '../lib/classNames'
import { Badge } from './Badge'

/** The label key. It is the last block of a screen or of a card. */
export function LabelKey({ className }: { className?: string }) {
  return (
    <dl className={classNames('flex flex-wrap gap-x-3.5 gap-y-2 text-[13px] leading-5 text-tc-brand-body', className)}>
      <div className="inline-flex items-center gap-1.5">
        <dt>
          <Badge tone="notCaptured">Not captured</Badge>
        </dt>
        <dd>The resident app does not record this yet</dd>
      </div>
      <div className="inline-flex items-center gap-1.5">
        <dt>
          <Badge tone="suppressed">Suppressed</Badge>
        </dt>
        <dd>Hidden to protect a small group</dd>
      </div>
      <div className="inline-flex items-center gap-1.5">
        <dt className="px-1 font-semibold text-tc-brand-ink tabular-nums">0</dt>
        <dd>A real zero</dd>
      </div>
    </dl>
  )
}
