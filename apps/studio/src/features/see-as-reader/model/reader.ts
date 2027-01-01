import { createContext, useContext, useEffect } from 'react'

export interface ReaderPage {
  key: string
  path?: string
  html?: string
  address?: string
  visited?: boolean
}

export type PostSight = ReaderPage | 'preparing' | 'unavailable'

export type Asked = 'blog' | 'post'

export interface Reader {
  asked: Asked | null
  postSight: PostSight | null
  wordsPlace: HTMLElement | null
  open: (asked: Asked) => void
  close: () => void
  setPostSight: (sight: PostSight | null) => void
}

export const ReaderContext = createContext<Reader>({
  asked: null,
  postSight: null,
  wordsPlace: null,
  open: () => {},
  close: () => {},
  setPostSight: () => {},
})

export const useReader = () => useContext(ReaderContext)

export const isPage = (sight: PostSight | null): sight is ReaderPage => typeof sight === 'object' && sight !== null

export function usePostSight(sight: PostSight) {
  const { setPostSight } = useReader()
  const { key, address } = isPage(sight) ? sight : { key: sight }
  useEffect(() => setPostSight(sight), [setPostSight, key, address])
  useEffect(() => () => setPostSight(null), [setPostSight])
}
