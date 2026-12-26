import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useReader } from '../model/reader'
import './reader.css'

export function ReaderNote({ children }: { children: ReactNode }) {
  const { shown } = useReader()
  if (!shown) return null
  return createPortal(<aside className="reader-note">{children}</aside>, document.body)
}
