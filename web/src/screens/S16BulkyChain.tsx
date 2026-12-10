import { COUNT_LABELS } from '@council/contracts'
import type { OutcomeRow } from '@council/contracts'
import { screenIsUnsafe } from '../data/guards'
import type { Showcase } from '../data/source'
import { Card, CAPTION, DataTable, LabelKey, LoadErrorCard, SourceBadge, StateCell, type Column } from '../parts'
import { ZoneFilter } from '../parts/ZoneFilter'
import { Screen } from './Screen'

const ITEM_COLUMNS: Column<OutcomeRow>[] = [
  { key: 'category', header: 'Item type', render: (r) => r.category },
  { key: 'listed', header: 'Listed', numeric: true, render: (r) => <StateCell cell={r.listed} /> },
  { key: 'C3', header: COUNT_LABELS.C3, numeric: true, render: (r) => <StateCell cell={r.outcomes.C3} /> },
  { key: 'C8', header: COUNT_LABELS.C8, numeric: true, render: (r) => <StateCell cell={r.outcomes.C8} /> },
]

const ROW = 'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3'

function Body({ data }: { data: Showcase }) {
  const { stages, patterns } = data.chain
  const itemTypes = data.outcomes.rows
  return (
    <>
    <ZoneFilter data={data} />
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Card
        title="Chain stages"
        caption="Each stage is a separate count from its own source. The stages are not added and they are not a funnel."
      >
        <ol aria-label="Chain stages" className="mt-3 divide-y divide-tc-brand-line">
          {stages.map((stage) => (
            <li key={stage.id} className={ROW}>
              <span className="flex min-w-0 flex-col gap-1">
                <span data-stage-label className="font-semibold text-tc-brand-ink">
                  {stage.label}
                </span>
                <span data-source>
                  <SourceBadge source={stage.source} />
                </span>
              </span>
              <StateCell cell={stage.cell} className="text-xl font-semibold" />
            </li>
          ))}
        </ol>
        <p className={`${CAPTION} mt-3`}>A council upload is the council&apos;s own figure. TruCycle does not check it.</p>
      </Card>

      <div className="flex min-w-0 flex-col gap-4">
        <Card title="Behaviour patterns" caption="Counts of the items listed in the week. A pattern is not a cause.">
          {patterns.length > 0 ? (
            <ul aria-label="Behaviour patterns" className="mt-3 divide-y divide-tc-brand-line">
              {patterns.map((p) => (
                <li key={p.id} className={ROW}>
                  <span data-pattern-label className="text-tc-brand-ink">
                    {p.label}
                  </span>
                  <StateCell cell={p.cell} className="font-semibold" />
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-3 text-tc-brand-body">No behaviour patterns this week.</p>
          )}
        </Card>
        <Card title="What the labels mean">
          <LabelKey className="mt-3" />
        </Card>
      </div>
    </div>
    <Card
      title="Item types"
      caption="Published item types for this week. The same cells as Outcomes. Nothing is added here."
    >
      {itemTypes.length > 0 ? (
        <DataTable caption="Item types" columns={ITEM_COLUMNS} rows={itemTypes} rowKey={(r) => r.category} className="mt-3" />
      ) : (
        <p className="mt-3 text-tc-brand-body">No item types are published for this week.</p>
      )}
    </Card>
    </>
  )
}

/** S16 Bulky waste chain. */
export function S16BulkyChain() {
  return (
    <Screen title="Bulky waste chain" lead="Bulky items in the app and in council services, stage by stage, each with its source.">
      {(data, retry) =>
        screenIsUnsafe(data, 'S16') ? <LoadErrorCard onRetry={retry} reference={data.manifest.snapshot_id} /> : <Body data={data} />
      }
    </Screen>
  )
}
