/**
 * Builds the snapshot files of ONE council and ONE listing week.
 *
 * WHAT EACH TOTAL MEANS (the same meanings as `fixtures/src/showcase.ts`)
 * - C1 `listed`: items listed in the week (the listing-week cohort, see
 *   `reconcile.ts`). The sum of the categories, and of the wards and the
 *   unknown area.
 * - C3: items whose outcome is a handover with no partner route. C8: items
 *   whose outcome is a partner-route handover (donation, drop-off, partner
 *   shop, recycling point).
 * - Handed over (all routes) = C3 + C8 = every exchange of `flows`. An
 *   exchange is the handover that gave the item its outcome, by the channel
 *   of that handover and the material of the listing.
 * - Zone measures, by the ward of the listing (or of the report):
 *   `listed` = C1, `handed_over` = C3 + C8, `recycling_point_use` = the
 *   `recycling_point` channel of `flows`, `flytipping_reports` = fly-tipping
 *   reports that occurred in the week. A ward that is not in the council
 *   configuration, or no ward, is the unknown area. Each measure adds up to
 *   the figure of the council.
 * - Category groups (contract 1.4, review 5 BLK-A): the connected parts of
 *   the category and material pairs of the handed-over items of the week.
 *   For each, C3 + C8 of its categories = the flows of its materials; and
 *   C3 = p2p, C8 = the other channels, where that holds in the group.
 * - Partners: the `b2c` and `b2b` handovers of each configured partner.
 * - Frequency and trend: the same figures for the four listing weeks that end
 *   in this week, oldest first. Previous week: the counts of the week before.
 *
 * HISTORY RULE (BLK-1, D-40). A figure of an earlier week (previous week,
 * frequency, trend) is published only as the exact cell that the snapshot of
 * that week published: a value stays the same value, a hidden cell stays
 * hidden. A week with no snapshot (it failed closed, it was never built, or
 * its folder is missing) gives `no_figure` for each of its figures. The
 * builder never recomputes an earlier week from events. The lines of each
 * earlier snapshot, with its published cells, are context lines of the audit,
 * and each earlier figure is in the audit under its shared id.
 *
 * REVISION RULE (SF-6). Revision n + 1 of a week keeps hidden every cell that
 * an earlier revision of the week hid (a cell that is zero now cannot be
 * hidden: the build fails closed). Every exact cell of an earlier revision
 * is a prior: while the figure is hidden now, the audit knows that cell. When
 * that cannot be made safe, the build fails closed and the earlier revision
 * stays the newest.
 * - Chain stages (TruCycle only): offered = C1, reused or recycled = C3 + C8,
 *   fly-tipping reports = the reports of the week. No patterns are published
 *   (an empty list): each pattern needs a rule of its own, and none is agreed.
 * - `recycling_point.used` events with no item are not counted: the showcase
 *   defines recycling point use as the `recycling_point` channel.
 *
 * Every published cell comes from `suppress.ts`. No figure of another
 * council is read: the events are filtered first, and the filter is checked.
 */
import {
  auditLines,
  categoryGroups,
  cell,
  COMPARISON_FIGURES,
  CONTRACT_VERSION,
  COUNT_IDS,
  EXCHANGE_CHANNELS,
  isMonday,
  MATERIAL_TYPES,
  MIN_COUNCILS_FOR_POSITION,
  OUTCOME_COUNT_IDS,
  SNAPSHOT_FILES,
  snapshotId,
  sumRuleHolds,
  SUPPRESSION_K,
  UNKNOWN_ZONE,
  ZONE_MEASURES,
  type CategoryGroup,
  type CategoryGroupLink,
  type Cell,
  type Chain,
  type ComparisonFigure,
  type CouncilData,
  type CountId,
  type Exports,
  type Flows,
  type FlyTipping,
  type Line,
  type LineRelation,
  type Funnel,
  type Leaderboard,
  type Manifest,
  type Operations,
  type Outcomes,
  type Overview,
  type RankRow,
  type Rate,
  type SnapshotFile,
  type ZoneMeasure,
  type Zones,
} from '@council/contracts'
import { cohortItems, countItems, eventsOfCouncil, type ItemFacts } from './reconcile'
import { SuppressionError, SuppressionPlan, type ProtectResult } from './suppress'
import { addDays, isIsoUtc, ukWeekStart } from './time'
import { validateEvents } from './validate'

export interface CouncilConfig {
  id: string
  name: string
  zones: readonly { zone_code: string; name: string }[]
  partners: readonly { partner_org_id: string; label: string }[]
}

export interface BuildOptions {
  councilId: string
  /** The Monday of the listing week. */
  weekStart: string
  cutoffAt: string
  publishedAt: string
  nextSnapshotAt: string
  revision: number
  methodVersion: string
  boundaryVersion: string
  /** Every council of the service. Only the council of `councilId` is read. */
  councils: readonly CouncilConfig[]
  /** The counts that the resident app records. */
  captured: readonly CountId[]
  /** Default SUPPRESSION_K. A lower value is refused. */
  k?: number
  revisionNote?: string
  /** Builder run times. Default: `publishedAt`. */
  startedAt?: string
  finishedAt?: string
  /**
   * The published overall handover percents of the other councils, from
   * their own snapshots, for the council position. No other figure of
   * another council is ever given to the builder.
   */
  peerRates?: readonly (number | null)[]
  /**
   * The published snapshots of this council that the build must agree with.
   * Default: none, so every figure of an earlier week is `no_figure`.
   */
  history?: History
}

/** Published snapshots of one council, read from the output folder (see history.ts). */
export interface History {
  /** The newest published revision of each earlier week, by week start. A week that is not here has no snapshot. */
  weeks: Readonly<Record<string, SnapshotFiles>>
  /** The published revisions of the week that is built, oldest first. */
  revisions: readonly SnapshotFiles[]
}

