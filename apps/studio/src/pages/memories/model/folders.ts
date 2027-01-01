import type { DrawerFileSummary } from '@/shared/api'

export interface Folder {
  path: string
  name: string
  folders: Folder[]
  files: DrawerFileSummary[]
}

export const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1)

export function intoFolders(files: DrawerFileSummary[]): Folder {
  const root: Folder = { path: '', name: '', folders: [], files: [] }
  const known = new Map([['', root]])
  function folderAt(path: string): Folder {
    const found = known.get(path)
    if (found) return found
    const made: Folder = { path, name: nameOf(path), folders: [], files: [] }
    known.set(path, made)
    folderAt(parentOf(path)).folders.push(made)
    return made
  }
  for (const file of files) folderAt(parentOf(file.path)).files.push(file)
  return root
}

function parentOf(path: string): string {
  return path.slice(0, Math.max(path.lastIndexOf('/'), 0))
}
