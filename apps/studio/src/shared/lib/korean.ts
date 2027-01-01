const FIRST_SYLLABLE = 0xac00
const SYLLABLES = 11172
const FINAL_CONSONANTS = 28

function endsClosed(word: string): boolean {
  const syllable = word.charCodeAt(word.length - 1) - FIRST_SYLLABLE
  return syllable >= 0 && syllable < SYLLABLES && syllable % FINAL_CONSONANTS !== 0
}

export function withSubjectParticle(word: string): string {
  return word + (endsClosed(word) ? '이' : '가')
}

export function quotedObject(name: string, shown: string = name): string {
  return `‘${shown}’${endsClosed(name) ? '을' : '를'}`
}

const GLIMPSE = 22

export function quotedObjectInBrief(name: string): string {
  const letters = [...name]
  return quotedObject(name, letters.length > GLIMPSE ? letters.slice(0, GLIMPSE - 1).join('') + '…' : name)
}

export function quotedTopic(name: string): string {
  return `‘${name}’${endsClosed(name) ? '은' : '는'}`
}
