import { useEffect, useState } from 'react'

const SIDEBAR_MEMORY = 'artisan-workroom-sidebar'

function remembered(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_MEMORY) !== 'closed'
  } catch {
    return true
  }
}

function remember(open: boolean) {
  try {
    window.localStorage.setItem(SIDEBAR_MEMORY, open ? 'open' : 'closed')
  } catch {
    return
  }
}

export function useBeside() {
  const [open, setOpen] = useState(remembered)
  useEffect(() => {
    const changedElsewhere = (event: StorageEvent) => {
      if (event.key === SIDEBAR_MEMORY) setOpen(event.newValue !== 'closed')
    }
    window.addEventListener('storage', changedElsewhere)
    return () => window.removeEventListener('storage', changedElsewhere)
  }, [])
  return [
    open,
    (next: boolean) => {
      remember(next)
      setOpen(next)
    },
  ] as const
}
