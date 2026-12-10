/**
 * The metric dictionary: what each count and measure of the dashboard means.
 *
 * The text is in `contracts/dictionary/metrics.json`. It is static text, not
 * council data, so the web app bundles it at build time. This module checks
 * the file when it loads: a bad file stops the build and the tests.
 *
 * This module imports no value from `./index`: `index.ts` re-exports it, and
 * a value import back would run before `index.ts` is ready.
 */
import raw from '../dictionary/metrics.json'

/** Where the figure comes from. */
export type MetricSource = 'trucycle_events' | 'council_supplied'
/** Whether the method version records the figure. */
export type MetricCapture = 'captured' | 'not_captured'

export interface MetricEntry {
  /** A count id (`C1`), a zone measure (`listed`) or another measure id. */
  id: string
  label: string
  /** The screens group the list under these headings. */
  group: string
  meaning: string
  source: MetricSource
  method_version: string
  captured_v1: MetricCapture
  /** Known limits, one short sentence each. */
  limits: string[]
}

export interface MetricDictionary {
  method_version: string
  entries: MetricEntry[]
}

const ENTRY_KEYS = ['captured_v1', 'group', 'id', 'label', 'limits', 'meaning', 'method_version', 'source']
const ID = /^[A-Za-z0-9_]{1,40}$/

function fail(what: string): never {
  throw new TypeError(`metrics.json: ${what}`)
}

function text(value: unknown, where: string): string {
  if (typeof value !== 'string' || value.trim() === '') fail(`${where} must be text`)
  return value
}

/** Checks the dictionary file and returns it typed. A bad file throws a TypeError. */
export function parseMetricDictionary(value: unknown): MetricDictionary {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail('the file is not an object')
  const file = value as Record<string, unknown>
  const version = text(file.method_version, 'method_version')
  if (!Array.isArray(file.entries) || file.entries.length === 0) fail('entries must be a list with one or more entries')
  const seen = new Set<string>()
  const entries = file.entries.map((item: unknown, i): MetricEntry => {
    const where = `entry ${i}`
    if (typeof item !== 'object' || item === null || Array.isArray(item)) fail(`${where} is not an object`)
    const e = item as Record<string, unknown>
    const keys = Object.keys(e).sort()
    if (keys.join() !== ENTRY_KEYS.join()) fail(`${where} must have exactly the keys ${ENTRY_KEYS.join(', ')}`)
    const id = text(e.id, `${where} id`)
    if (!ID.test(id)) fail(`${where} has a bad id`)
    if (seen.has(id)) fail(`the id ${id} is used twice`)
    seen.add(id)
    if (e.source !== 'trucycle_events' && e.source !== 'council_supplied') fail(`${id}: bad source`)
    if (e.captured_v1 !== 'captured' && e.captured_v1 !== 'not_captured') fail(`${id}: bad captured_v1`)
    if (!Array.isArray(e.limits) || e.limits.length === 0) fail(`${id}: limits must be a list with one or more items`)
    return {
      id,
      label: text(e.label, `${id} label`),
      group: text(e.group, `${id} group`),
      meaning: text(e.meaning, `${id} meaning`),
      source: e.source,
      method_version: text(e.method_version, `${id} method_version`),
      captured_v1: e.captured_v1,
      limits: e.limits.map((l: unknown, j) => text(l, `${id} limit ${j}`)),
    }
  })
  return { method_version: version, entries }
}

/** The dictionary, checked. */
export const METRIC_DICTIONARY: MetricDictionary = parseMetricDictionary(raw)

/** The entry of one id, or undefined. */
export function metricEntry(id: string): MetricEntry | undefined {
  return METRIC_DICTIONARY.entries.find((e) => e.id === id)
}

/** The HTML id of the entry on the Definitions screen: `C1` gives `def-c1`. */
export function definitionAnchor(id: string): string {
  return `def-${id.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`
}
