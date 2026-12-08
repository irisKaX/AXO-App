import { readFile, readdir } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const [directory, pagesUrl, build] = process.argv.slice(2)
if (!directory || !pagesUrl || !build) {
  throw new Error('Usage: node verify-pages.mjs <artifact directory> <Pages URL> <cache key>')
}

const base = new URL(pagesUrl.endsWith('/') ? pagesUrl : pagesUrl + '/')

async function filesIn(root, prefix = '') {
  const files = []
  for (const entry of await readdir(root, { withFileTypes: true })) {
    const path = prefix + entry.name
    if (entry.isDirectory()) files.push(...await filesIn(join(root, entry.name), path + '/'))
    else if (entry.isFile()) files.push(path)
  }
  return files
}

const files = await filesIn(directory)
for (const required of ['index.html', 'next/index.html', 'next/preview-revision.json']) {
  if (!files.includes(required)) throw new Error(`Missing artifact file: ${required}`)
}

for (const [prefix, index] of [['', 'index.html'], ['next/', 'next/index.html']]) {
  const html = await readFile(join(directory, index), 'utf8')
  const assetBase = new URL(prefix + 'assets/', base).pathname
  const bundles = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(([, path]) => path)
  if (!bundles.length || bundles.some((bundle) => !bundle.startsWith(assetBase))) {
    throw new Error(`Invalid Vite asset paths in ${index}: ${bundles.join(', ')}`)
  }
}

async function verify(file) {
  const path = file.replace(/(^|\/)index\.html$/, '$1')
  const url = new URL(path, base)
  url.searchParams.set('axo_build', build)
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) })
  if (!response.ok) throw new Error(`${url.pathname} returned HTTP ${response.status}`)
  const expected = await readFile(join(directory, file))
  const actual = Buffer.from(await response.arrayBuffer())
  if (!actual.equals(expected)) throw new Error(`${url.pathname} does not match the deployed artifact`)
}

for (let remaining = 15; remaining > 0; remaining--) {
  try {
    await Promise.all(files.map(verify))
    console.log(`Verified ${base.href} and ${new URL('next/', base).href} against ${files.length} artifact files.`)
    console.log(await readFile(join(directory, 'next/preview-revision.json'), 'utf8'))
    break
  } catch (error) {
    if (remaining === 1) throw error
    console.log(`Waiting for Pages: ${error.message}`)
    await delay(8000)
  }
}
