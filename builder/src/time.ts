/**
 * Time rules of the builder. No clock and no locale data: every time comes
 * from the input or the options.
 */

const DAY_MS = 86_400_000
const ISO_UTC = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d{1,3})?Z$/

/** True for an ISO 8601 UTC time such as `2026-11-30T10:00:00Z` that is a real time. */
export function isIsoUtc(text: unknown): text is string {
  if (typeof text !== 'string') return false
  const m = ISO_UTC.exec(text)
  if (!m) return false
  const ms = Date.parse(text)
  if (Number.isNaN(ms)) return false
  // A real calendar time: the parts read back the same.
  return new Date(ms).toISOString().slice(0, 19) === text.slice(0, 19)
}

/** The ms of a UTC time. `validateEvents` checks the calendar; this is the fast check. */
export function parseTime(text: string): number {
  const ms = typeof text === 'string' && ISO_UTC.test(text) ? Date.parse(text) : Number.NaN
  if (Number.isNaN(ms)) throw new RangeError(`Bad UTC time: ${JSON.stringify(text)}`)
  return ms
}

/** 01:00 UTC on the last Sunday of a month (month 0 is January). */
function lastSundayAt1am(year: number, month: number): number {
  const lastDay = new Date(Date.UTC(year, month + 1, 0))
  return Date.UTC(year, month, lastDay.getUTCDate() - lastDay.getUTCDay(), 1)
}

/**
 * The UK offset from UTC in ms: one hour in summer time, else 0. Summer time
 * runs from 01:00 UTC on the last Sunday of March to 01:00 UTC on the last
 * Sunday of October.
 */
function ukOffsetMs(ms: number): number {
  const year = new Date(ms).getUTCFullYear()
  return ms >= lastSundayAt1am(year, 2) && ms < lastSundayAt1am(year, 9) ? 3_600_000 : 0
}

/** The Monday (Europe/London, 00:00) of the week of a UTC time, as a date. */
export function ukWeekStart(time: string): string {
  return ukWeekStartMs(parseTime(time))
}

export function ukWeekStartMs(ms: number): string {
  const local = ms + ukOffsetMs(ms)
  const dayStart = Math.floor(local / DAY_MS) * DAY_MS
  const daysSinceMonday = (new Date(dayStart).getUTCDay() + 6) % 7
  return new Date(dayStart - daysSinceMonday * DAY_MS).toISOString().slice(0, 10)
}

/** A date plus a number of days, as a date. */
export function addDays(date: string, days: number): string {
  const ms = Date.parse(`${date}T00:00:00Z`)
  if (Number.isNaN(ms)) throw new RangeError(`Bad date: ${date}`)
  return new Date(ms + days * DAY_MS).toISOString().slice(0, 10)
}

/** Monday (or any day) 00:00 Europe/London of a date, as a UTC time. */
export function ukMidnightUtc(date: string): string {
  const ms = Date.parse(`${date}T00:00:00Z`)
  if (Number.isNaN(ms)) throw new RangeError(`Bad date: ${date}`)
  // An hour before midnight UTC is on the same side of a clock change.
  return new Date(ms - ukOffsetMs(ms - 3_600_000)).toISOString().replace('.000Z', 'Z')
}
