import { useSyncExternalStore } from 'react'

function whenConnectionChanges(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

export function useOnline(): boolean {
  return useSyncExternalStore(whenConnectionChanges, () => navigator.onLine)
}
