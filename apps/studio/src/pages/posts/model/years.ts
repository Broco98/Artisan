import type { PostSummary } from '@/shared/api'

export interface DatedPost {
  post: PostSummary
  month: number
  day: number
  startsMonth: boolean
  startsDay: boolean
}

export function inYears(posts: PostSummary[]): { year: number; posts: DatedPost[] }[] {
  const years: { year: number; posts: DatedPost[] }[] = []
  for (const post of posts) {
    const date = new Date(post.created_at)
    const [year, month, day] = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    if (years.at(-1)?.year !== year) years.push({ year, posts: [] })
    const group = years[years.length - 1].posts
    const before = group.at(-1)
    const startsMonth = before?.month !== month
    group.push({ post, month, day, startsMonth, startsDay: startsMonth || before?.day !== day })
  }
  return years
}
