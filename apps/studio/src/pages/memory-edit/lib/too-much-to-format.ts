const MAX_FORMATTED_CHARS = 50_000
const MAX_DEPTH = 100
const LINE_OF_DEEP_MARKERS = new RegExp(`^[ \\t]*(?:(?:>|[-+*][ \\t]|\\d{1,9}[.)][ \\t])[ \\t]*){${MAX_DEPTH}}`, 'm')

interface Branch {
  children?: Branch[]
}

export function isTooMuchToFormat(body: string): boolean {
  return body.length > MAX_FORMATTED_CHARS || LINE_OF_DEEP_MARKERS.test(body)
}

export function refuseDeepElements() {
  return (tree: Branch) => {
    let level = [tree]
    for (let depth = 0; level.length > 0; depth += 1) {
      if (depth > MAX_DEPTH) throw new Error('too deep to format')
      level = level.flatMap((branch) => branch.children ?? [])
    }
  }
}
