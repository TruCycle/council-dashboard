// Leaderboard (S17): the snapshot assert of leaderboard.json, and the screen
// guard that audits the ranked rows against the totals of the other files.
// Synthetic data only: the published showcase of the fixtures and the stand-in.
import { auditLines, cell, MIN_ACCOUNTS_FOR_BOARD } from '@council/contracts'
import type { Leaderboard } from '@council/contracts'
import { showcase, showcaseAccountsBoard } from '@council/fixtures/showcase'
import { describe, expect, it } from 'vitest'
import { standin } from '../test/standin'
import { assertSnapshot, COUNCIL_FILES, SNAPSHOT_KEYS, SnapshotError, type CouncilFile } from './assertSnapshot'
import { leaderboardLines, screenIsUnsafe, screenLines, unsafeLineNames } from './guards'
import type { Showcase } from './showcase'

const published = showcase as Showcase

function files(data: Showcase): Record<CouncilFile, unknown> {
  return Object.fromEntries(COUNCIL_FILES.map((f) => [f, structuredClone(data[SNAPSHOT_KEYS[f]])])) as Record<CouncilFile, unknown>
}

function withBoard(change: (board: Leaderboard) => void, data: Showcase = published): Showcase {
  const copy = structuredClone(data)
  change(copy.leaderboard)
  return copy
}

function check(data: Showcase): Showcase {
  return assertSnapshot(data.manifest.snapshot_id, files(data))
}

type Row = Leaderboard['zones'][number]

function row(board: Leaderboard, label: string): Row {
  const found = board.zones.find((r) => r.label === label)
  if (!found) throw new Error(`No row ${label}`)
  return found
}

describe('assertSnapshot: leaderboard.json', () => {
  it('passes the published showcase and the stand-in', () => {
    expect(check(published).leaderboard).toEqual(published.leaderboard)
    expect(check(standin).leaderboard).toEqual(standin.leaderboard)
  })

  it('passes a null position and an accounts board of exactly 20 rows', () => {
    const data = withBoard((b) => {
      b.council_position = null
      b.accounts = structuredClone(showcaseAccountsBoard)
    })
    expect(showcaseAccountsBoard.rows?.length).toBe(MIN_ACCOUNTS_FOR_BOARD)
    expect(check(data).leaderboard.accounts.rows?.length).toBe(20)
  })

  const BAD: [string, (b: Leaderboard) => void][] = [
    ['the file is missing its zones', (b) => delete (b as Partial<Leaderboard>).zones],
    ['a position with fewer than 5 councils', (b) => (b.council_position = { position: 1, of: 4, quartile: 1 })],
    ['a position below 1', (b) => (b.council_position = { position: 0, of: 12, quartile: 1 })],
    ['a position after the last council', (b) => (b.council_position = { position: 13, of: 12, quartile: 4 })],
    ['quartile 5', (b) => (b.council_position = { position: 7, of: 12, quartile: 5 as 4 })],
    ['a position with another key (a name)', (b) => Object.assign(b.council_position ?? {}, { name: 'Other Council' })],
    ['a rank out of order', (b) => ((b.zones[1] as Row).rank = 5)],
    ['a row with no label', (b) => ((b.zones[0] as { label?: string }).label = undefined)],
    ['a row with another key', (b) => Object.assign(b.partners[0] as Row, { council: 'Other Council' })],
    ['a bad cell in a measure', (b) => ((b.zones[0] as Row).measures.listed = cell.value(3))],
    ['a bad cell in a rate', (b) => ((b.zones[0] as Row).handover_rate.numerator = { state: 'value', value: 2 })],
    [
      'a percent with a suppressed part',
      (b) => {
        const r = b.zones.find((z) => z.handover_rate.numerator.state === 'suppressed') as Row
        r.handover_rate.percent = 40
      },
    ],
    ['a percent that is not a whole number', (b) => ((b.zones[0] as Row).handover_rate.percent = 62.5)],
    [
      'a whole percent that is not the rounded share of its parts',
      (b) => {
        const r = b.zones.find(
          (z) => z.handover_rate.numerator.state === 'value' && z.handover_rate.denominator.state === 'value' && z.handover_rate.percent !== null,
        ) as Row
        r.handover_rate.percent = r.handover_rate.percent === 1 ? 2 : 1
      },
    ],
    ['accounts rows below 20', (b) => (b.accounts = { enabled: true, rows: (showcaseAccountsBoard.rows ?? []).slice(0, 19) })],
    ['accounts rows while the board is off', (b) => (b.accounts = { enabled: false, rows: structuredClone(showcaseAccountsBoard.rows) })],
    [
      'an account band that is not a band of the contract',
      (b) => {
        b.accounts = structuredClone(showcaseAccountsBoard)
        ;(b.accounts.rows?.[0] as { band: string }).band = '37'
      },
    ],
    [
      'an account row with a count',
      (b) => {
        b.accounts = structuredClone(showcaseAccountsBoard)
        Object.assign(b.accounts.rows?.[0] ?? {}, { handovers: 37 })
      },
    ],
    ['accounts.enabled is not true or false', (b) => ((b.accounts as { enabled: unknown }).enabled = 'yes')],
  ]

  it.each(BAD)('rejects %s', (_name, change) => {
    expect(() => check(withBoard(change))).toThrow(SnapshotError)
  })
})

