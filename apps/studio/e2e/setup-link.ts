import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, type APIRequestContext } from '@playwright/test'
import { E2E } from './env.ts'

function lastLinkIn(output: string): string {
  const link = output.match(/^http\S+\/admin\/setup#code=\S+$/gm)?.at(-1)
  if (!link) throw new Error(`비밀번호 설정 링크가 없다: ${output}`)
  return link
}

export function firstSetupLink(): string {
  return lastLinkIn(readFileSync(process.env.ARTISAN_E2E_SERVER_OUTPUT!, 'utf8'))
}

export function resetPassword(): string {
  const server = fileURLToPath(new URL('../../../target/debug/artisan-server', import.meta.url))
  const { ARTISAN_DB_PORT, ARTISAN_E2E_DB, ARTISAN_E2E_PORT } = process.env
  const output = execFileSync(server, ['reset-password'], {
    encoding: 'utf8',
    env: {
      ...process.env,
      DATABASE_URL: `postgres://artisan:artisan@localhost:${ARTISAN_DB_PORT}/${ARTISAN_E2E_DB}`,
      ARTISAN_PUBLIC_URL: `http://127.0.0.1:${ARTISAN_E2E_PORT}`,
    },
  })
  return lastLinkIn(output)
}

export async function restoreE2ePassword(request: APIRequestContext) {
  const code = resetPassword().split('#code=')[1]
  const restored = await request.post('/api/password-setup', {
    headers: { 'X-Artisan': '1' },
    data: { code, password: E2E.password },
  })
  expect(restored.status()).toBe(200)
}