export interface SnapshotFiles {
  'manifest.json': Manifest
  'overview.json': Overview
  'outcomes.json': Outcomes
  'funnel.json': Funnel
  'flows.json': Flows
  'zones.json': Zones
  'flytipping.json': FlyTipping
  'chain.json': Chain
  'leaderboard.json': Leaderboard
  'council-data.json': CouncilData
  'exports.json': Exports
  'operations.json': Operations
}

// Every snapshot file has a typed entry.
const _filesAreComplete: Record<SnapshotFile, unknown> = {} as SnapshotFiles
void _filesAreComplete

export interface BuildReport {
  /** The figures that the cross-file loop hid beyond rule 1 and the contract helpers. */
  extraHidden: string[]
  /** The figures that the contract helpers (protectTable, protectList) hid beyond rule 1. */
  helperHidden: string[]
  /** The figures that stay hidden because an earlier revision of the week hid them. */
  forcedHidden: string[]
  eventsRead: number
  eventsRejected: number
  /** The lines of the suppression plan of this week, with figure ids (for tests and checks). */
  planLines: { name: string; parts: string[]; total: string; relation: LineRelation }[]
}

const FUNNEL_STAGES = ['C1', 'C2', 'C7', 'C3', 'C8'] as const
/** Counts that are stages of the listed items: each is C1 or less (a relation 'le'). */
const STAGE_COUNT_IDS = ['C2', 'C7'] as const
/** Zone measures that are a subset of another measure of the same ward: [part, total]. */
const ZONE_SUBSETS: readonly (readonly [ZoneMeasure, ZoneMeasure])[] = [
  ['handed_over', 'listed'],
  ['recycling_point_use', 'handed_over'],
]
const NOT_KNOWN_CATEGORY = 'Not known'
const PARTNER_CHANNELS = ['b2c', 'b2b'] as const

const countId = (id: CountId, week: string) => `C:${id}@${week}`
const handedOverId = (week: string) => `HO@${week}`
const flytippingId = (week: string) => `FT@${week}`
const channelId = (channel: string) => `flows:channel:${channel}`
const zoneId = (m: ZoneMeasure, code: string) => `zones:${m}:${code}`
const outcomeCellId = (category: string, id: string) => `outcomes:${category}:${id}`
const outcomeRowId = (category: string) => `outcomes:${category}:listed`
const partnerId = (label: string) => `partner:${label}`
/** The sum of a category group link (contract 1.4): published nowhere, the total of its two lines. */
const groupSumId = (index: number, link: CategoryGroupLink) => `group:${index}:${link}`
/**
 * The two sides of a link of a category group (contract 1.4, review 5
 * BLK-A): the outcome cells of the categories and the flows cells of the
 * materials that add up to the same sum.
 */
function groupLinkSides(g: CategoryGroup, link: CategoryGroupLink): { categories: string[]; materials: string[] } {
  const outcome = (id: 'C3' | 'C8') => g.categories.map((c) => outcomeCellId(c, id))
  if (link === 'p2p') return { categories: outcome('C3'), materials: g.materials.map((m) => `flows:${m}:p2p`) }
  if (link === 'partner_channels') {
    return { categories: outcome('C8'), materials: g.materials.flatMap((m) => EXCHANGE_CHANNELS.filter((ch) => ch !== 'p2p').map((ch) => `flows:${m}:${ch}`)) }
  }
  return { categories: g.categories.flatMap((c) => [outcomeCellId(c, 'C3'), outcomeCellId(c, 'C8')]), materials: g.materials.map((m) => `flows:${m}`) }
}
type WeeklyFigure = Exclude<ComparisonFigure, `${string}_4_weeks`>
/** The id of the weekly figure of a comparison (contract 1.3): the same id as in the other files. */
const weeklyFigureId: Record<WeeklyFigure, (week: string) => string> = {
  listed: (week) => countId('C1', week),
  handed_over: handedOverId,
  flytipping_reports: flytippingId,
}
/** The four listing weeks that end with `week`, oldest first. */
const fourWeeksTo = (week: string) => [addDays(week, -21), addDays(week, -14), addDays(week, -7), week]
/** The figure id of the TruCycle cell of a comparison. A four-week figure is a sum of its own (`4w:<figure>@<week>`). */
function comparisonFigureId(figure: ComparisonFigure, week: string): string {
  return figure.endsWith('_4_weeks') ? `4w:${figure.replace(/_4_weeks$/, '')}@${week}` : weeklyFigureId[figure as WeeklyFigure](week)
}
const WEEK_TAG = /@(\d{4}-\d{2}-\d{2})$/
/** The week of a figure id with a week tag, or null (a figure of the snapshot's own week). */
const weekOfId = (id: string): string | null => WEEK_TAG.exec(id)?.[1] ?? null

function checkOptions(options: BuildOptions): CouncilConfig {
  if (!isMonday(options.weekStart)) throw new RangeError(`A week starts on a Monday: ${options.weekStart}`)
  for (const key of ['cutoffAt', 'publishedAt', 'nextSnapshotAt'] as const) {
    if (!isIsoUtc(options[key])) throw new RangeError(`${key} must be a UTC time: ${JSON.stringify(options[key])}`)
  }
  for (const key of ['startedAt', 'finishedAt'] as const) {
    if (options[key] !== undefined && !isIsoUtc(options[key])) throw new RangeError(`${key} must be a UTC time`)
  }
  if (!Number.isInteger(options.revision) || options.revision < 1) throw new RangeError(`Bad revision: ${options.revision}`)
  const k = options.k ?? SUPPRESSION_K
  if (!Number.isInteger(k) || k < SUPPRESSION_K) throw new RangeError(`k must be a whole number of ${SUPPRESSION_K} or more: ${k}`)
  for (const id of options.captured) if (!(COUNT_IDS as readonly string[]).includes(id)) throw new RangeError(`Bad count id: ${id}`)
  const council = options.councils.find((c) => c.id === options.councilId)
  if (!council) throw new RangeError(`Council not configured: ${JSON.stringify(options.councilId)}`)
  return council
}

