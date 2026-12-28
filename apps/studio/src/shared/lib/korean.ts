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

export function quotedObject(name: string): string {
  return `‘${name}’${endsClosed(name) ? '을' : '를'}`
}

export function quotedTopic(name: string): string {
  return `‘${name}’${endsClosed(name) ? '은' : '는'}`
}
