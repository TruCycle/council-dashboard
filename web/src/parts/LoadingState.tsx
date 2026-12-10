// Copied from TruCycle/web-frontend at commit bcd48af: src/shared/ui/loading/LoadingState.tsx
// Changes: the import of classNames; the 'page' variant (a turning logo) is
// removed, because the dashboard shows a skeleton and never a spinner; the
// `size` prop went with it; `aria-busy` is removed from the status, so that a
// screen reader speaks the label. The shimmer is in index.css with token colours.
import { classNames } from '../lib/classNames'

interface LoadingStateProps {
  readonly label?: string
  readonly variant?: 'page' | 'section'
}

export function LoadingState({ label = 'Loading...', variant = 'section' }: LoadingStateProps) {
  const containerClass =
    variant === 'page'
      ? 'min-h-[60vh] w-full rounded-tc-lg border border-tc-brand-line bg-tc-brand-surface'
      : 'min-h-[160px] w-full rounded-tc-lg border border-tc-brand-line bg-tc-brand-surface'

  return (
    <div
      className={classNames('flex items-center justify-center p-6 text-tc-brand-body', containerClass)}
      role="status"
      aria-live="polite"
    >
      <div className="w-full max-w-[34rem] space-y-3">
        <span className="tc-shimmer-block block h-4 w-28 rounded-tc-sm" />
        <span className="tc-shimmer-block block h-10 w-full rounded-tc-md" />
        <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
          <span className="tc-shimmer-block block h-20 rounded-tc-md" />
          <span className="tc-shimmer-block block h-20 rounded-tc-md" />
        </div>
        <span className="sr-only">{label}</span>
      </div>
    </div>
  )
}