/** The percent is given only when both parts are published values. */
export function rate(numerator: Cell, denominator: Cell): Rate {
  const percent =
    numerator.state === 'value' && denominator.state === 'value' && denominator.value > 0
      ? Math.round((numerator.value / denominator.value) * 100)
      : null
  return { numerator, denominator, percent }
}

/**
 * The position of a council among the councils with a published overall
 * handover percent (higher is better; equal percents share a position).
 * Null with fewer than MIN_COUNCILS_FOR_POSITION councils.
 */
export function councilPosition(
  own: number | null,
  peers: readonly (number | null)[],
  councilsConfigured: number,
): Leaderboard['council_position'] {
  if (councilsConfigured < MIN_COUNCILS_FOR_POSITION || own === null) return null
  const published = peers.filter((p): p is number => p !== null)
  const of = published.length + 1
  if (of < MIN_COUNCILS_FOR_POSITION) return null
  const position = 1 + published.filter((p) => p > own).length
  const quartile = Math.min(4, Math.max(1, Math.ceil((position / of) * 4))) as 1 | 2 | 3 | 4
  return { position, of, quartile }
}

const shown = (c: Cell): number => (c.state === 'value' ? c.value : c.state === 'zero' ? 0 : -1)

export function buildSnapshot(events: readonly unknown[], options: BuildOptions): SnapshotFiles {
  return buildSnapshotWithReport(events, options).files
}

