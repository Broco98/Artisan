import { useSyncExternalStore } from 'react'

const THEME_MEMORY = 'artisan-theme'
const darkDevice = window.matchMedia('(prefers-color-scheme: dark)')
const root = document.documentElement

export type Theme = 'light' | 'dark'

function remembered(): Theme | null {
  try {
    const value = window.localStorage.getItem(THEME_MEMORY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

function currentTheme(): Theme {
  return remembered() ?? (darkDevice.matches ? 'dark' : 'light')
}

function applyTheme() {
  root.dataset.theme = currentTheme()
}

function remember(theme: Theme) {
  try {
    window.localStorage.setItem(THEME_MEMORY, theme)
  } catch {
    return
  }
}

export function followTheme() {
  applyTheme()
  darkDevice.addEventListener('change', applyTheme)
  window.addEventListener('storage', applyTheme)
}

function subscribe(changed: () => void) {
  const observer = new MutationObserver(changed)
  observer.observe(root, { attributeFilter: ['data-theme'] })
  return () => observer.disconnect()
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, () => (root.dataset.theme === 'dark' ? 'dark' : 'light'))
  return {
    theme,
    flip() {
      const next = theme === 'dark' ? 'light' : 'dark'
      remember(next)
      root.dataset.theme = next
    },
  }
}
