export const CODE_LANGUAGES = [
  'bash',
  'c',
  'cpp',
  'csharp',
  'css',
  'diff',
  'go',
  'html',
  'java',
  'javascript',
  'json',
  'kotlin',
  'markdown',
  'python',
  'ruby',
  'rust',
  'sql',
  'swift',
  'toml',
  'typescript',
  'yaml',
] as const

export type CodeLanguage = (typeof CODE_LANGUAGES)[number]

export function isCodeLanguage(language: unknown): language is CodeLanguage {
  return (CODE_LANGUAGES as readonly unknown[]).includes(language)
}
