const LINE_END = /\r\n?|\n/

export function asShownInTextarea(text: string): string {
  return text.replaceAll(/\r\n?/g, '\n')
}

export function editKeepingLineEnds(kept: string, typed: string): string {
  const shown = asShownInTextarea(kept)
  if (shown === kept) return typed
  const shorter = Math.min(shown.length, typed.length)
  let after = 0
  while (after < shorter && shown.at(-1 - after) === typed.at(-1 - after)) after += 1
  let before = 0
  while (before < shorter - after && shown[before] === typed[before]) before += 1
  const lineEnd = LINE_END.exec(kept)?.[0] ?? '\n'
  const written = typed.slice(before, typed.length - after).replaceAll('\n', lineEnd)
  const upTo = kept.slice(0, placeInKept(kept, before))
  const rest = kept.slice(placeInKept(kept, shown.length - after))
  return joinKeepingBothLineEnds(joinKeepingBothLineEnds(upTo, written), rest)
}

function joinKeepingBothLineEnds(left: string, right: string): string {
  const wouldMerge = left.endsWith('\r') && right.startsWith('\n')
  return (wouldMerge ? left.slice(0, -1) + '\n' : left) + right
}

function placeInKept(kept: string, shownAt: number): number {
  let place = 0
  for (let seen = 0; seen < shownAt; seen += 1) place += kept.startsWith('\r\n', place) ? 2 : 1
  return place
}
