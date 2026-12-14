import { definitionAnchor, METRIC_DICTIONARY, type MetricEntry } from '@council/contracts'
import { useEffect, useId, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { AppLink } from '../parts/AppLink'
import { Badge, Card, CouncilShell, DataTable, definitionPath, SourceBadge, TEXT_LINK, type Column } from '../parts'
import { Picker } from './Picker'

/** The groups of the dictionary, in the order of the file. */
function groups(entries: readonly MetricEntry[]): [string, MetricEntry[]][] {
  const out = new Map<string, MetricEntry[]>()
  for (const e of entries) out.set(e.group, [...(out.get(e.group) ?? []), e])
  return [...out.entries()]
}

const TERM = 'text-xs font-semibold uppercase tracking-[0.04em] text-tc-brand-muted'

function Entry({ entry }: { entry: MetricEntry }) {
  const headingId = useId()
  const captured = entry.captured_v1 === 'captured'
  return (
    <article
      id={definitionAnchor(entry.id)}
      tabIndex={-1}
      aria-labelledby={headingId}
      className="scroll-mt-6 rounded-tc-md border border-tc-brand-line p-4 outline-none focus:ring-2 focus:ring-tc-brand-mint"
    >
      <h3 id={headingId} className="flex flex-wrap items-center gap-2 text-base leading-6 font-semibold text-tc-brand-ink">
        {/^C\d$/.test(entry.id) ? <Badge tone="neutral">{entry.id}</Badge> : null}
        {entry.label}
      </h3>
      <p className="mt-1.5 text-tc-brand-body">{entry.meaning}</p>
      <dl className="mt-3 grid gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr]">
        <dt className={TERM}>Source</dt>
        <dd>
          <SourceBadge source={entry.source === 'council_supplied' ? 'council_upload' : 'trucycle'} />
          <span className="ml-2 text-tc-brand-body">
            {entry.source === 'council_supplied' ? 'Figures that the council supplies' : 'Events in the TruCycle app'}
          </span>
        </dd>
        <dt className={TERM}>Method {entry.method_version}</dt>
        <dd>
          <Badge tone={captured ? 'soft' : 'notCaptured'}>
            {captured ? `Captured in method ${entry.method_version}` : `Not captured in method ${entry.method_version}`}
          </Badge>
        </dd>
        <dt className={TERM}>Known limits</dt>
        <dd>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-tc-brand-body">
            {entry.limits.map((limit) => (
              <li key={limit}>{limit}</li>
            ))}
          </ul>
        </dd>
      </dl>
    </article>
  )
}

const ALL_GROUPS = 'all'

const SUMMARY_COLUMNS: Column<MetricEntry>[] = [
  {
    key: 'measure',
    header: 'Measure',
    render: (e) => (
      <AppLink to={definitionPath(e.id)} className={`${TEXT_LINK} -my-3 inline-flex min-h-11 items-center`}>
        {e.label}
      </AppLink>
    ),
  },
  { key: 'group', header: 'Group', render: (e) => e.group },
  { key: 'source', header: 'Source', render: (e) => (e.source === 'council_supplied' ? 'Council-supplied' : 'TruCycle app') },
  {
    key: 'method',
    header: `Method ${METRIC_DICTIONARY.method_version}`,
    render: (e) => <Badge tone={e.captured_v1 === 'captured' ? 'soft' : 'notCaptured'}>{e.captured_v1 === 'captured' ? 'Captured' : 'Not captured'}</Badge>,
  },
]

/** One table of every entry. The group picker only changes which rows show. */
function Summary() {
  const [group, setGroup] = useState(ALL_GROUPS)
  const all = groups(METRIC_DICTIONARY.entries)
  const rows = group === ALL_GROUPS ? METRIC_DICTIONARY.entries : METRIC_DICTIONARY.entries.filter((e) => e.group === group)
  return (
    <Card title="All definitions" caption="One row for each count and measure. Open a name for its full definition, further down this page.">
      <Picker
        label="Group"
        options={[{ value: ALL_GROUPS, label: 'All groups' }, ...all.map(([name]) => ({ value: name, label: name }))]}
        value={group}
        onPick={setGroup}
        className="mt-3"
      />
      <DataTable caption="All definitions" columns={SUMMARY_COLUMNS} rows={rows} rowKey={(e) => e.id} className="mt-3" />
    </Card>
  )
}

/**
 * S11 Definitions. It shows the metric dictionary of the contract
 * (contracts/dictionary/metrics.json). The text is in the bundle: the page
 * reads no data file. Each entry has an anchor, so a "Definition" link of
 * another screen opens it.
 */
export function S11Definitions() {
  const { hash, key } = useLocation()

  // After the shell has put the focus on the h1, move it to the entry of the
  // address, so that a keyboard or screen-reader user starts there.
  useEffect(() => {
    if (!hash) return
    const timer = setTimeout(() => {
      const target = document.getElementById(decodeURIComponent(hash.slice(1)))
      if (!target) return
      target.scrollIntoView?.({ block: 'start' })
      target.focus({ preventScroll: true })
    }, 0)
    return () => clearTimeout(timer)
  }, [hash, key])

  return (
    <CouncilShell
      title="Definitions"
      lead={`What each count and measure means, where it comes from and its known limits. Method ${METRIC_DICTIONARY.method_version}.`}
      council=""
    >
      <Summary />
      {groups(METRIC_DICTIONARY.entries).map(([group, entries]) => (
        <Card key={group} title={group}>
          <div className="mt-3.5 flex flex-col gap-3">
            {entries.map((entry) => (
              <Entry key={entry.id} entry={entry} />
            ))}
          </div>
        </Card>
      ))}
    </CouncilShell>
  )
}
