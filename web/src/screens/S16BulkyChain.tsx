import { screenIsUnsafe } from '../data/guards'
import type { Showcase } from '../data/source'
import { Card, CAPTION, LabelKey, LoadErrorCard, SourceBadge, StateCell } from '../parts'
import { Screen } from './Screen'

const ROW = 'flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3'

function Body({ data }: { data: Showcase }) {
  const { stages, patterns } = data.chain
  return (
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