export function buildSnapshotWithReport(events: readonly unknown[], options: BuildOptions): { files: SnapshotFiles; report: BuildReport } {
  const council = checkOptions(options)
  const k = options.k ?? SUPPRESSION_K
  const W = options.weekStart

  // Isolation: filter first, then check the filter.
  const own = events.filter(
    (e): e is Record<string, unknown> => typeof e === 'object' && e !== null && (e as { council_id?: unknown }).council_id === council.id,
  )
  if (own.some((e) => e.council_id !== council.id)) throw new Error('Isolation: an event of another council was read')
  const { valid, rejected } = validateEvents(own, { councilIds: [council.id] })

  const weeks = [addDays(W, -21), addDays(W, -14), addDays(W, -7), W]
  const previous = weeks[2]!
  const history = options.history ?? { weeks: {}, revisions: [] }
  checkHistory(history, council.id, W)
  const captured = new Set(options.captured)
  const items = cohortItems(valid, { councilId: council.id, cutoffAt: options.cutoffAt, captured: options.captured })
  const itemsOf = (week: string) => items.filter((i) => i.week === week)
  // Only the own week is counted: an earlier week is never recomputed.
  const raw = countItems(itemsOf(W))
  const sumRulePassed = sumRuleHolds(raw)
  if (!sumRulePassed) throw new Error('The sum rule does not hold on the raw counts')

  const reports = eventsOfCouncil(valid, council.id, options.cutoffAt).filter((e) => e.type === 'flytipping.reported')
  const reportsOf = (week: string) => reports.filter((e) => ukWeekStart(e.occurred_at) === week)

  const wardCodes = new Set(council.zones.map((z) => z.zone_code))
  const zoneOf = (code: string | null): string => (code !== null && wardCodes.has(code) ? code : UNKNOWN_ZONE)
  const exchanged = (week: string): ItemFacts[] =>
    itemsOf(week).filter((i) => i.outcome === 'C3' || i.outcome === 'C8')

  const plan = new SuppressionPlan(k)

  // --- Earlier weeks: the cells of their own snapshots (history rule) -------
  for (const e of weeks.slice(0, 3)) {
    const snapshot = history.weeks[e]
    const published = snapshot ? ownWeekCells(snapshot) : null
    const earlier = (id: string): Cell => {
      if (!published) return cell.noFigure()
      const c = published.get(id)
      if (!c) throw new Error(`History: the snapshot of ${e} has no figure ${id}`)
      return c
    }
    if (e === previous) for (const id of COUNT_IDS) plan.fixed(countId(id, e), earlier(countId(id, e)), { file: 'overview' })
    plan.fixed(handedOverId(e), earlier(handedOverId(e)), { file: 'flows' })
    plan.fixed(flytippingId(e), earlier(flytippingId(e)), { file: 'flytipping' })
    if (snapshot) plan.context(publishedLines(snapshot).map((l) => tagLine(l, e)))
  }

  // --- Council counts of the week (locked: cellFromCount only) --------------
  for (const id of COUNT_IDS) {
    plan.figure(countId(id, W), raw[id], { locked: true, notCaptured: !captured.has(id), file: 'overview' })
  }
  plan.line(`outcomes of ${W}`, OUTCOME_COUNT_IDS.map((id) => countId(id, W)), countId('C1', W))
  // C2 and C7 are stages of listed items (dictionary): each is C1 or less.
  for (const id of STAGE_COUNT_IDS) plan.line(`${id} <= C1 of ${W}`, [countId(id, W)], countId('C1', W), { relation: 'le' })
  plan.figure(handedOverId(W), raw.C3 + raw.C8, { file: 'flows' })
  plan.line(`C3 + C8 of ${W}`, [countId('C3', W), countId('C8', W)], handedOverId(W))
  plan.figure(flytippingId(W), reportsOf(W).length, { file: 'flytipping' })
  for (const id of FUNNEL_STAGES) plan.figure(countId(id, W), raw[id], { file: 'funnel' })
  for (const id of ['C1'] as const) plan.figure(countId(id, W), raw[id], { file: 'chain' })
  for (const file of ['overview', 'chain']) plan.figure(handedOverId(W), raw.C3 + raw.C8, { file })
  plan.figure(flytippingId(W), reportsOf(W).length, { file: 'chain' })

  // --- Outcomes: category by outcome ----------------------------------------
  const cohort = itemsOf(W)
  const categories = [...new Set(cohort.map((i) => i.category ?? NOT_KNOWN_CATEGORY))].sort()
  const outcomeRaw = categories.map((category) =>
    OUTCOME_COUNT_IDS.map((id) => cohort.filter((i) => (i.category ?? NOT_KNOWN_CATEGORY) === category && i.outcome === id).length),
  )
  const outcomeIds = {
    cell: (r: number, c: number) => outcomeCellId(categories[r]!, OUTCOME_COUNT_IDS[c]!),
    row: (r: number) => outcomeRowId(categories[r]!),
    column: (c: number) => countId(OUTCOME_COUNT_IDS[c]!, W),
    grand: countId('C1', W),
  }
  if (categories.length > 0) {
    plan.table('outcomes', outcomeRaw, outcomeIds, {
      file: 'outcomes',
      notCapturedColumns: OUTCOME_COUNT_IDS.flatMap((id, c) => (captured.has(id) ? [] : [c])),
    })
  }

  // --- Flows: material by channel -------------------------------------------
  const exchanges = exchanged(W)
  if (exchanges.some((i) => i.handover === null)) throw new Error('A handed-over item has no channel')
  const flowRaw = MATERIAL_TYPES.map((m) =>
    EXCHANGE_CHANNELS.map((ch) => exchanges.filter((i) => (i.material ?? 'other') === m && i.handover?.channel === ch).length),
  )
  plan.table('flows', flowRaw, {
    cell: (r, c) => `flows:${MATERIAL_TYPES[r]}:${EXCHANGE_CHANNELS[c]}`,
    row: (r) => `flows:${MATERIAL_TYPES[r]}`,
    column: (c) => channelId(EXCHANGE_CHANNELS[c]!),
    grand: handedOverId(W),
  }, { file: 'flows' })
  // Lines that a reader can assume from the meanings: C3 is the p2p channel,
  // C8 the other channels. They are added when they hold for this week.
  plan.line('p2p is C3', [channelId('p2p')], countId('C3', W), { optional: true })
  plan.line('partner channels are C8', ['b2c', 'b2b', 'recycling_point'].map(channelId), countId('C8', W), { optional: true })

  // --- Category groups (contract 1.4, review 5 BLK-A) -----------------------
  // The category of an item can fix its material, so the outcomes and flows
  // tables are linked. The groups come from the data of the week (no map is
  // assumed, D-39): each connected part of the category and material pairs
  // of the handed-over items. Each link is two lines with one sum that is
  // published nowhere. The groups are published (flows.json), so the web
  // guard and the audit of a later week have the same lines.
  const groups = categoryGroups(
    exchanges.map((i) => ({
      category: i.category ?? NOT_KNOWN_CATEGORY,
      material: i.material ?? 'other',
      channel: i.handover!.channel,
      outcome: i.outcome as 'C3' | 'C8',
    })),
  )
  groups.forEach((g, index) => {
    for (const link of g.links) {
      const sides = groupLinkSides(g, link)
      const sum = groupSumId(index, link)
      plan.figure(sum, sides.categories.reduce((a, id) => a + plan.get(id).raw, 0), { virtual: true })
      plan.line(`group ${index} ${link}: categories`, sides.categories, sum)
      plan.line(`group ${index} ${link}: materials`, sides.materials, sum)
    }
  })

  // --- Partners ---------------------------------------------------------------
  const partnerChannelsRaw = PARTNER_CHANNELS.reduce((a, ch) => a + exchanges.filter((i) => i.handover?.channel === ch).length, 0)
  plan.figure('flows:b2c+b2b', partnerChannelsRaw, { virtual: true })
  plan.line('b2c + b2b', PARTNER_CHANNELS.map(channelId), 'flows:b2c+b2b')
  const partnerIds = council.partners.map((p) => partnerId(p.label))
  const partnerRaw = council.partners.map(
    (p) => exchanges.filter((i) => i.handover?.partner_org_id === p.partner_org_id && (PARTNER_CHANNELS as readonly string[]).includes(i.handover.channel)).length,
  )
  plan.list('partners', partnerIds, partnerRaw, 'flows:b2c+b2b', { files: ['leaderboard'], optional: true })
  // Whether or not every b2c and b2b handover has a configured partner, the partners handed over b2c + b2b or less.
  if (partnerIds.length > 0) plan.line('partners <= b2c + b2b', partnerIds, 'flows:b2c+b2b', { relation: 'le' })

  // --- Zones ------------------------------------------------------------------
  const zoneCodes = [...council.zones.map((z) => z.zone_code), UNKNOWN_ZONE]
  const zoneRaw: Record<ZoneMeasure, number[]> = {
    listed: zoneCodes.map((z) => cohort.filter((i) => zoneOf(i.zone_code) === z).length),
    handed_over: zoneCodes.map((z) => exchanges.filter((i) => zoneOf(i.zone_code) === z).length),
    flytipping_reports: zoneCodes.map((z) => reportsOf(W).filter((e) => zoneOf(e.zone_code) === z).length),
    recycling_point_use: zoneCodes.map((z) => exchanges.filter((i) => zoneOf(i.zone_code) === z && i.handover?.channel === 'recycling_point').length),
  }
  const zoneTotals: Record<ZoneMeasure, string> = {
    listed: countId('C1', W),
    handed_over: handedOverId(W),
    flytipping_reports: flytippingId(W),
    recycling_point_use: channelId('recycling_point'),
  }
  for (const m of ZONE_MEASURES) {
    const files = ['zones', ...(m === 'flytipping_reports' ? ['flytipping'] : []), ...(m === 'listed' || m === 'handed_over' ? ['leaderboard'] : [])]
    plan.list(`zones ${m}`, zoneCodes.map((z) => zoneId(m, z)), zoneRaw[m], zoneTotals[m], { files })
  }
  // Subsets by the ward of the listing (dictionary, review 4 BLK-1): in each
  // ward, handed over <= listed and recycling point use <= handed over.
  for (const code of zoneCodes) {
    for (const [part, total] of ZONE_SUBSETS) plan.line(`ward ${code}: ${part} <= ${total}`, [zoneId(part, code)], zoneId(total, code), { relation: 'le' })
  }

  // --- Earlier revisions of this week (revision rule) -----------------------
  for (const earlier of history.revisions) {
    const rev = earlier['manifest.json'].revision
    for (const { id, cell: was } of publishedFigures(earlier)) {
      if (id === null || (weekOfId(id) !== null && weekOfId(id) !== W)) continue
      // A figure that this build does not have (a category with no items now) is not published.
      if (!plan.has(id)) continue
      const f = plan.get(id)
      if (f.notCaptured || f.virtual) continue
      if (was.state === 'suppressed' || was.state === 'partial_total') {
        if (f.raw === 0) throw new SuppressionError(`An earlier revision (${rev}) hid ${id}, and it is zero now: a zero is never hidden`)
        if (!f.forced) plan.forceHide(id)
        if (was.state === 'suppressed' || f.raw >= was.at_least) plan.prior(id, was)
      } else if (was.state === 'value' || was.state === 'zero') {
        plan.prior(id, was)
      }
    }
  }

  // --- Suppression to a fixed point (throws when it cannot) -----------------
  const result: ProtectResult = plan.protect()
  const c = (id: string): Cell => result.cell(id)

  // --- Files --------------------------------------------------------------------
  const countCells = (w: string) => Object.fromEntries(COUNT_IDS.map((id) => [id, c(countId(id, w))])) as Record<CountId, Cell>
  const counted = countCells(W)
  const handedOver = c(handedOverId(W))
  const overview: Overview = {
    counts: counted,
    previous_week: countCells(previous),
    rates: {
      pass: rate(counted.C2, counted.C1),
      peer_handover: rate(counted.C3, counted.C1),
      overall_handover: rate(handedOver, counted.C1),
    },
  }

  const outcomeRow = (category: string, listed: Cell, at: (id: (typeof OUTCOME_COUNT_IDS)[number]) => Cell) => ({
    category,
    listed,
    outcomes: Object.fromEntries(OUTCOME_COUNT_IDS.map((id) => [id, at(id)])) as Outcomes['total']['outcomes'],
  })
  const outcomes: Outcomes = {
    rows: categories.map((category, r) =>
      outcomeRow(category, c(outcomeIds.row(r)), (id) => c(outcomeIds.cell(r, OUTCOME_COUNT_IDS.indexOf(id)))),
    ),
    total: outcomeRow('All categories', counted.C1, (id) => counted[id]),
  }

  const funnel: Funnel = { stages: FUNNEL_STAGES.map((id) => ({ count_id: id, cell: counted[id] })) }

  const flows: Flows = {
    by_channel: EXCHANGE_CHANNELS.map((channel) => ({ channel, exchanges: c(channelId(channel)) })),
    by_material: MATERIAL_TYPES.map((material) => ({
      material,
      by_channel: Object.fromEntries(EXCHANGE_CHANNELS.map((ch) => [ch, c(`flows:${material}:${ch}`)])) as Flows['by_material'][number]['by_channel'],
      total: c(`flows:${material}`),
    })),
    frequency: weeks.map((week_start) => ({ week_start, exchanges: c(handedOverId(week_start)) })),
    category_groups: groups,
  }

  const measuresOf = (code: string) => Object.fromEntries(ZONE_MEASURES.map((m) => [m, c(zoneId(m, code))])) as Record<ZoneMeasure, Cell>
  const zones: Zones = {
    layer: 'ward',
    boundary_version: options.boundaryVersion,
    zones: council.zones.map((z) => ({ zone_code: z.zone_code, name: z.name, measures: measuresOf(z.zone_code) })),
    unknown_area: measuresOf(UNKNOWN_ZONE),
  }

  const flytipping: FlyTipping = {
    reports_by_zone: council.zones.map((z) => ({ zone_code: z.zone_code, name: z.name, reports: c(zoneId('flytipping_reports', z.zone_code)) })),
    trend: weeks.map((week_start) => ({ week_start, reports: c(flytippingId(week_start)) })),
    clearance: null,
  }

  const chain: Chain = {
    stages: [
      { id: 'offered', label: 'Offered for reuse', cell: counted.C1, source: 'trucycle' },
      { id: 'reused_or_recycled', label: 'Reused or recycled via the app', cell: handedOver, source: 'trucycle' },
      { id: 'flytipping_reports', label: 'Fly-tipping reports', cell: c(flytippingId(W)), source: 'trucycle' },
    ],
    patterns: [],
  }

  // Ranked from published figures only. Rows with a published rate first,
  // best rate first, then more published listings, then ward order.
  const zoneRanks: RankRow[] = zones.zones
    .map((z, order) => {
      const { listed, handed_over } = z.measures
      return { label: z.name, measures: { listed, handed_over }, handover_rate: rate(handed_over, listed), order }
    })
    .sort((a, b) => {
      const hasRate = (r: Rate) => (r.percent === null ? 0 : 1)
      return (
        hasRate(b.handover_rate) - hasRate(a.handover_rate) ||
        (b.handover_rate.percent ?? 0) - (a.handover_rate.percent ?? 0) ||
        shown(b.measures.listed) - shown(a.measures.listed) ||
        a.order - b.order
      )
    })
    .map(({ label, measures, handover_rate }, i) => ({ rank: i + 1, label, measures, handover_rate }))
  // A partner has no listed count, so no rate: ranked by published handovers.
  const partnerRanks: RankRow[] = council.partners
    .map((p, order) => ({ label: p.label, handed: c(partnerIds[order]!), order }))
    .sort((a, b) => shown(b.handed) - shown(a.handed) || a.order - b.order)
    .map(({ label, handed }, i) => ({
      rank: i + 1,
      label,
      measures: { listed: cell.noFigure(), handed_over: handed },
      handover_rate: rate(handed, cell.noFigure()),
    }))
  const leaderboard: Leaderboard = {
    council_position: councilPosition(overview.rates.overall_handover.percent, options.peerRates ?? [], options.councils.length),
    zones: zoneRanks,
    partners: partnerRanks,
    accounts: { enabled: false, rows: null },
  }

  const operations: Operations = {
    builder_run: {
      started_at: options.startedAt ?? options.publishedAt,
      finished_at: options.finishedAt ?? options.publishedAt,
      events_read: own.length,
      events_rejected: rejected.length,
      sum_rule_passed: sumRulePassed,
    },
    // The isolation tests are run by the Worker silo, not by the builder.
    isolation_tests: [],
  }

  const manifest: Manifest = {
    contract_version: CONTRACT_VERSION,
    council: { id: council.id, name: council.name },
    snapshot_id: snapshotId(W, options.revision),
    week_start: W,
    cutoff_at: options.cutoffAt,
    published_at: options.publishedAt,
    next_snapshot_at: options.nextSnapshotAt,
    method_version: options.methodVersion,
    boundary_version: options.boundaryVersion,
    suppression_k: k,
    // True for every snapshot until the owner opens Gate B.
    synthetic: true,
    revision: options.revision,
    ...(options.revisionNote ? { revision_note: options.revisionNote } : {}),
    files: [...SNAPSHOT_FILES],
  }

  const files: SnapshotFiles = {
    'manifest.json': manifest,
    'overview.json': overview,
    'outcomes.json': outcomes,
    'funnel.json': funnel,
    'flows.json': flows,
    'zones.json': zones,
    'flytipping.json': flytipping,
    'chain.json': chain,
    'leaderboard.json': leaderboard,
    'council-data.json': { uploads: [], comparisons: [] },
    'exports.json': { history: [] },
    'operations.json': operations,
  }
  assertEveryFigureAudited(files, plan, c)
  assertPublishable(files, k, council, options.councils)
  // Review 6 m-1: the lines a reader gets from the files, including the group
  // lines, are checked before the snapshot is returned. A build that leaves
  // the group lines out fails closed here.
  const givenAway = auditLines(publishedLines(files), k)
  if (givenAway.length > 0) {
    throw new Error(`Snapshot of ${W}: a published line gives away ${givenAway.map((f) => f.id).join(', ')}`)
  }
  return {
    files,
    report: {
      extraHidden: result.extraHidden,
      helperHidden: result.helperHidden,
      forcedHidden: result.forcedHidden,
      eventsRead: own.length,
      eventsRejected: rejected.length,
      planLines: plan.ownLines(),
    },
  }
}

