import { describe, expect, it } from 'vitest'
import raw from '../dictionary/metrics.json'
import {
  COUNT_IDS,
  COUNT_LABELS,
  definitionAnchor,
  EXCHANGE_CHANNELS,
  METRIC_DICTIONARY,
  metricEntry,
  parseMetricDictionary,
  UPLOAD_DATASETS,
  ZONE_MEASURES,
} from './index'

const ids = () => METRIC_DICTIONARY.entries.map((e) => e.id)

describe('metric dictionary', () => {
  it('has one entry for every count C1 to C8, with the label of the contract', () => {
    for (const id of COUNT_IDS) {
      const entry = metricEntry(id)
      expect(entry, id).toBeDefined()
      expect(entry?.label, id).toBe(COUNT_LABELS[id])
    }
  })

  it('has one entry for every zone measure', () => {
    for (const id of ZONE_MEASURES) expect(metricEntry(id), id).toBeDefined()
  })

  it('has one entry for every exchange channel, every council upload dataset and the rates', () => {
    for (const ch of EXCHANGE_CHANNELS) expect(metricEntry(`channel_${ch}`), ch).toBeDefined()
    for (const ds of UPLOAD_DATASETS) {
      expect(metricEntry(ds), ds).toBeDefined()
      expect(metricEntry(ds)?.source, ds).toBe('council_supplied')
    }
    for (const id of ['exchanges', 'pass_rate', 'peer_handover_rate', 'overall_handover_rate']) {
      expect(metricEntry(id), id).toBeDefined()
    }
  })

  it('marks C2, C4 and C5 as not captured in method v1, and C1, C3, C6, C7, C8 as captured', () => {
    for (const id of ['C2', 'C4', 'C5']) expect(metricEntry(id)?.captured_v1, id).toBe('not_captured')
    for (const id of ['C1', 'C3', 'C6', 'C7', 'C8']) expect(metricEntry(id)?.captured_v1, id).toBe('captured')
  })

  it('has unique ids and unique anchors, and every entry is complete plain text', () => {
    expect(new Set(ids()).size).toBe(ids().length)
    const anchors = ids().map(definitionAnchor)
    expect(new Set(anchors).size).toBe(anchors.length)
    for (const e of METRIC_DICTIONARY.entries) {
      expect(e.meaning.length, e.id).toBeGreaterThan(20)
      expect(e.limits.length, e.id).toBeGreaterThan(0)
      expect(e.method_version, e.id).toBe(METRIC_DICTIONARY.method_version)
      // No markup and no address: the text is shown as it is.
      for (const text of [e.label, e.meaning, ...e.limits]) {
        expect(text, e.id).not.toMatch(/[<>]|https?:/)
      }
    }
  })

  it('makes an anchor that is a safe HTML id', () => {
    expect(definitionAnchor('C1')).toBe('def-c1')
    expect(definitionAnchor('recycling_point_use')).toBe('def-recycling-point-use')
    for (const id of ids()) expect(definitionAnchor(id)).toMatch(/^def-[a-z0-9-]+$/)
  })

  it('accepts the file as it is', () => {
    expect(parseMetricDictionary(raw)).toEqual(METRIC_DICTIONARY)
  })

  it('refuses a bad file', () => {
    const good = structuredClone(raw) as { entries: Record<string, unknown>[] }
    const bad: unknown[] = [
      null,
      [],
      { ...good, method_version: 7 },
      { ...good, entries: 'none' },
      { ...good, entries: [] },
      { ...good, entries: [{ ...good.entries[0], source: 'guess' }] },
      { ...good, entries: [{ ...good.entries[0], captured_v1: 'maybe' }] },
      { ...good, entries: [{ ...good.entries[0], limits: [] }] },
      { ...good, entries: [{ ...good.entries[0], meaning: '' }] },
      { ...good, entries: [{ ...good.entries[0], id: 'Bad id!' }] },
      { ...good, entries: [{ ...good.entries[0], extra: 'x' }] },
      { ...good, entries: [good.entries[0], good.entries[0]] },
    ]
    for (const b of bad) expect(() => parseMetricDictionary(b), JSON.stringify(b)?.slice(0, 80)).toThrow(TypeError)
  })
})
