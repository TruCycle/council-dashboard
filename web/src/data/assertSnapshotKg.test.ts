import { SNAPSHOT_FILES, type SnapshotFile } from '@council/contracts'
import { describe, expect, it } from 'vitest'
import { standinKg } from '../test/standinKg'
import { assertSnapshot, SNAPSHOT_KEYS, SnapshotError } from './assertSnapshot'
import type { Showcase } from './showcase'

type Json = Record<string, unknown>
const j = (value: unknown) => value as Json

function files(change: (data: Json & Showcase) => void = () => {}): Record<SnapshotFile, unknown> {
  const data = structuredClone(standinKg) as Json & Showcase
  change(data)
  return Object.fromEntries(SNAPSHOT_FILES.map((f) => [f, data[SNAPSHOT_KEYS[f]]])) as Record<SnapshotFile, unknown>
}

const ID = standinKg.manifest.snapshot_id
const bad = (change: (data: Json & Showcase) => void) => () => assertSnapshot(ID, files(change))

describe('assertSnapshot: the files of silo KG', () => {
  it('accepts the KG stand-in', () => {
    expect(assertSnapshot(ID, files()).flows.by_material.length).toBe(8)
  })

  describe('flows.json', () => {
    it('needs each channel of the contract once in by_channel', () => {
      expect(bad((d) => d.flows.by_channel.pop())).toThrow(/flows.json/)
      expect(bad((d) => (j(d.flows.by_channel[0]).channel = 'p2b'))).toThrow(SnapshotError)
      expect(bad((d) => (j(d.flows.by_channel[1]).channel = 'p2p'))).toThrow(SnapshotError)
      expect(bad((d) => delete j(d.flows.by_channel[0]).exchanges)).toThrow(SnapshotError)
    })

    it('needs a material of the contract, each material once, a cell for each channel and a total', () => {
      expect(bad((d) => (j(d.flows.by_material[0]).material = 'glass'))).toThrow(/material/)
      expect(bad((d) => (j(d.flows.by_material[1]).material = 'furniture'))).toThrow(/material/)
      expect(bad((d) => delete j(d.flows.by_material[0]!.by_channel).b2b)).toThrow(SnapshotError)
      expect(bad((d) => delete j(d.flows.by_material[0]).total)).toThrow(SnapshotError)
    })

    it('needs a Monday and a cell for each week of the frequency, oldest first', () => {
      expect(bad((d) => (j(d.flows.frequency[0]).week_start = '2026-11-17'))).toThrow(/Monday/)
      expect(bad((d) => delete j(d.flows.frequency[0]).exchanges)).toThrow(SnapshotError)
      expect(bad((d) => d.flows.frequency.reverse())).toThrow(/oldest first/)
      expect(bad((d) => (j(d.flows).frequency = null))).toThrow(SnapshotError)
    })
  })

  describe('zones.json', () => {
    it('needs the ward layer and the boundary version of the manifest', () => {
      expect(bad((d) => (j(d.zones).layer = 'postcode'))).toThrow(/layer/)
      expect(bad((d) => (j(d.zones).boundary_version = 'v9'))).toThrow(/boundary/)
    })

    it('needs a safe ward code, each code once, and never the code of the unknown area on a ward', () => {
      expect(bad((d) => (j(d.zones.zones[0]).zone_code = '../x'))).toThrow(/code/)
      expect(bad((d) => (j(d.zones.zones[1]).zone_code = d.zones.zones[0]!.zone_code))).toThrow(/twice/)
      expect(bad((d) => (j(d.zones.zones[0]).zone_code = 'unknown'))).toThrow(/unknown/)
    })
  })

  describe('flytipping.json', () => {
    it('needs one row of reports for each ward of zones.json, with the same code and name', () => {
      expect(bad((d) => d.flytipping.reports_by_zone.pop())).toThrow(/ward/)
      expect(bad((d) => (j(d.flytipping.reports_by_zone[0]).zone_code = 'a-w99'))).toThrow(/ward/)
      expect(bad((d) => (j(d.flytipping.reports_by_zone[0]).name = 'Other Name'))).toThrow(/name/)
      expect(bad((d) => delete j(d.flytipping.reports_by_zone[0]).reports)).toThrow(SnapshotError)
    })

    it('needs a council figure of source council_upload with a finite value, or null', () => {
      expect(assertSnapshot(ID, files((d) => (d.flytipping.clearance = null))).flytipping.clearance).toBeNull()
      expect(bad((d) => (j(d.flytipping.clearance![0]).source = 'trucycle'))).toThrow(/council_upload/)
      expect(bad((d) => (j(d.flytipping.clearance![0]).value = '19'))).toThrow(/value/)
      expect(bad((d) => (j(d.flytipping.clearance![0]).value = Number.NaN))).toThrow(/value/)
      expect(bad((d) => (j(d.flytipping.clearance![0]).value = -1))).toThrow(/value/)
      expect(bad((d) => delete j(d.flytipping.clearance![0]).label)).toThrow(SnapshotError)
      expect(bad((d) => (j(d.flytipping.clearance![0]).version = 0))).toThrow(SnapshotError)
      expect(bad((d) => (j(d.flytipping).clearance = {}))).toThrow(SnapshotError)
    })
  })

  describe('chain.json', () => {
    it('needs an id, a label, a cell and a source of the contract on each stage', () => {
      expect(bad((d) => (j(d.chain.stages[0]).source = 'partner'))).toThrow(/source/)
      expect(bad((d) => delete j(d.chain.stages[0]).label)).toThrow(SnapshotError)
      expect(bad((d) => delete j(d.chain.stages[0]).cell)).toThrow(SnapshotError)
      expect(bad((d) => (j(d.chain.stages[1]).id = d.chain.stages[0]!.id))).toThrow(/twice/)
    })

    it('accepts no pattern, and needs an id, a label and a cell on each pattern', () => {
      expect(assertSnapshot(ID, files((d) => (d.chain.patterns = []))).chain.patterns).toEqual([])
      expect(bad((d) => delete j(d.chain.patterns[0]).cell)).toThrow(SnapshotError)
      expect(bad((d) => (j(d.chain).patterns = null))).toThrow(SnapshotError)
    })
  })
})
