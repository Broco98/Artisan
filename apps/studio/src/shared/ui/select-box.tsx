import { ChevronDown } from 'lucide-react'
import type { ComponentProps } from 'react'
import './window.css'

export function SelectBox(props: ComponentProps<'select'>) {
  return (
    <div className="pick">
      <select {...props} />
      <ChevronDown />
    </div>
  )
}
