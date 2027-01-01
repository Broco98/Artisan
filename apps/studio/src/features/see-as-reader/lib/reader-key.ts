export const READER_SHORTCUT = /Mac|iPhone|iPad/.test(navigator.userAgent) ? '⌘ .' : 'Ctrl .'

export const isReaderKey = (event: KeyboardEvent) => event.key === '.' && (event.metaKey || event.ctrlKey)
