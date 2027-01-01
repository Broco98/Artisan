export type PathProblem = 'empty' | 'edge' | 'emptyPart' | 'dots' | 'spaces' | 'control' | 'tooLong'

const MAX_CHARS = 255
const CONTROL_OR_BROKEN = /[\p{Cc}\p{Cs}]/u
const SPACE_AROUND_PART = /(^|\/)\p{White_Space}|\p{White_Space}(\/|$)/u

export function pathProblem(path: string): PathProblem | null {
  if (path === '') return 'empty'
  if (path.startsWith('/') || path.endsWith('/')) return 'edge'
  const parts = path.split('/')
  if (parts.includes('')) return 'emptyPart'
  if (parts.includes('.') || parts.includes('..')) return 'dots'
  if (CONTROL_OR_BROKEN.test(path)) return 'control'
  if (SPACE_AROUND_PART.test(path)) return 'spaces'
  if ([...path].length > MAX_CHARS) return 'tooLong'
  return null
}
