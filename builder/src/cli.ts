/**
 * The weekly builder job.
 *
 * Usage:
 *   npx vite-node builder/src/cli.ts --events <events.json> --councils <councils.json>
 *     --week <YYYY-MM-DD> --cutoff <ISO> --published-at <ISO> --out <dir>
 *     [--next-snapshot-at <ISO>] [--council <id>] [--captured C1,C3,C6,C7,C8]
 *     [--k <n>] [--boundary-version v1] [--method-version v1]
 *
 * `events.json` is an array of reporting events. `councils.json` is an array
 * of councils (id, name, zones, partners), or `{ "councils": [...] }`.
 * Only published cells are written. Exit code 1 when a council has no snapshot.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { COUNT_IDS, type CountId } from '@council/contracts'
import type { CouncilConfig } from './build'
import { METHOD_V1_CAPTURED } from './reconcile'
import { runWeek, type CouncilRunResult } from './run'
import { isIsoUtc } from './time'

const USAGE =
  'Usage: vite-node builder/src/cli.ts --events <file.json> --councils <file.json> --week <YYYY-MM-DD> ' +
  '--cutoff <ISO> --published-at <ISO> --out <dir> [--next-snapshot-at <ISO>] [--council <id>] ' +
  '[--captured C1,C3,...] [--k <n>] [--boundary-version <v>] [--method-version <v>]'

const KNOWN = ['events', 'councils', 'week', 'cutoff', 'published-at', 'out', 'next-snapshot-at', 'council', 'captured', 'k', 'boundary-version', 'method-version']

export function parseArgs(argv: readonly string[]): Record<string, string> {
  const args: Record<string, string> = {}
  for (let i = 0; i < argv.length; i++) {
    const key = argv[i]!
    if (key === '--') continue
    if (!key.startsWith('--') || !KNOWN.includes(key.slice(2))) throw new RangeError(`Unknown argument: ${key}`)
    const value = argv[i + 1]
    if (value === undefined || value.startsWith('--')) throw new RangeError(`No value for ${key}`)
    args[key.slice(2)] = value
    i += 1
  }
  for (const key of ['events', 'councils', 'week', 'cutoff', 'published-at', 'out']) {
    if (!args[key]) throw new RangeError(`Missing --${key}`)
  }
  return args
}

function addDaysToTime(time: string, days: number): string {
  return new Date(Date.parse(time) + days * 86_400_000).toISOString().replace('.000Z', 'Z')
}

export function runCli(argv: readonly string[], log: (line: string) => void = console.log): number {
  let args: Record<string, string>
  try {
    args = parseArgs(argv)
  } catch (error) {
    log(`${(error as Error).message}\n${USAGE}`)
    return 2
  }
  const events = JSON.parse(readFileSync(args.events!, 'utf8')) as unknown
  if (!Array.isArray(events)) throw new RangeError('The events file must hold an array')
  const config = JSON.parse(readFileSync(args.councils!, 'utf8')) as CouncilConfig[] | { councils: CouncilConfig[] }
  const councils = Array.isArray(config) ? config : config.councils
  const captured = (args.captured ? args.captured.split(',') : METHOD_V1_CAPTURED) as CountId[]
  for (const id of captured) if (!(COUNT_IDS as readonly string[]).includes(id)) throw new RangeError(`Bad count id: ${id}`)
  const publishedAt = args['published-at']!
  if (!isIsoUtc(publishedAt)) throw new RangeError('--published-at must be a UTC time')

  const results: CouncilRunResult[] = runWeek(events, resolve(args.out!), {
    weekStart: args.week!,
    cutoffAt: args.cutoff!,
    publishedAt,
    nextSnapshotAt: args['next-snapshot-at'] ?? addDaysToTime(publishedAt, 7),
    revision: 1,
    methodVersion: args['method-version'] ?? 'v1',
    boundaryVersion: args['boundary-version'] ?? 'v1',
    councils,
    captured,
    ...(args.k ? { k: Number(args.k) } : {}),
    ...(args.council ? { councilIds: [args.council] } : {}),
  })
  let failed = 0
  for (const r of results) {
    if (r.error) {
      failed += 1
      log(`${r.councilId}: NO SNAPSHOT (${r.error})`)
    } else {
      log(`${r.councilId}: ${r.publish!.status} ${r.publish!.snapshotId}; events read ${r.report!.eventsRead}, rejected ${r.report!.eventsRejected}, helper cells hidden ${r.report!.helperHidden.length}, extra cells hidden ${r.report!.extraHidden.length}, kept hidden for an earlier revision ${r.report!.forcedHidden.length}`)
    }
  }
  return failed > 0 ? 1 : 0
}

/** True when this file is the program: run with node, or with vite-node (its own path is argv[1]). */
const isMain = (): boolean => {
  const entry = process.argv[1]
  return entry !== undefined && (resolve(entry) === fileURLToPath(import.meta.url) || /[\\/]vite-node(\.m?js)?$/.test(entry))
}

if (isMain()) {
  process.exitCode = runCli(process.argv.slice(2))
}