/** Fail closed: the history is of this council, of earlier weeks, and of this week for revisions. */
function checkHistory(history: History, councilId: string, week: string): void {
  for (const [e, files] of Object.entries(history.weeks)) {
    const m = files['manifest.json']
    if (m.council.id !== councilId || m.week_start !== e || !(e < week)) throw new RangeError(`History: the snapshot given for ${e} is not an earlier week of this council`)
  }
  for (const files of history.revisions) {
    const m = files['manifest.json']
    if (m.council.id !== councilId || m.week_start !== week) throw new RangeError('History: a revision given is not of this council and week')
  }
}

/** The cells of the figures of a snapshot's own week, by figure id. */
function ownWeekCells(files: SnapshotFiles): Map<string, Cell> {
  const week = files['manifest.json'].week_start
  const out = new Map<string, Cell>()
  for (const [id, c] of figureCells(files)) if (weekOfId(id) === week) out.set(id, c)
  return out
}

/** Gives every id of a line of week `week` its week tag, so it cannot meet a figure of another week. */
function tagLine(line: Line, week: string): Line {
  const tag = (id: string) => (weekOfId(id) === null ? `${id}@${week}` : id)
  return {
    ...line,
    name: `snapshot of ${week}: ${line.name}`,
    partIds: (line.partIds ?? []).map((id) => tag(id ?? '')),
    totalId: tag(line.totalId ?? ''),
  }
}

