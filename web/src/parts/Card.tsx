import { useId, type ReactNode } from 'react'
import { classNames } from '../lib/classNames'

export type CardTone = 'plain' | 'tinted' | 'dark' | 'empty'

export const CARD_TONES: Record<CardTone, string> = {
  plain: 'border border-tc-brand-line bg-tc-brand-surface',
  tinted: 'border border-tc-brand-mintLine bg-tc-brand-mintSoft',
  dark: 'on-dark border border-tc-brand-deep bg-tc-brand-deep text-tc-brand-surface',
  empty: 'border border-dashed border-tc-brand-control bg-tc-brand-surface text-center text-tc-brand-body',
}

export const CARD_TITLE = 'text-xl leading-7 font-semibold tracking-[-0.015em] text-tc-brand-ink'
export const CAPTION = 'text-[13px] leading-5 text-tc-brand-muted'
export const TEXT_LINK =
  'font-semibold text-tc-brand-deep underline underline-offset-4 hover:text-tc-brand-ink'

interface CardProps {
  /** The card title. It is an h2: each screen has one h1 and its cards use h2. */
  readonly title?: string
  readonly caption?: ReactNode
  /** Shown above the title, for example a badge. */
  readonly eyebrow?: ReactNode
  /** Shown at the right of the title, for example a link. */
  readonly action?: ReactNode
  readonly tone?: CardTone
  readonly className?: string
  readonly children?: ReactNode
}

/** A card: 18 px radius, a 1 px line border, no shadow at rest. */
export function Card({ title, caption, eyebrow, action, tone = 'plain', className, children }: CardProps) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={title ? titleId : undefined}
      className={classNames('min-w-0 rounded-tc-lg p-5 sm:p-6', CARD_TONES[tone], className)}
    >
      {eyebrow ? <div className="mb-2.5">{eyebrow}</div> : null}
      {title || action ? (
        <div className={classNames('flex flex-wrap items-start gap-x-4 gap-y-2', tone === 'empty' ? 'justify-center' : 'justify-between')}>
          {title ? (
            <h2 id={titleId} className={classNames(CARD_TITLE, 'min-w-0')}>
              {title}
            </h2>
          ) : null}
          {action}
        </div>
      ) : null}
      {caption ? <p className={classNames(CAPTION, 'mt-0.5')}>{caption}</p> : null}
      {children}
    </section>
  )
}
