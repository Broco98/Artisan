import { createContext, useContext, useEffect } from 'react'

export interface ReaderView {
  key: string
  path?: string
  page?: string
  place?: string
}

export type Sight = ReaderView | 'preparing' | null

export interface Reader {
  on: boolean
  shown: boolean
  sight: Sight
  onPhone: boolean
  turn: (on: boolean) => void
  setOnPhone: (onPhone: boolean) => void
  look: (sight: Sight) => void
}

export const ReaderContext = createContext<Reader>({
  on: false,
  shown: false,
  sight: null,
  onPhone: false,
  turn: () => {},
  setOnPhone: () => {},
  look: () => {},
})

export const useReader = () => useContext(ReaderContext)

export const isView = (sight: Sight): sight is ReaderView => sight !== null && sight !== 'preparing'

export function useReaderView(sight: Sight) {
  const { look } = useReader()
  const key = isView(sight) ? sight.key : sight
  useEffect(() => look(sight), [look, key])
  useEffect(() => () => look(null), [look])
}
