import type { ReactNode } from 'react'
import { classNames } from '../lib/classNames'

export type BadgeTone = 'soft' | 'neutral' | 'strong' | 'notCaptured' | 'suppressed' | 'warning' | 'danger'

const TONES: Record<BadgeTone, string> = {
  soft: 'bg-tc-brand-mintSoft text-tc-brand-deep',
  neutral: 'bg-tc-brand-soft text-tc-brand-body',
  strong:
    "bg-tc-brand-deep text-tc-brand-surface before:h-2 before:w-2 before:rounded-full before:bg-tc-brand-mint before:content-['']",
  notCaptured: 'border border-dashed border-tc-brand-control bg-tc-brand-surface text-tc-brand-body',
  suppressed: "bg-tc-brand-soft text-tc-brand-ink before:text-[9px] before:content-['◼']",
  // The border is `control` (3.3:1 on white). The orange dot is decoration: the text carries the meaning.
  warning:
    "border border-tc-brand-control bg-tc-brand-surface text-tc-brand-ink before:h-2 before:w-2 before:rounded-full before:bg-tc-brand-notify before:content-['']",
  danger: 'bg-tc-brand-dangerSoft text-tc-brand-danger',
}

export function badgeClasses(tone: BadgeTone, className?: string): string {
  return classNames(
    'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs leading-4 font-semibold',
    TONES[tone],
    className,
  )
}

export function Badge({ tone = 'neutral', children }: { tone?: BadgeTone; children: ReactNode }) {
  return <span className={badgeClasses(tone)}>{children}</span>
}
