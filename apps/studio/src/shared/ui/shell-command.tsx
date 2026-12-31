export function ShellCommand({ children }: { children: string }) {
  return (
    <code className="block rounded-[10px] bg-[var(--color-surface)] px-3 py-2.5 font-(family-name:--font-code) text-[13px] wrap-anywhere select-all">
      {children}
    </code>
  )
}
