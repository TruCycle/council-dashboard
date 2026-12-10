// A ward filter for the data screens (DEP-339, the zone gap).
// The published ward list only. R-23 refuses a select and a text field, so
// the wards are buttons. Choosing a ward shows that ward's published
// measures. It does not recompute a table: the other tables stay the whole council.
import { ZONE_MEASURES } from '@council/contracts'
import type { ZoneMeasure } from '@council/contracts'
import { useState } from 'react'
import type { Showcase } from '../data/source'
import { classNames } from '../lib/classNames'
import { CAPTION, Card } from './Card'
import { StateCell } from './StateCell'

const LABELS: Record<ZoneMeasure, string> = {
  listed: 'Listed',
  handed_over: 'Handed over',
  flytipping_reports: 'Fly-tipping reports',
  recycling_point_use: 'Recycling point use',
}

const CHIP = 'inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm font-medium transition-colors'

interface ZoneFilterProps {
  readonly data: Showcase
  /** When set, the parent owns the chosen ward (S7 uses it for the map). */
  readonly value?: string | null
  readonly onChange?: (zoneCode: string | null) => void
  /** False on S7, which already shows the selected ward. */
  readonly details?: boolean
}

/** "All zones" plus one button for each published ward. */
export function ZoneFilter({ data, value, onChange, details = true }: ZoneFilterProps) {
  const [own, setOwn] = useState<string | null>(null)
  const zoneCode = value === undefined ? own : value
  const choose = (code: string | null) => {
    if (value === undefined) setOwn(code)
    onChange?.(code)
  }
  const wards = data.zones.zones
  const ward = wards.find((z) => z.zone_code === zoneCode)

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Ward" className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={zoneCode === null} onClick={() => choose(null)} className={classNames(CHIP, zoneCode === null ? 'border-tc-brand-deep bg-tc-brand-deep text-tc-brand-surface' : 'border-tc-brand-control bg-tc-brand-surface text-tc-brand-deep hover:bg-tc-brand-soft')}>
          All zones
        </button>
        {wards.map((z) => {
          const on = z.zone_code === zoneCode
          return (
            <button
              key={z.zone_code}
              type="button"
              aria-pressed={on}
              onClick={() => choose(z.zone_code)}
              className={classNames(CHIP, on ? 'border-tc-brand-deep bg-tc-brand-deep text-tc-brand-surface' : 'border-tc-brand-control bg-tc-brand-surface text-tc-brand-deep hover:bg-tc-brand-soft')}
            >
              {z.name}
            </button>
          )
        })}
      </div>
      {details && ward ? (
        <Card
          title={`Published figures for ${ward.name}`}
          caption="These four measures are the published zone figures. The tables on this screen stay the whole council."
        >
          <dl className="mt-3 grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 text-sm">
            {ZONE_MEASURES.map((m) => (
              <div key={m} className="contents">
                <dt className="text-tc-brand-body">{LABELS[m]}</dt>
                <dd className="text-right font-semibold">
                  <StateCell cell={ward.measures[m]} />
                </dd>
              </div>
            ))}
          </dl>
          <p className={`${CAPTION} mt-3`}>Area not known is not a ward, so it is not in this list.</p>
        </Card>
      ) : null}
    </div>
  )
}
