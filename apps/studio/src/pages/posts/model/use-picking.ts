import { useState } from 'react'

interface Picking {
  scope: string
  on: boolean
  ids: ReadonlySet<string>
}

const nothing = (scope: string): Picking => ({ scope, on: false, ids: new Set() })

export function usePicking(scope: string) {
  const [kept, setKept] = useState(() => nothing(scope))
  const now = kept.scope === scope ? kept : nothing(scope)
  return {
    on: now.on || now.ids.size > 0,
    ids: now.ids,
    start: () => setKept({ ...now, on: true }),
    stop: () => setKept(nothing(scope)),
    keepOnly: (ids: string[]) => setKept({ ...now, ids: new Set(ids) }),
    flip(id: string) {
      const ids = new Set(now.ids)
      if (!ids.delete(id)) ids.add(id)
      setKept({ ...now, ids })
    },
  }
}
