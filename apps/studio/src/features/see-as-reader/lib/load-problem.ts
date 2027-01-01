import { ApiError } from '@/shared/api'

const SERVER_ERROR = 500

export function loadProblem({ contentDocument, contentWindow }: HTMLIFrameElement): Error | null {
  if (!contentDocument || !contentWindow) return new TypeError()
  const [navigation] = contentWindow.performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  const status = navigation?.responseStatus ?? 0
  return status >= SERVER_ERROR ? new ApiError('internal', status, '', null) : null
}
