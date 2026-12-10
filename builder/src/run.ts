/**
 * One weekly run: builds and publishes the snapshot of each council.
 *
 * Each council is built on its own (`buildSnapshot` reads only its events).
 * The council position needs the published overall handover percent of the
 * other councils, so there are two passes: the first gives each council's
 * published percent, the second builds with the percents of the others.
 * A council whose build throws gets no snapshot (fail closed). The other
 * councils go on.
 *
 * `runWeek` reads the published snapshots of each council from the output
 * folder first (history.ts), so the build agrees with the earlier weeks and
 * with the earlier revisions of the week.
 */
import { MIN_COUNCILS_FOR_POSITION } from '@council/contracts'
import { buildSnapshotWithReport, type BuildOptions, type BuildReport, type History, type SnapshotFiles } from './build'
import { readHistory } from './history'
import { publishSnapshot, type PublishResult } from './publish'

export type RunOptions = Omit<BuildOptions, 'councilId' | 'peerRates' | 'history'> & {
  /** Default: every council of `councils`. */
  councilIds?: readonly string[]
  /** The published snapshots of a council. Default: none (every earlier week is `no_figure`). */
  historyOf?: (councilId: string) => History
}

export interface CouncilRunResult {
  councilId: string
  /** Set when the build threw: no snapshot of this council. */
  error?: string
  report?: BuildReport
  publish?: PublishResult
}

export function buildAll(events: readonly unknown[], options: RunOptions): { councilId: string; files?: SnapshotFiles; report?: BuildReport; error?: string }[] {
  const ids = options.councilIds ?? options.councils.map((c) => c.id)
  const { councilIds: _ignored, historyOf, ...base } = options
  void _ignored
  const build = (councilId: string, peerRates?: (number | null)[]) => {
    try {
      const history = historyOf?.(councilId)
      const { files, report } = buildSnapshotWithReport(events, { ...base, councilId, peerRates, ...(history ? { history } : {}) })
      return { councilId, files, report }
    } catch (error) {
      return { councilId, error: error instanceof Error ? `${error.name}: ${error.message}` : String(error) }
    }
  }
  const first = ids.map((id) => build(id))
  if (options.councils.length < MIN_COUNCILS_FOR_POSITION) return first
  // Every configured council takes part, also one that is not built in this run.
  const allFirst = options.councils.map((c) => first.find((r) => r.councilId === c.id) ?? build(c.id))
  const percent = (r: (typeof allFirst)[number]) => r.files?.['overview.json'].rates.overall_handover.percent ?? null
  return ids.map((id) => {
    const peers = allFirst.filter((r) => r.councilId !== id).map(percent)
    return build(id, peers)
  })
}

export function runWeek(events: readonly unknown[], outDir: string, options: RunOptions): CouncilRunResult[] {
  const historyOf = (councilId: string) => readHistory(outDir, councilId, options.weekStart)
  return buildAll(events, { ...options, historyOf }).map((r) => {
    if (!r.files) return { councilId: r.councilId, error: r.error }
    try {
      return { councilId: r.councilId, report: r.report, publish: publishSnapshot(outDir, r.councilId, r.files) }
    } catch (error) {
      return { councilId: r.councilId, error: error instanceof Error ? `${error.name}: ${error.message}` : String(error) }
    }
  })
}
