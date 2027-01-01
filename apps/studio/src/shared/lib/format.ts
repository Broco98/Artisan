const date = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long' })
const dayOfThisYear = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric' })
const dateTime = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })

export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso))
}

export function formatDate(iso: string): string {
  return date.format(new Date(iso))
}

export function formatListDate(iso: string, now: Date = new Date()): string {
  const day = new Date(iso)
  return (day.getFullYear() === now.getFullYear() ? dayOfThisYear : date).format(day)
}

const DAY_MS = 24 * 60 * 60 * 1000
const DAYS_IN_A_WEEK = 7
const nearDay = new Intl.RelativeTimeFormat('ko-KR', { numeric: 'auto' })
const daysAway = new Intl.RelativeTimeFormat('ko-KR', { numeric: 'always' })

function calendarDay(at: Date): number {
  return Date.UTC(at.getFullYear(), at.getMonth(), at.getDate()) / DAY_MS
}

export function formatDaysAgo(iso: string, now: Date = new Date()): string {
  const days = Math.max(0, calendarDay(now) - calendarDay(new Date(iso)))
  if (days >= DAYS_IN_A_WEEK) return formatListDate(iso, now)
  return (days < 2 ? nearDay : daysAway).format(-days, 'day')
}

export function formatDaysLeftWithinWeek(iso: string, now: Date = new Date()): string | null {
  const days = Math.max(0, calendarDay(new Date(iso)) - calendarDay(now))
  if (days > DAYS_IN_A_WEEK) return null
  return (days < 2 ? nearDay : daysAway).format(days, 'day')
}

export function deviceTimeTitle(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  return `${today} ${pad(now.getHours())}:${pad(now.getMinutes())}`
}
