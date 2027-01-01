import { queryOptions } from '@tanstack/react-query'
import {
  api,
  type ApiOptions,
  type DrawerFile,
  type DrawerFileList,
  type MoveDrawerFileRequest,
  type SaveDrawerFileRequest,
} from '@/shared/api'

const memoriesKey = ['memories'] as const

function address(path: string): string {
  return '/api/memory/' + path.split('/').map(encodeURIComponent).join('/')
}

export const memoriesQuery = queryOptions({
  queryKey: [...memoriesKey, 'list'],
  queryFn: async () => (await api<DrawerFileList>('GET', '/api/memory')).files,
})

export function memoryQuery(path: string) {
  return queryOptions({
    queryKey: [...memoriesKey, 'one', path],
    queryFn: () => api<DrawerFile>('GET', address(path)),
    retry: false,
  })
}

export function createMemory(path: string): Promise<DrawerFile> {
  const empty: SaveDrawerFileRequest = { body: '' }
  return api<DrawerFile>('PUT', address(path), empty)
}

export function updateMemory(
  path: string,
  req: { body: string; version: number },
  options?: ApiOptions,
): Promise<DrawerFile> {
  return api<DrawerFile>('PUT', address(path), req satisfies SaveDrawerFileRequest, options)
}

export function moveMemory(path: string, req: MoveDrawerFileRequest): Promise<DrawerFile> {
  return api<DrawerFile>('POST', address(path) + '/move', req)
}
