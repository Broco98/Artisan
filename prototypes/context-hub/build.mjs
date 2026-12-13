// Throwaway prototype. Run with node prototypes/context-hub/build.mjs, then open index.html.
import {build} from '../../frontend/node_modules/vite/dist/node/index.js'
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {resolve} from 'node:path'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const draft=readFileSync('../../docs/journal/2026-12-13-why-ferry.md','utf8')
const result=await build({
  configFile:false, publicDir:false,root:resolve('../../frontend'),logLevel:'error',
  resolve:{dedupe:['react','react-dom','lucide-react','@tiptap/core','@tiptap/starter-kit']},
  define:{__DRAFT__:JSON.stringify(draft),'process.env.NODE_ENV':'"production"'},
  build:{write:false,lib:{entry:resolve('prototype.jsx'),formats:['iife'],name:'FerryPrototype'}}
})
const items=(Array.isArray(result)?result:[result]).flatMap(x=>x.output)
// Preserve the Markdown hard break without literal trailing spaces in bundled HTML.
const script=items.find(x=>x.type==='chunk').code.replaceAll('</script','<\\/script').replaceAll('`  \n`','`  \\n`')
const css=items.find(x=>x.fileName.endsWith('.css')).source
writeFileSync('index.html',`<!doctype html>
<!-- Ferry prototype: which entry point best supports the same daily workflow? ?variant=A/B/C -->
<html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Ferry · 개인 공간 프로토타입</title><style>${css}</style>
<div id="root"></div><script>${script}</script></html>`)
