export function rememberFocus() {
  const element = document.activeElement
  if (!(element instanceof HTMLElement) || element === document.body) return
  const input = element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement ? element : null
  const start = input?.selectionStart
  const end = input?.selectionEnd
  const direction = input?.selectionDirection
  return () => {
    if (!element.isConnected || document.activeElement !== document.body) return
    element.focus({ preventScroll: true })
    if (input && start != null && end != null) input.setSelectionRange(start, end, direction ?? undefined)
  }
}
