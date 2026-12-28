import type { ReactNode } from 'react'
import './window.css'

export interface Choice<Value> {
  value: Value
  name: string
  icon: ReactNode
}

export function Choices<Value>({
  label,
  choices,
  chosen,
  choose,
}: {
  label: string
  choices: Choice<Value>[]
  chosen: Value
  choose: (value: Value) => void
}) {
  return (
    <div className="layouts" role="group" aria-label={label}>
      {choices.map(({ value, name, icon }) => (
        <button key={name} type="button" aria-label={name} aria-pressed={value === chosen} onClick={() => choose(value)}>
          {icon}
        </button>
      ))}
    </div>
  )
}
