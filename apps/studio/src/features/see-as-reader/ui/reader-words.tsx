import { Eye } from 'lucide-react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useReader } from '../model/reader'

export function ReaderWords({ words, children }: { words: string; children?: ReactNode }) {
  const { wordsPlace } = useReader()
  if (!wordsPlace) return null
  return createPortal(
    <>
      <Words>{words}</Words>
      {children}
    </>,
    wordsPlace,
  )
}

export function Words({ children }: { children: string }) {
  return (
    <p role="status">
      <Eye />
      <span>{children}</span>
    </p>
  )
}
