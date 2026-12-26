export function TypedKey({ typed }: { typed?: string }) {
  if (!typed) return null
  return (
    <kbd className="typed" data-typed={typed} aria-hidden="true">
      {typed}
    </kbd>
  )
}