/**
 * One cell for each figure id of a published snapshot. Throws when a figure
 * is in two places with two cells (a broken file: fail closed).
 */
export function figureCells(files: SnapshotFiles): Map<string, Cell> {
  const out = new Map<string, Cell>()
  for (const { where, id, cell: c } of publishedFigures(files)) {
    if (id === null) continue
    const before = out.get(id)
    if (before && JSON.stringify(before) !== JSON.stringify(c)) throw new Error(`Snapshot: ${where} shows a figure with two cells`)
    out.set(id, c)
  }
  return out
}

/**
 * The lines of the own week of a published snapshot, with the figure ids of
 * the builder and the published cells: the lines that are not optional (the
 * outcomes, the handed-over figure, the outcomes and flows tables, the
 * wards of each measure).
 */
export function publishedLines(files: SnapshotFiles): Line[] {
  const W = files['manifest.json'].week_start
  const cells = figureCells(files)
  const get = (id: string): Cell => {
    const c = cells.get(id)
    if (!c) throw new Error(`Snapshot of ${W}: no figure ${id}`)
    return c
  }
  const line = (name: string, parts: readonly string[], total: string, relation: Line['relation'] = 'eq'): Line => ({
    name,
    parts: parts.map(get),
    partIds: [...parts],
    total: get(total),
    totalId: total,
    relation,
  })
  const lines: Line[] = [
    line(`outcomes of ${W}`, OUTCOME_COUNT_IDS.map((id) => countId(id, W)), countId('C1', W)),
    line(`C3 + C8 of ${W}`, [countId('C3', W), countId('C8', W)], handedOverId(W)),
    ...STAGE_COUNT_IDS.map((id) => line(`${id} <= C1 of ${W}`, [countId(id, W)], countId('C1', W), 'le')),
  ]
  const categories = files['outcomes.json'].rows.map((r) => r.category)
  if (categories.length > 0) {
    for (const cat of categories) lines.push(line(`outcomes row ${cat}`, OUTCOME_COUNT_IDS.map((id) => outcomeCellId(cat, id)), outcomeRowId(cat)))
    for (const id of OUTCOME_COUNT_IDS) lines.push(line(`outcomes column ${id}`, categories.map((cat) => outcomeCellId(cat, id)), countId(id, W)))
    lines.push(line('outcomes row totals', categories.map(outcomeRowId), countId('C1', W)))
  }
  const materials = files['flows.json'].by_material.map((m) => m.material)
  for (const m of materials) lines.push(line(`flows row ${m}`, EXCHANGE_CHANNELS.map((ch) => `flows:${m}:${ch}`), `flows:${m}`))
  for (const ch of EXCHANGE_CHANNELS) lines.push(line(`flows column ${ch}`, materials.map((m) => `flows:${m}:${ch}`), channelId(ch)))
  lines.push(line('flows row totals', materials.map((m) => `flows:${m}`), handedOverId(W)))
  lines.push(line('flows column totals', EXCHANGE_CHANNELS.map(channelId), handedOverId(W)))
  const codes = [...files['zones.json'].zones.map((z) => z.zone_code), UNKNOWN_ZONE]
  const totals: Record<ZoneMeasure, string> = {
    listed: countId('C1', W),
    handed_over: handedOverId(W),
    flytipping_reports: flytippingId(W),
    recycling_point_use: channelId('recycling_point'),
  }
  for (const m of ZONE_MEASURES) lines.push(line(`zones ${m}`, codes.map((code) => zoneId(m, code)), totals[m]))
  for (const code of codes) {
    for (const [part, total] of ZONE_SUBSETS) lines.push(line(`ward ${code}: ${part} <= ${total}`, [zoneId(part, code)], zoneId(total, code), 'le'))
  }
  // A four-week comparison (contract 1.3) is the sum of the figure of each of
  // the four weeks. A week that no file publishes is an unknown figure.
  for (const c of files['council-data.json'].comparisons) {
    if (c.figure === undefined || !c.figure.endsWith('_4_weeks')) continue
    const base = c.figure.replace(/_4_weeks$/, '') as WeeklyFigure
    const parts = fourWeeksTo(W).map((week) => weeklyFigureId[base](week))
    const total = comparisonFigureId(c.figure, W)
    lines.push({
      name: `four weeks ${base}`,
      parts: parts.map((id) => cells.get(id) ?? cell.noFigure()),
      partIds: parts,
      total: get(total),
      totalId: total,
      relation: 'eq',
    })
  }
  // Contract 1.4: the links of each category group, against a sum that is published nowhere.
  ;(files['flows.json'].category_groups ?? []).forEach((g, index) => {
    for (const link of g.links) {
      const sides = groupLinkSides(g, link)
      const sum = groupSumId(index, link)
      for (const side of ['categories', 'materials'] as const) {
        lines.push({ name: `group ${index} ${link}: ${side}`, parts: sides[side].map(get), partIds: sides[side], total: cell.noFigure(), totalId: sum, relation: 'eq' })
      }
    }
  })
  // The partners against b2c + b2b, a sum that is published nowhere.
  const partners = files['leaderboard.json'].partners.map((p) => partnerId(p.label))
  if (partners.length > 0) {
    const sum = { id: 'flows:b2c+b2b', cell: cell.noFigure() }
    lines.push({ name: 'b2c + b2b', parts: PARTNER_CHANNELS.map((ch) => get(channelId(ch))), partIds: PARTNER_CHANNELS.map(channelId), total: sum.cell, totalId: sum.id })
    lines.push({ ...line('partners <= b2c + b2b', partners, partners[0]!, 'le'), total: sum.cell, totalId: sum.id })
  }
  return lines
}

