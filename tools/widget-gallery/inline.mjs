// Inlines the built script and stylesheet into dist/index.html → dist/AXO-Widgety-galerie.html.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
const dist = new URL('./dist/', import.meta.url).pathname
let html = readFileSync(join(dist, 'index.html'), 'utf8')
const assets = join(dist, 'assets')
for (const file of readdirSync(assets)) {
  const body = readFileSync(join(assets, file), 'utf8')
  if (file.endsWith('.css')) html = html.replace(new RegExp(`<link rel="stylesheet"[^>]*${file}">`), () => `<style>${body}</style>`)
  if (file.endsWith('.js')) html = html.replace(new RegExp(`<script type="module" crossorigin src="[^"]*${file}"></script>`),
    () => `<script type="module">${body.replace(/<\/script/g, '<\\/script')}</script>`)
}
if (/assets\//.test(html)) throw new Error('An asset was not inlined.')
const licences = readFileSync(new URL('./LICENSES.txt', import.meta.url), 'utf8')
writeFileSync(join(dist, 'AXO-Widgety-galerie.html'), html + '\n<!--\n' + licences.replace(/--/g, '- -') + '\n-->\n')
console.log('ok', html.length)
