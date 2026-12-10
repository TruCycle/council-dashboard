import { definitionAnchor, METRIC_DICTIONARY, type MetricEntry } from '@council/contracts'
import { useEffect, useId, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Badge, Card, CouncilShell, DataTable, SourceBadge, TEXT_LINK, type Column } from '../parts'

/** The groups of the dictionary, in the order of the file. */
function groups(entries: readonly MetricEntry[]): [string, MetricEntry[]][] {
  const out = new Map<string, MetricEntry[]>()
  for (const e of entries) out.set(e.group, [...(out.get(e.group) ?? []), e])
  return [...out.entries()]
}

const dictionaryGroups = groups(METRIC_DICTIONARY.entries)

const TERM = 'text-xs font-semibold uppercase tracking-[0.04em] text-tc-brand-muted'
const searchClass = 'mt-1 block min-h-11 w-full max-w-md rounded-tc-sm border border-tc-brand-control bg-tc-brand-surface px-3 text-tc-brand-ink'

const metricColumns: readonly Column<MetricEntry>[] = [
  {
    key: 'metric',
    header: 'Metric',
    render: (entry) => (
      <div className="min-w-28">
        <Link to={`#${definitionAnchor(entry.id)}`} className={`${TEXT_LINK} inline-block py-1`}>
          {entry.label}
        </Link>
        <p className="text-xs text-tc-brand-muted">{entry.group}</p>
      </div>
    ),
  },
  {
    key: 'meaning',
    header: 'Meaning',
    render: (entry) => <p className="min-w-40">{entry.meaning}</p>,
  },
  {
    key: 'source',
    header: 'Source',
    render: (entry) => <SourceBadge source={entry.source === 'council_supplied' ? 'council_upload' : 'trucycle'} />,
  },
  {
    key: 'limits',
    header: 'Known limits',
    render: (entry) => (
      <ul className="min-w-36 space-y-1">
        {entry.limits.map((limit) => <li key={limit}>{limit}</li>)}
      </ul>
    ),
  },
]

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

/**
 * S11 Definitions. It shows the metric dictionary of the contract
 * (contracts/dictionary/metrics.json). The text is in the bundle: the page
 * reads no data file. Each entry has an anchor, so a "Definition" link of
 * another screen opens it.
 */
export function S11Definitions() {
  const { hash, key } = useLocation()
  const [query, setQuery] = useState('')
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const matchingEntries = METRIC_DICTIONARY.entries.filter((entry) => {
    const keywords = `${entry.id} ${entry.label} ${entry.group}`.toLowerCase()
    return terms.every((term) => keywords.includes(term))
  })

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
      <Card title="Find a definition">
        <label className="mt-3 block font-medium text-tc-brand-ink">
          Search metrics
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} className={searchClass} />
        </label>
        <p role="status" className="mt-2 text-sm text-tc-brand-body">
          {terms.length > 0 && (matchingEntries.length === 0 ? 'No matching metrics.' : `${matchingEntries.length} ${matchingEntries.length === 1 ? 'metric' : 'metrics'} found.`)}
        </p>
        {matchingEntries.length > 0 && (
          <DataTable caption="Metric dictionary" columns={metricColumns} rows={matchingEntries} rowKey={(entry) => entry.id} className="mt-3" />
        )}
      </Card>
      <section aria-label="Publication states" className="grid gap-4 md:grid-cols-3">
        <Card eyebrow={<h2><Badge tone="notCaptured">Not captured</Badge></h2>}>
          <p>The resident app does not record this yet. Do not interpret it as zero.</p>
        </Card>
        <Card eyebrow={<h2><Badge tone="suppressed">Suppressed</Badge></h2>}>
          <p>The figure is below the publication threshold, or showing it could reveal a figure below the threshold.</p>
        </Card>
        <Card eyebrow={<h2><Badge tone="neutral">No published snapshot</Badge></h2>}>
          <p>The latest snapshot is not ready to publish. The last published snapshot stays visible if one is available.</p>
        </Card>
      </section>
      {dictionaryGroups.map(([group, entries]) => (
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