/**
 * The figure id of every published cell, by its place in the files. A cell
 * that is no figure (a partner has no listed count) has the id null. The ids
 * of the snapshot's own week are the ids of the builder; a figure of another
 * week has the week in its id.
 */
export function publishedFigures(files: SnapshotFiles): { where: string; id: string | null; cell: Cell }[] {
  const out: { where: string; id: string | null; cell: Cell }[] = []
  const put = (where: string, id: string | null, value: Cell) => out.push({ where, id, cell: value })
  const W = files['manifest.json'].week_start
  const o = files['overview.json']
  for (const id of COUNT_IDS) put(`overview.counts.${id}`, countId(id, W), o.counts[id])
  if (o.previous_week) for (const id of COUNT_IDS) put(`overview.previous_week.${id}`, countId(id, addDays(W, -7)), o.previous_week[id])
  const rates: [keyof Overview['rates'], string, string][] = [
    ['pass', countId('C2', W), countId('C1', W)],
    ['peer_handover', countId('C3', W), countId('C1', W)],
    ['overall_handover', handedOverId(W), countId('C1', W)],
  ]
  for (const [name, num, den] of rates) {
    put(`overview.rates.${name}.numerator`, num, o.rates[name].numerator)
    put(`overview.rates.${name}.denominator`, den, o.rates[name].denominator)
  }
  const out_ = files['outcomes.json']
  out_.rows.forEach((row, r) => {
    put(`outcomes.rows.${r}.listed`, outcomeRowId(row.category), row.listed)
    for (const id of OUTCOME_COUNT_IDS) put(`outcomes.rows.${r}.${id}`, outcomeCellId(row.category, id), row.outcomes[id])
  })
  put('outcomes.total.listed', countId('C1', W), out_.total.listed)
  for (const id of OUTCOME_COUNT_IDS) put(`outcomes.total.${id}`, countId(id, W), out_.total.outcomes[id])
  files['funnel.json'].stages.forEach((s) => put(`funnel.${s.count_id}`, countId(s.count_id, W), s.cell))
  const flows = files['flows.json']
  flows.by_channel.forEach((ch) => put(`flows.by_channel.${ch.channel}`, channelId(ch.channel), ch.exchanges))
  flows.by_material.forEach((m) => {
    for (const ch of EXCHANGE_CHANNELS) put(`flows.${m.material}.${ch}`, `flows:${m.material}:${ch}`, m.by_channel[ch])
    put(`flows.${m.material}.total`, `flows:${m.material}`, m.total)
  })
  flows.frequency.forEach((f) => put(`flows.frequency.${f.week_start}`, handedOverId(f.week_start), f.exchanges))
  const zones = files['zones.json']
  zones.zones.forEach((z) => ZONE_MEASURES.forEach((m) => put(`zones.${z.zone_code}.${m}`, zoneId(m, z.zone_code), z.measures[m])))
  ZONE_MEASURES.forEach((m) => put(`zones.unknown.${m}`, zoneId(m, UNKNOWN_ZONE), zones.unknown_area[m]))
  const ft = files['flytipping.json']
  ft.reports_by_zone.forEach((z) => put(`flytipping.${z.zone_code}`, zoneId('flytipping_reports', z.zone_code), z.reports))
  ft.trend.forEach((t) => put(`flytipping.trend.${t.week_start}`, flytippingId(t.week_start), t.reports))
  const chainIds: Record<string, string> = { offered: countId('C1', W), reused_or_recycled: handedOverId(W), flytipping_reports: flytippingId(W) }
  files['chain.json'].stages.forEach((s) => put(`chain.${s.id}`, chainIds[s.id] ?? `unknown chain stage ${s.id}`, s.cell))
  const lb = files['leaderboard.json']
  const zoneByName = new Map(zones.zones.map((z) => [z.name, z.zone_code]))
  lb.zones.forEach((row) => {
    const code = zoneByName.get(row.label) ?? `unknown zone ${row.label}`
    put(`leaderboard.${code}.listed`, zoneId('listed', code), row.measures.listed)
    put(`leaderboard.${code}.handed_over`, zoneId('handed_over', code), row.measures.handed_over)
    put(`leaderboard.${code}.rate.numerator`, zoneId('handed_over', code), row.handover_rate.numerator)
    put(`leaderboard.${code}.rate.denominator`, zoneId('listed', code), row.handover_rate.denominator)
  })
  lb.partners.forEach((row) => {
    const id = partnerId(row.label)
    put(`leaderboard.partner.${row.label}.handed_over`, id, row.measures.handed_over)
    put(`leaderboard.partner.${row.label}.rate.numerator`, id, row.handover_rate.numerator)
    put(`leaderboard.partner.${row.label}.listed`, null, row.measures.listed)
    put(`leaderboard.partner.${row.label}.rate.denominator`, null, row.handover_rate.denominator)
  })
  // Review 4 minor 2: the TruCycle cell of a comparison has the id of its figure (contract 1.3).
  files['council-data.json'].comparisons.forEach((c, i) => {
    const where = `council-data.comparisons.${i}.trucycle`
    if (c.figure === undefined && c.trucycle.state === 'no_figure') return put(where, null, c.trucycle)
    if (!(COMPARISON_FIGURES as readonly unknown[]).includes(c.figure)) throw new Error(`Snapshot: ${where} has no known figure id`)
    put(where, comparisonFigureId(c.figure!, W), c.trucycle)
  })
  return out
}

