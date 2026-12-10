/**
 * Builds and publishes the snapshots of the default fixture events: the
 * three invented councils, every listing week of the fixtures. Synthetic
 * data only. For the end-to-end tests of the Worker silo.
 *
 * Usage: npx vite-node builder/src/build-fixtures.ts <out dir>
 *
 * Each week is cut off at the next Monday 00:00 in London and published at
 * 06:00 UTC that day. The weeks are built oldest first, so each build reads
 * the snapshots of the weeks before it (history rule, build.ts).
 */
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { COUNCILS, getDefaultEvents, weekStarts } from '@council/fixtures'
import { BOUNDARY_VERSION } from '@council/fixtures/boundaries'
import { METHOD_V1_CAPTURED } from './reconcile'
import { runWeek, type CouncilRunResult } from './run'
import { addDays, ukMidnightUtc } from './time'

export function buildFixtureSnapshots(outDir: string): { week: string; results: CouncilRunResult[] }[] {
  const events = getDefaultEvents()
  return weekStarts().map((week) => {
    const cutoffAt = ukMidnightUtc(addDays(week, 7))
    const publishedAt = new Date(Date.parse(cutoffAt) + 6 * 3_600_000).toISOString().replace('.000Z', 'Z')
    const nextSnapshotAt = new Date(Date.parse(publishedAt) + 7 * 86_400_000).toISOString().replace('.000Z', 'Z')
    const results = runWeek(events, outDir, {
      weekStart: week,
      cutoffAt,
      publishedAt,
      nextSnapshotAt,
      revision: 1,
      methodVersion: 'v1',
      boundaryVersion: BOUNDARY_VERSION,
      councils: COUNCILS,
      captured: METHOD_V1_CAPTURED,
    })
    return { week, results }
  })
}

/** True when this file is the program: run with node, or with vite-node (its own path is argv[1]). */
const isMain = (): boolean => {
  const entry = process.argv[1]
  return entry !== undefined && (resolve(entry) === fileURLToPath(import.meta.url) || /[\\/]vite-node(\.m?js)?$/.test(entry))
}

if (isMain()) {
  const out = process.argv.slice(2).find((a) => a !== '--')
  if (!out) {
    console.log('Usage: vite-node builder/src/build-fixtures.ts <out dir>')
    process.exitCode = 2
  } else {
    // A council week that cannot be made safe has no snapshot (fail closed).
    // The fixture job still ends normally: its output is test data.
    for (const { week, results } of buildFixtureSnapshots(resolve(out))) {
      for (const r of results) {
        console.log(`${week} ${r.councilId}: ${r.error ? `NO SNAPSHOT (${r.error})` : `${r.publish!.status} ${r.publish!.snapshotId}, cells hidden by the helpers ${r.report!.helperHidden.length}, extra cells hidden by the cross-file loop ${r.report!.extraHidden.length}, kept hidden for an earlier revision ${r.report!.forcedHidden.length}`}`)
      }
    }
  }
}
