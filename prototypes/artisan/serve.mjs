import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { readdirSync } from 'node:fs'

const fontRoot = 'apps/server/fonts/pretendard-1.3.9'
const subsets = fontRoot + '/woff2-dynamic-subset'
const resources = new Map()
for (const route of ['/', '/prototype', '/prototype/artisan', '/prototype/artisan/']) {
  resources.set(route, [new URL('./index.html', import.meta.url), 'text/html; charset=utf-8'])
}
function asset(path, type) {
  resources.set('/' + path, [new URL('../../' + path, import.meta.url), type])
}
asset(fontRoot + '/pretendardvariable-dynamic-subset.css', 'text/css')
for (const file of readdirSync(new URL('../../' + subsets, import.meta.url))) {
  if (file.endsWith('.woff2')) asset(subsets + '/' + file, 'font/woff2')
}

createServer(async (request, response) => {
  const target = resources.get(request.url.split('?')[0])
  if (!target) return response.writeHead(404).end()
  const [file, type] = target
  try {
    const content = await readFile(file)
    response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(content)
  } catch {
    response.writeHead(404).end()
  }
}).listen(4186, '127.0.0.1', () => console.log('http://127.0.0.1:4186/prototype/artisan/'))