/**
 * Fail closed: every published cell is a figure of the plan, with the cell
 * that the audit saw. So every exact figure of every file (rates, chain,
 * frequency, trend, leaderboard) is in the cross-file audit under its id.
 */
function assertEveryFigureAudited(files: SnapshotFiles, plan: SuppressionPlan, c: (id: string) => Cell): void {
  const mapped = publishedFigures(files)
  for (const { where, id, cell: published } of mapped) {
    if (id === null) {
      if (published.state !== 'no_figure') throw new Error(`Audit: ${where} is not a figure but has a count`)
      continue
    }
    if (!plan.has(id)) throw new Error(`Audit: ${where} is not in the suppression plan`)
    if (JSON.stringify(published) !== JSON.stringify(c(id))) throw new Error(`Audit: ${where} is not the audited cell`)
  }
  if (mapped.length !== countCells(files)) throw new Error('Audit: a published cell has no figure id')
}

function countCells(value: unknown): number {
  if (Array.isArray(value)) return value.reduce((a: number, v) => a + countCells(v), 0)
  if (typeof value === 'object' && value !== null) {
    if (typeof (value as { state?: unknown }).state === 'string') return 1
    return Object.values(value).reduce((a: number, v) => a + countCells(v), 0)
  }
  return 0
}

/**
 * Fail closed: a last check of what leaves the builder. Every value is a
 * whole number of k or more; every partial_total shows k or more (review 4
 * SF-4); no id of another council.
 */
export function assertPublishable(files: SnapshotFiles, k: number, council: CouncilConfig, councils: readonly CouncilConfig[]): void {
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(walk)
    else if (typeof value === 'object' && value !== null) {
      const v = value as { state?: unknown; value?: unknown; at_least?: unknown }
      if (v.state === 'value' && !(Number.isInteger(v.value) && (v.value as number) >= k)) throw new Error('A value below k would be published')
      if (v.state === 'partial_total' && !(Number.isInteger(v.at_least) && (v.at_least as number) >= k)) {
        throw new Error('A partial_total below k would be published')
      }
      Object.values(value).forEach(walk)
    }
  }
  walk(files)
  const text = JSON.stringify(files)
  const ownCodes = new Set([council.id, ...council.zones.map((z) => z.zone_code), ...council.partners.map((p) => p.partner_org_id)])
  for (const other of councils) {
    if (other.id === council.id) continue
    const codes = [other.id, ...other.zones.map((z) => z.zone_code), ...other.partners.map((p) => p.partner_org_id)]
    for (const code of codes.filter((c) => !ownCodes.has(c))) if (text.includes(`"${code}"`)) throw new Error('Isolation: an id of another council would be published')
  }
}

