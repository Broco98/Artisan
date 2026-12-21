import { build } from '../../apps/studio/node_modules/vite/dist/node/index.js'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const here = file => fileURLToPath(new URL(file, import.meta.url))
const out = await build({
  configFile: false,
  publicDir: false,
  root: here('../../apps/studio'),
  logLevel: 'warn',
  resolve: { dedupe: ['react', 'react-dom', 'lucide-react', '@tiptap/core', '@tiptap/starter-kit', '@tiptap/extension-image', '@tiptap/extensions'] },
  define: { 'process.env.NODE_ENV': '"production"' },
  build: {
    write: false,
    minify: true,
    lib: { entry: here('./studio.jsx'), formats: ['iife'], name: 'ArtisanPrototype' }
  }
})
const files = [out].flat().flatMap(bundle => bundle.output)
const js = files.find(f => f.type === 'chunk').code.replaceAll('</script', '<\\/script')
const css = files.find(f => f.fileName.endsWith('.css')).source
writeFileSync(here('./index.html'), `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Artisan · 내 글</title>
<link rel="stylesheet" href="../../apps/server/fonts/pretendard-1.3.9/pretendardvariable-dynamic-subset.css">
<style>${css}</style>
</head>
<body><div id="root"></div><script>${js}</script></body>
</html>`)
