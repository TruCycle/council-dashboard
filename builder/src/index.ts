/**
 * The weekly snapshot builder (silo KB). It turns reporting events into fixed
 * snapshot files, one folder per council. Only published cells leave it.
 */
export { validateEvents, type RejectedEvent, type ValidateOptions, type ValidationResult } from './validate'
export {
  cohortItems,
  countItems,
  emptyCounts,
  METHOD_V1_CAPTURED,
  reconcile,
  type ItemFacts,
  type RawCounts,
  type ReconcileOptions,
} from './reconcile'
export {
  buildSnapshot,
  buildSnapshotWithReport,
  councilPosition,
  rate,
  type BuildOptions,
  type BuildReport,
  type CouncilConfig,
  type History,
  type SnapshotFiles,
} from './build'
export { readHistory } from './history'
export {
  auditTable,
  protectTableAudited,
  SuppressionError,
  SuppressionPlan,
  type FigureOptions,
  type ProtectResult,
  type TableIds,
} from './suppress'
export { publishSnapshot, type PublishResult } from './publish'
export { buildAll, runWeek, type CouncilRunResult, type RunOptions } from './run'
export { addDays, isIsoUtc, ukMidnightUtc, ukWeekStart } from './time'
