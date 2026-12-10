import { definitionAnchor, METRIC_DICTIONARY, type MetricEntry } from '@council/contracts'
import { useEffect, useId, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Badge, Card, CouncilShell, DataTable, SourceBadge, type Column } from '../parts'
import { definitionPath } from '../parts/DefinitionLink'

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

/**
 * S11 Definitions. It shows the metric dictionary of the contract
 * (contracts/dictionary/metrics.json). The text is in the bundle: the page
 * reads no data file. Each entry has an anchor, so a "Definition" link of
 * another screen opens it.
 */
type TermRow = { id: string; label: string; group: string; captured: string }

const TERM_COLUMNS: Column<TermRow>[] = [
  { key: 'term', header: 'Term', render: (r) => <Link to={definitionPath(r.id)} className="font-semibold text-tc-brand-deep underline underline-offset-4">{r.label}</Link> },
  { key: 'group', header: 'Group', render: (r) => r.group },
  { key: 'captured', header: 'In this method', render: (r) => r.captured },
]

export function S11Definitions() {
  const { hash, key } = useLocation()
  const [group, setGroup] = useState<string | null>(null)
  const grouped = groups(METRIC_DICTIONARY.entries)
  const terms: TermRow[] = METRIC_DICTIONARY.entries
    .filter((entry) => group === null || entry.group === group)
    .map((entry) => ({
      id: entry.id,
      label: entry.label,
      group: entry.group,
      captured: entry.captured_v1 === 'captured' ? 'Captured' : 'Not captured',
    }))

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
      <Card
        title="Terms"
        caption="Choose a group to narrow this table. A text field is not on this page. The full definitions stay below."
      >
        <div role="group" aria-label="Group" className="mt-3 flex flex-wrap gap-2">
          <button type="button" aria-pressed={group === null} onClick={() => setGroup(null)} className="inline-flex min-h-11 items-center rounded-full border border-tc-brand-control px-3.5 text-sm font-medium text-tc-brand-deep">
            All groups
          </button>
          {grouped.map(([name]) => (
            <button key={name} type="button" aria-pressed={group === name} onClick={() => setGroup(name)} className="inline-flex min-h-11 items-center rounded-full border border-tc-brand-control px-3.5 text-sm font-medium text-tc-brand-deep">
              {name}
            </button>
          ))}
        </div>
        <DataTable caption="Terms" columns={TERM_COLUMNS} rows={terms} rowKey={(r) => r.id} className="mt-3" />
      </Card>
      {grouped.map(([name, entries]) => (
        <Card key={name} title={name}>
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
