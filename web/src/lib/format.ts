const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** A count with a thousands separator: 1574 becomes "1,574". */
export function formatCount(value: number): string {
  return value.toLocaleString('en-GB')
}

function month(index: number): string {
  return MONTHS[index] ?? ''
}

/**
 * The name of a listing week from its Monday (a date, "2026-11-30"):
 * "30 Nov to 6 Dec 2026". The week is a calendar week, so no time zone applies.
 */
export function formatWeek(weekStart: string, withYear = true): string {
  const start = new Date(`${weekStart}T00:00:00Z`)
  const end = new Date(start.getTime() + 6 * 86_400_000)
  const sameYear = start.getUTCFullYear() === end.getUTCFullYear()
  const sameMonth = sameYear && start.getUTCMonth() === end.getUTCMonth()
  const endText = `${end.getUTCDate()} ${month(end.getUTCMonth())}`
  if (!sameYear) {
    return `${start.getUTCDate()} ${month(start.getUTCMonth())} ${start.getUTCFullYear()} to ${endText} ${end.getUTCFullYear()}`
  }
  const startText = sameMonth ? `${start.getUTCDate()}` : `${start.getUTCDate()} ${month(start.getUTCMonth())}`
  return `${startText} to ${endText}${withYear ? ` ${end.getUTCFullYear()}` : ''}`
}

const UK_PARTS = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/London',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function ukParts(iso: string) {
  const parts = Object.fromEntries(UK_PARTS.formatToParts(new Date(iso)).map((p) => [p.type, p.value]))
  return {
    day: Number(parts.day),
    month: month(Number(parts.month) - 1),
    year: parts.year ?? '',
    time: `${parts.hour}:${parts.minute}`,
  }
}

/** A UTC time in UK time: "7 Dec 2026, 06:00". */
export function formatDateTime(iso: string): string {
  const p = ukParts(iso)
  return `${p.day} ${p.month} ${p.year}, ${p.time}`
}

/** The UK day of a UTC time: "14 Dec". */
export function formatDayMonth(iso: string): string {
  const p = ukParts(iso)
  return `${p.day} ${p.month}`
}
