import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { snapshotIndexPath, snapshotPath, type SnapshotIndex } from '@council/contracts'
import { COUNCILS, DEFAULT_CUTOFF_AT, getDefaultEvents } from '@council/fixtures'
import { buildFixtureSnapshots } from './build-fixtures'
import { runCli } from './cli'
import { buildAll } from './run'
import { METHOD_V1_CAPTURED } from './reconcile'

const made: string[] = []
function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'council-builder-'))
  made.push(dir)
  return dir
}
afterAll(() => {
  for (const dir of made) rmSync(dir, { recursive: true, force: true })
})

describe('cli', () => {
  it('builds and publishes every council of the configuration', () => {
    const dir = tempDir()
    writeFileSync(join(dir, 'events.json'), JSON.stringify(getDefaultEvents()))
    writeFileSync(join(dir, 'councils.json'), JSON.stringify({ councils: COUNCILS }))
    const lines: string[] = []
    const code = runCli(
      ['--events', join(dir, 'events.json'), '--councils', join(dir, 'councils.json'), '--week', '2026-11-30', '--cutoff', DEFAULT_CUTOFF_AT, '--published-at', '2026-12-07T06:00:00Z', '--out', join(dir, 'out')],
      (l) => lines.push(l),
    )
    // Council-c cannot be made safe in this week: no snapshot, exit code 1.
    expect(code).toBe(1)
    expect(lines).toHaveLength(3)
    expect(lines[2]).toMatch(/^council-c: NO SNAPSHOT \(SuppressionError/)
    expect(existsSync(join(dir, 'out', 'snapshots/council-c'))).toBe(false)
    for (const c of COUNCILS.filter((x) => x.id !== 'council-c')) {
      expect(existsSync(join(dir, 'out', snapshotPath(c.id, '2026-11-30-r1', 'zones.json')))).toBe(true)
      const manifest = JSON.parse(readFileSync(join(dir, 'out', snapshotPath(c.id, '2026-11-30-r1', 'manifest.json')), 'utf8'))
      expect(manifest.next_snapshot_at).toBe('2026-12-14T06:00:00Z')
    }
    // Run again: nothing changes.
    const again: string[] = []
    runCli(
      ['--events', join(dir, 'events.json'), '--councils', join(dir, 'councils.json'), '--week', '2026-11-30', '--cutoff', DEFAULT_CUTOFF_AT, '--published-at', '2026-12-07T07:00:00Z', '--out', join(dir, 'out'), '--council', 'council-a'],
      (l) => again.push(l),
    )
    expect(again).toEqual([expect.stringMatching(/^council-a: unchanged 2026-11-30-r1/)])
  })

  it('shows the usage for missing or unknown arguments', () => {
    const lines: string[] = []
    expect(runCli(['--week', '2026-11-30'], (l) => lines.push(l))).toBe(2)
    expect(lines.join('\n')).toMatch(/Usage/)
    expect(runCli(['--secret', 'x'], () => {})).toBe(2)
  })
})

describe('build-fixtures', () => {
  it('builds every week of the three fixture councils; a build that cannot be made safe fails closed', { timeout: 60_000 }, () => {
    const out = tempDir()
    const weeks = buildFixtureSnapshots(out)
    expect(weeks).toHaveLength(6)
    const failed = weeks.flatMap(({ week, results }) => results.filter((r) => r.error).map((r) => `${week} ${r.councilId}`))
    for (const { results } of weeks) for (const r of results) if (r.error) expect(r.error).toMatch(/^SuppressionError/)
    // In these two weeks the small council has hidden cells that the lines cap
    // below k (each hidden cell is 1 or more, and C8 = b2c + b2b + recycling
    // point is published). No allowed cell is left to hide, so no snapshot.
    expect(failed).toEqual(['2026-11-16 council-c', '2026-11-30 council-c'])
    for (const c of COUNCILS) {
      const index = JSON.parse(readFileSync(join(out, snapshotIndexPath(c.id)), 'utf8')) as SnapshotIndex
      const expected = ['2026-11-30', '2026-11-23', '2026-11-16', '2026-11-09', '2026-11-02', '2026-10-26']
      expect(index.snapshots.map((s) => s.week_start)).toEqual(c.id === 'council-c' ? expected.filter((w) => w !== '2026-11-30' && w !== '2026-11-16') : expected)
    }
  })
})

describe('buildAll', () => {
  it('gives each council its position when 5 or more councils take part', () => {
    // Six invented councils, each with the events of a fixture council under its own id.
    const source = getDefaultEvents()
    const ids = ['council-p', 'council-q', 'council-r', 'council-s', 'council-t', 'council-u']
    const from = ['council-a', 'council-b', 'council-a', 'council-b', 'council-a', 'council-b']
    const councils = ids.map((id, i) => ({ ...COUNCILS.find((c) => c.id === from[i])!, id, name: `Test council ${i + 1}` }))
    const events = ids.flatMap((id, i) => source.filter((e) => e.council_id === from[i]).map((e) => ({ ...e, council_id: id })))
    const results = buildAll(events, {
      weekStart: '2026-11-30',
      cutoffAt: DEFAULT_CUTOFF_AT,
      publishedAt: '2026-12-07T06:00:00Z',
      nextSnapshotAt: '2026-12-14T06:00:00Z',
      revision: 1,
      methodVersion: 'v1',
      boundaryVersion: 'v1',
      councils: councils.map((c, i) => ({ ...c, zones: COUNCILS.find((f) => f.id === from[i])!.zones })),
      captured: METHOD_V1_CAPTURED,
    })
    const positions = results.map((r) => r.files!['leaderboard.json'].council_position!)
    for (const p of positions) {
      expect(p.of).toBe(6)
      expect(p.quartile).toBe(Math.ceil((p.position / p.of) * 4))
    }
    // Same events, same rate, same position.
    expect(positions[0]).toEqual(positions[2])
    // Twelve builds (two passes); the category group lines (contract 1.4) make each build slower.
  }, 60_000)
})
