import { COUNT_LABELS } from '@council/contracts'
import type { OutcomeCountId, OutcomeRow } from '@council/contracts'
import { useState } from 'react'
import { screenIsUnsafe } from '../data/guards'
import type { Showcase } from '../data/source'
import { classNames } from '../lib/classNames'
import { Badge, Card, DataTable, DefinitionLinks, LabelKey, LinkButton, LoadErrorCard, StateCell, type Column } from '../parts'
import { ZoneFilter } from '../parts/ZoneFilter'
import { Screen } from './Screen'

/** The order of the outcome columns: the handovers first, the open items last. */
const OUTCOME_ORDER: OutcomeCountId[] = ['C3', 'C8', 'C4', 'C5', 'C6']

const COLUMNS: Column<OutcomeRow>[] = [
  { key: 'category', header: 'Item type', render: (r) => r.category },
  { key: 'listed', header: 'Listed', numeric: true, render: (r) => <StateCell cell={r.listed} /> },
  ...OUTCOME_ORDER.map(
    (id): Column<OutcomeRow> => ({
      key: id,
      header: COUNT_LABELS[id],
      numeric: true,
      render: (r) => <StateCell cell={r.outcomes[id]} />,
    }),
  ),
]

const CHIP =
  'inline-flex min-h-11 items-center rounded-full border px-3.5 text-sm font-medium transition-colors'
const NOTE = 'border-l-[3px] border-tc-brand-mint py-0.5 pl-3 text-[13px] leading-5 text-tc-brand-body'

function Body({ data }: { data: Showcase }) {
  const [category, setCategory] = useState<string | null>(null)
  const { rows, total } = data.outcomes
  const shown = category === null ? rows : rows.filter((r) => r.category === category)
  const chips: [string | null, string][] = [[null, 'All item types'], ...rows.map((r): [string, string] => [r.category, r.category])]

  return (
    <>
      <ZoneFilter data={data} />
      <div role="group" aria-label="Item type" className="flex flex-wrap gap-2">
        {chips.map(([value, label]) => {
          const on = value === category
          return (
            <button
              key={label}
              type="button"
              aria-pressed={on}
              onClick={() => setCategory(value)}
              className={classNames(
                CHIP,
                on
                  ? 'border-tc-brand-deep bg-tc-brand-deep text-tc-brand-surface'
                  : 'border-tc-brand-control bg-tc-brand-surface text-tc-brand-deep hover:bg-tc-brand-soft',
              )}
            >
              {label}
            </button>
          )
        })}
      </div>

      <Card
        title="Outcome by item type"
        caption={
          'Each listed item has one outcome. A row adds up to its "Listed" count when every outcome is captured. ' +
          'A suppressed cell also hides one more cell, so that subtraction cannot reveal it.'
        }
        action={
          <LinkButton to="/exports" variant="secondary">
            Open exports
          </LinkButton>
        }
      >
        <DataTable
          caption="Outcome by item type"
          columns={COLUMNS}
          rows={shown}
          rowKey={(r) => r.category}
          footer={total}
          className="mt-3.5"
        />
        <DefinitionLinks ids={['C1', ...OUTCOME_ORDER]} className="mt-3" />
        <LabelKey className="mt-4" />
      </Card>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <Card
          title="Handover method"
          caption="How the neighbour handovers were recorded: scan, typed code or manual confirmation."
        >
          <div className="mt-3.5 flex flex-wrap items-center gap-2 rounded-tc-md bg-tc-brand-soft p-4">
            <Badge tone="notCaptured">No figure</Badge>
            <span className="text-tc-brand-body">The weekly snapshot has no figure for the handover method.</span>
          </div>
        </Card>
        <Card title="Not counted here">
          <ul className="mt-3 flex flex-col gap-3">
            <li className={NOTE}>No tonnes, carbon or money figures. No accepted weight method exists yet.</li>
            <li className={NOTE}>
              A handover is &quot;recorded&quot; when one side confirms it in the app. It is not proof of long-term reuse.
            </li>
            <li className={NOTE}>Drafts are not counted.</li>
          </ul>
        </Card>
      </div>
    </>
  )
}

/** S3 Outcomes. */
export function S03Outcomes() {
  return (
    <Screen title="Outcomes" lead="One outcome for each listed item, by item type.">
      {(data, retry) => (screenIsUnsafe(data, 'S3') ? <LoadErrorCard onRetry={retry} reference={data.manifest.snapshot_id} /> : <Body data={data} />)}
    </Screen>
  )
}