describe('screen guard: S17', () => {
  it('audits every ranked ward against the ward figures and C1, and the partners against the partner channels', () => {
    const lines = leaderboardLines(published)
    const names = lines.map((l) => l.name)
    expect(names).toEqual([
      'leaderboard zones listed',
      'leaderboard zones handed_over',
      'leaderboard zones rate denominators',
      'leaderboard zones rate numerators',
      'partner channels = b2c + b2b',
      'leaderboard partners handed_over',
      'leaderboard partners rate numerators',
    ])
    // The same ward has the same id as in zones.json, so the audit links the two files.
    const listed = lines[0]
    const index = published.zones.zones.findIndex((z) => z.name === published.leaderboard.zones[0]?.label)
    expect(listed?.partIds?.[0]).toBe(`zone ${index} listed`)
    expect(listed?.totalId).toBe('C1')
    expect(lines[1]?.totalId).toBe('handed')
    expect(screenLines(published).S17.map((l) => l.name)).toEqual(expect.arrayContaining([...names, 'zones listed']))
  })

  it('finds nothing in the published showcase', () => {
    expect(auditLines(screenLines(published).S17)).toEqual([])
    expect(screenIsUnsafe(published, 'S17')).toBe(false)
  })

  it('has no lines for an empty board (the stand-in)', () => {
    expect(leaderboardLines(standin)).toEqual([])
    expect(screenIsUnsafe(standin, 'S17')).toBe(false)
  })

  it('withholds S17 when a ranked ward shows a figure that zones.json hides', () => {
    const hidden = published.zones.zones.find((z) => z.measures.listed.state === 'suppressed')
    if (!hidden) throw new Error('The showcase must have a hidden ward')
    const data = withBoard((b) => (row(b, hidden.name).measures.listed = cell.value(5)))
    expect(screenIsUnsafe(data, 'S17')).toBe(true)
  })

  it('withholds S17 when the ranked rows and the ward figures disagree', () => {
    const shown = published.zones.zones.find((z) => z.measures.listed.state === 'value')
    const listed = shown?.measures.listed
    if (!shown || listed?.state !== 'value') throw new Error('The showcase must have a shown ward')
    const wrong = listed.value + 7
    const data = withBoard((b) => (row(b, shown.name).measures.listed = cell.value(wrong)))
    expect(screenIsUnsafe(data, 'S17')).toBe(true)
  })

  it('withholds S17 when a rate part shows a hidden ward figure', () => {
    const hidden = published.zones.zones.find((z) => z.measures.handed_over.state === 'suppressed')
    if (!hidden) throw new Error('The showcase must have a hidden handover')
    const data = withBoard((b) => (row(b, hidden.name).handover_rate.numerator = cell.value(6)))
    expect(screenIsUnsafe(data, 'S17')).toBe(true)
  })

  it('withholds S17 when one hidden partner is bounded below k by the partner channels', () => {
    // b2c + b2b = 46 is published. The partners hand over 46 or less
    // (contract 1.3): 20 + 14 + 8 shown leaves 4 or less for the hidden one.
    const data = withBoard((b) => ((b.partners[3] as Row).measures.handed_over = cell.suppressed()))
    ;(data.leaderboard.partners[3] as Row).handover_rate.numerator = cell.suppressed()
    ;(data.leaderboard.partners[0] as Row).measures.handed_over = cell.value(20)
    ;(data.leaderboard.partners[0] as Row).handover_rate.numerator = cell.value(20)
    expect(unsafeLineNames(data).has('leaderboard partners handed_over')).toBe(true)
    expect(screenIsUnsafe(data, 'S17')).toBe(true)
  })

  it('withholds S17 when an unsafe ward column would only hide a column on S2', () => {
    // The stand-in has no ranked rows: only the ward lines can make S17 unsafe here.
    const data = structuredClone(standin)
    data.zones.zones.forEach((z) => (z.measures.listed = cell.value(50)))
    ;(data.zones.zones[7] as Showcase['zones']['zones'][number]).measures.listed = cell.suppressed()
    data.zones.unknown_area.listed = cell.value(9)
    expect(screenIsUnsafe(data, 'S2')).toBe(false)
    expect(screenIsUnsafe(data, 'S17')).toBe(true)
  })
})
