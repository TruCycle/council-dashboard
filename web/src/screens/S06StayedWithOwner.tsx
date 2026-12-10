import { Link } from 'react-router-dom'
import { screenIsUnsafe } from '../data/guards'
import type { Showcase } from '../data/source'
import { Badge, Card, LoadErrorCard, StateCell, TEXT_LINK } from '../parts'
import { ZoneFilter } from '../parts/ZoneFilter'
import { Screen } from './Screen'

const NOTE = 'border-l-[3px] border-tc-brand-mint py-0.5 pl-3 text-[13px] leading-5 text-tc-brand-body'

function Body({ data }: { data: Showcase }) {
  const count = data.overview.counts.C5
  const methodVersion = data.manifest.method_version
  return (
    <>
    <ZoneFilter data={data} />
    <div className="grid items-start gap-4 xl:grid-cols-2">
      <Card title="Items that stayed with their owner" eyebrow={<Badge tone="neutral">C5</Badge>}>
        <p className="mt-4 text-[28px] leading-9 font-semibold">
          <StateCell cell={count} />
        </p>
        <p className="mt-3 text-tc-brand-body">
          {count.state === 'not_captured'
            ? `The resident app does not record when an item stays with its owner. Method ${methodVersion} does not capture it.`
            : `The count of the week, by method ${methodVersion}.`}
        </p>
      </Card>
      <Card title="What this count means">
        <ul className="mt-3 flex flex-col gap-3">
          <li className={NOTE}>An item stayed with its owner when it was listed, was not handed over, and the owner kept it.</li>
          <li className={NOTE}>
            No figure is worked out from the other outcomes. &quot;Listed&quot; minus the other outcomes is not this count: it also
            holds the items referred to a council service, which are not captured either.
          </li>
          <li className={NOTE}>
            <Link to="/outcomes" className={`${TEXT_LINK} -my-3 inline-block py-3`}>
              Open outcomes
            </Link>
          </li>
        </ul>
      </Card>
    </div>
    </>
  )
}

/** S6 Stayed with owner. */
export function S06StayedWithOwner() {
  return (
    <Screen title="Stayed with owner" lead="Items that were listed and stayed with their owner.">
      {(data, retry) =>
        screenIsUnsafe(data, 'S6') ? <LoadErrorCard onRetry={retry} reference={data.manifest.snapshot_id} /> : <Body data={data} />
      }
    </Screen>
  )
}
