export type ReaderPlace = { to: 'home' } | { to: 'posts' } | { to: 'category'; number: number } | { to: 'post'; number: number }

export function readerPlace(path: string): ReaderPlace | null {
  if (path === '/') return { to: 'home' }
  if (path === '/posts') return { to: 'posts' }
  const [, kind, number] = path.match(/^\/(posts|categories)\/([1-9]\d*)$/) ?? []
  if (!kind) return null
  return { to: kind === 'posts' ? 'post' : 'category', number: Number(number) }
}
