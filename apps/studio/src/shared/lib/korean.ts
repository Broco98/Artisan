const FIRST_SYLLABLE = 0xac00
const SYLLABLES = 11172
const FINAL_CONSONANTS = 28

export function withSubjectParticle(word: string): string {
  const syllable = word.charCodeAt(word.length - 1) - FIRST_SYLLABLE
  const closed = syllable >= 0 && syllable < SYLLABLES && syllable % FINAL_CONSONANTS !== 0
  return word + (closed ? '이' : '가')
}
