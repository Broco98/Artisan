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

export function deviceTimeTitle(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  return `${today} ${pad(now.getHours())}:${pad(now.getMinutes())}`
}
