import { SNAPSHOT_FILES, UPLOAD_DATASETS } from '@council/contracts'
import { describe, expect, it } from 'vitest'
import { dataKey, isServableAppPath, parseDataPath } from './paths'

describe('data path parser', () => {
  it('reads /data/index.json', () => {
    expect(parseDataPath('/data/index.json')).toEqual({ kind: 'index' })
  })

  it('reads every snapshot file and the boundary', () => {
    for (const file of [...SNAPSHOT_FILES, 'boundary.geojson']) {
      expect(parseDataPath(`/data/2026-11-30-r1/${file}`)).toEqual({ kind: 'file', snapshotId: '2026-11-30-r1', file })
    }
  })

  const refused = [
    '/data',
    '/data/',
    '/data//index.json',
    '/data/index.json/',
    '/data/index.json.',
    '/data/INDEX.json',
    '/data/Index.json',
    '/DATA/index.json',
    '/data/../council-b/index.json',
    '/data/./index.json',
    '/data/%2e%2e/council-b/index.json',
    '/data/%2E%2E/council-b/index.json',
    '/data/..%2fcouncil-b/index.json',
    '/data/..%2Fcouncil-b/index.json',
    '/data/%252e%252e/council-b/index.json',
    '/data/2026-11-30-r1%2foverview.json',
    '/data/2026-11-30-r1%5coverview.json',
    '/data/2026-11-30-r1\\overview.json',
    '/data/%69ndex.json',
    '/data/index%2ejson',
    '/data/index.json%00',
    '/data/index.json\u0000',
    '/data/%',
    '/data/%zz',
    '/data/council-b/2026-11-30-r1/overview.json',
    '/data/2026-11-30-r1/../../council-b/index.json',
    '/data/2026-11-30-r1/overview.json/extra',
    '/data/2026-11-30-r1/unknown.json',
    '/data/2026-11-30-r1/overview.json.',
    '/data/2026-11-30-r1/overview.JSON',
    '/data/2026-11-30-r1/boundary.json',
    '/data/2026-11-30-r1/',
    '/data/2026-11-30-r1',
    '/data/Bad_Id/overview.json',
    '/data/-bad/overview.json',
    '/data/a/b/c',
    `/data/${'a'.repeat(64)}/overview.json`,
    `/data/${'x/'.repeat(400)}index.json`,
    '/data/index.json?x=1',
    '/data/ index.json',
    '/data/index.json;council=council-b',
  ]

  for (const path of refused) {
    it(`refuses ${JSON.stringify(path.slice(0, 60))}`, () => {
      expect(parseDataPath(path)).toBeNull()
    })
  }

  it('builds storage keys under the given council only', () => {
    expect(dataKey('council-a', { kind: 'index' })).toBe('snapshots/council-a/index.json')
    expect(dataKey('council-a', { kind: 'file', snapshotId: '2026-11-30-r1', file: 'overview.json' })).toBe(
      'snapshots/council-a/2026-11-30-r1/overview.json',
    )
    expect(dataKey('council-a', { kind: 'file', snapshotId: '2026-11-30-r1', file: 'boundary.geojson' })).toBe(
      'snapshots/council-a/2026-11-30-r1/boundary.geojson',
    )
    expect(() => dataKey('../council-b', { kind: 'index' })).toThrow()
  })
})

describe('app path filter', () => {
  it('serves the app shell, its assets and client routes', () => {
    for (const path of ['/', '/index.html', '/assets/index-AbC123.js', '/assets/index-x.css', '/logo.svg', '/zones', '/outcomes/']) {
      expect(isServableAppPath(path)).toBe(true)
    }
  })

  it('never serves data, JSON, hidden files, encoded or odd paths', () => {
    for (const path of [
      '/data/index.json',
      '/data',
      '/DATA/index.json',
      '/Data/x',
      '/council-b/index.json',
      '/council-b/2026-11-30-r1/overview.json',
      '/x.geojson',
      '/x.JSON',
      '/assets/app.js.map',
      '/.assetsignore',
      '/assets/.hidden',
      '/%64ata/index.json',
      '/a//b',
      '/a/../b',
      '/a/./b',
      '/a/b.',
      '/a\\b',
      `/${'a'.repeat(600)}`,
    ]) {
      expect(isServableAppPath(path), path).toBe(false)
    }
  })

  it('serves the CSV template of each upload dataset (S9 links), and no other CSV (review 4 SF-5)', () => {
    for (const dataset of UPLOAD_DATASETS) expect(isServableAppPath(`/templates/${dataset}.csv`), dataset).toBe(true)
    for (const path of [
      '/templates/resident_list.csv',
      '/templates/BULKY_WASTE_COLLECTIONS.csv',
      '/templates/bulky_waste_collections.CSV',
      '/templates/bulky_waste_collections.csv.',
      '/templates/x/bulky_waste_collections.csv',
      '/templates//bulky_waste_collections.csv',
      '/templates/../templates/bulky_waste_collections.csv',
      '/templates/%62ulky_waste_collections.csv',
      '/bulky_waste_collections.csv',
      '/data/templates/bulky_waste_collections.csv',
      '/assets/bulky_waste_collections.csv',
      '/x.csv',
    ]) {
      expect(isServableAppPath(path), path).toBe(false)
    }
  })
})
