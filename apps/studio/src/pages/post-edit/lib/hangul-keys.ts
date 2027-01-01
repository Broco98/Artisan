const FIRST_SYLLABLE = '가'.charCodeAt(0)
const LAST_SYLLABLE = '힣'.charCodeAt(0)

const LEADING = [...'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ']
const VOWELS = [...'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ']
const TRAILING = ['', ...'ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ']

const TYPED_WITH_TWO_KEYS: Record<string, string> = {
  ㄳ: 'ㄱㅅ',
  ㄵ: 'ㄴㅈ',
  ㄶ: 'ㄴㅎ',
  ㄺ: 'ㄹㄱ',
  ㄻ: 'ㄹㅁ',
  ㄼ: 'ㄹㅂ',
  ㄽ: 'ㄹㅅ',
  ㄾ: 'ㄹㅌ',
  ㄿ: 'ㄹㅍ',
  ㅀ: 'ㄹㅎ',
  ㅄ: 'ㅂㅅ',
  ㅘ: 'ㅗㅏ',
  ㅙ: 'ㅗㅐ',
  ㅚ: 'ㅗㅣ',
  ㅝ: 'ㅜㅓ',
  ㅞ: 'ㅜㅔ',
  ㅟ: 'ㅜㅣ',
  ㅢ: 'ㅡㅣ',
}

function lettersOf(character: string): string[] {
  const code = character.charCodeAt(0)
  if (code < FIRST_SYLLABLE || code > LAST_SYLLABLE) return [character]
  const syllable = code - FIRST_SYLLABLE
  const trailing = syllable % TRAILING.length
  const vowel = Math.floor(syllable / TRAILING.length) % VOWELS.length
  const leading = Math.floor(syllable / TRAILING.length / VOWELS.length)
  return [LEADING[leading], VOWELS[vowel], TRAILING[trailing]]
}

export function keysTyping(text: string): string {
  return [...text]
    .flatMap(lettersOf)
    .map((letter) => TYPED_WITH_TWO_KEYS[letter] ?? letter)
    .join('')
}
