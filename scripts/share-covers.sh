#!/bin/sh
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root/apps/studio"

node --input-type=module - "$root/apps/server/static/covers" <<'SCRIPT'
import { readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from '@playwright/test'

const covers = process.argv[2]
const names = (await readdir(covers)).filter((name) => name.endsWith('.svg'))
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
for (const name of names) {
  const svg = await readFile(join(covers, name), 'utf8')
  await page.setContent(`<style>body{margin:0}svg{display:block;width:1200px;height:630px}</style>${svg}`)
  await page.screenshot({ path: join(covers, name.replace(/\.svg$/, '.jpg')), type: 'jpeg', quality: 85 })
}
await browser.close()
SCRIPT
