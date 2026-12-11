import { useId, type ReactNode } from 'react'
import { AppLink } from './AppLink'
import type { Cell } from '@council/contracts'
import { classNames } from '../lib/classNames'
import { CAPTION, CARD_TONES, TEXT_LINK } from './Card'
import { StateCell } from './StateCell'

interface StatTileProps {
  readonly label: string
  /** The figure of the tile, as a contract cell. */
  readonly cell: Cell
  readonly caption?: ReactNode
  readonly tone?: 'plain' | 'tinted' | 'dark'
  /** The route of the definition of this count. No link when not set. */
  readonly definitionTo?: string
  /** Shown under the caption, for example a link to a screen. */
  readonly children?: ReactNode
}

/** One primary number: label, figure, caption. */
export function StatTile({ label, cell, caption, tone = 'plain', definitionTo, children }: StatTileProps) {
  const labelId = useId()
  const dark = tone === 'dark'
  return (
    <section aria-labelledby={labelId} className={classNames('min-w-0 rounded-tc-lg p-5 sm:p-6', CARD_TONES[tone])}>
      <div className="flex items-center justify-between gap-4">
        <h2 id={labelId} className="text-sm leading-5 font-semibold">
          {label}
        </h2>
        {definitionTo ? (
          <AppLink to={definitionTo} className={classNames(TEXT_LINK, '-my-3 inline-flex min-h-11 items-center')}>
            Definition<span className="sr-only"> of {label}</span>
          </AppLink>
        ) : null}
      </div>
      <p className="mt-2.5 text-[30px] leading-9 font-semibold tracking-[-0.02em]">
        <StateCell cell={cell} className="[&_[data-visible]]:align-middle" />
      </p>
      {caption ? (
        <p className={classNames(CAPTION, 'mt-0.5', dark && '!text-tc-brand-onDeep')}>{caption}</p>
      ) : null}
      {children}
    </section>
  )
}
