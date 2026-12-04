import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

import { unzipSync } from 'fflate'

const appUrl = 'https://iriskax.github.io/AXO-App/'
const manifest = JSON.parse(await readFile('extension/manifest.json', 'utf8'))
const fixturePng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAwAAAAICAIAAABChommAAAAEUlEQVR4nGNQcukgiBhGFQEAduVZQWv1vNAAAAAASUVORK5CYII=', 'base64')
const server = createServer((request, response) => {
  const address = new URL(request.url, 'http://localhost')
  const page = address.pathname
  if (page.startsWith('/image/') || page === '/empty' || page === '/missing') {
    const ok = !page.startsWith('/image/') || address.searchParams.get('variant') === 'original'
    response.writeHead(ok ? 200 : 404, { 'Content-Type': 'image/png' })
    response.end(ok ? fixturePng : undefined)
    return
  }
  if (page === '/redirect') {
    setTimeout(() => {
      response.writeHead(302, { location: '/manual?private=omit' })
      response.end()
    }, 1000)
    return
  }
  const robots = page === '/open' ? '<meta name="Googlebot" content="follow, NOINDEX">' :
    page === '/changed' ? '<meta name="robots" content="none">' :
    '<meta name="bingbot" content="noindex"><meta name="robots" content="index, follow">'
  const canonical = page === '/canonical' ? '<link rel="canonical" href="/other">' : ''
  response.writeHead(200, { 'Content-Type': 'text/html' })
  response.end(`<!doctype html><title>Fixture ${page}</title>
    <meta name="description" content="Metadata ${page}">${robots}${canonical}<body>
    <script>document.body.innerHTML = '<h1>Rendered heading ${page}</h1>' +
      '<a href="/internal${page}">Internal fixture</a><a href="https://example.test/external${page}">External fixture</a>' +
      '<img src="/image${page}?variant=original" width="6" height="4" alt="Fixture ${page}"><img src="/empty" loading="lazy" alt=""><img src="/missing">'</script>`)
})
await new Promise((done) => server.listen(0, '127.0.0.1', done))
const fixture = `http://127.0.0.1:${server.address().port}`
const profile = await mkdtemp(join(tmpdir(), 'axo-browser-'))
const browser = spawn(process.env.AXO_CHROME || 'google-chrome', [
  '--headless', '--no-sandbox', '--disable-gpu', '--disable-background-networking',
  '--no-first-run', '--no-proxy-server', '--remote-debugging-pipe',
  '--enable-unsafe-extension-debugging', `--user-data-dir=${profile}`, 'about:blank',
], { stdio: ['ignore', 'ignore', 'inherit', 'pipe', 'pipe'] })

const requests = new Map()
const waitingForBrowser = new Promise((_, reject) => {
  browser.once('error', reject)
  browser.once('exit', (code) => reject(new Error(`Chrome exited (${code})`)))
})
const closed = new Promise((done) => browser.once('close', done))
let nextId = 0
let buffer = ''

function call(method, params = {}, sessionId) {
  const id = ++nextId
  return new Promise((resolve, reject) => {
    requests.set(id, { resolve, reject })
    browser.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0')
  })
}

browser.stdio[4].setEncoding('utf8').on('data', (chunk) => {
  buffer += chunk
  const frames = buffer.split('\0')
  buffer = frames.pop()
  for (const frame of frames) {
    const event = JSON.parse(frame)
    if (event.id) {
      const request = requests.get(event.id)
      requests.delete(event.id)
      if (event.error) request.reject(new Error(event.error.message))
      else request.resolve(event.result)
    } else if (event.method === 'Fetch.requestPaused') {
      void serveApp(event).catch((error) => {
        console.error(error)
        browser.kill('SIGTERM')
      })
    }
  }
})

async function serveApp({ params, sessionId }) {
  const url = new URL(params.request.url)
  assert(url.href.startsWith(appUrl))
  const filename = url.pathname.substring('/AXO-App/'.length) || 'index.html'
  const body = await readFile(join('dist', filename))
  const mime = filename.endsWith('.js') ? 'text/javascript' :
    filename.endsWith('.css') ? 'text/css' :
    filename.endsWith('.png') ? 'image/png' : 'text/html'
  await call('Fetch.fulfillRequest', {
    requestId: params.requestId,
    responseCode: 200,
    responseHeaders: [{ name: 'Content-Type', value: mime }],
    body: body.toString('base64'),
  }, sessionId)
}

async function newPage(url, intercept = false) {
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true })
  if (intercept) {
    await call('Fetch.enable', { patterns: [{ urlPattern: appUrl + '*' }] }, sessionId)
  }
  await call('Page.navigate', { url }, sessionId)
  return sessionId
}

async function evaluate(sessionId, expression) {
  const { result, exceptionDetails } = await call('Runtime.evaluate',
    { expression, returnByValue: true }, sessionId)
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
  return result.value
}

async function until(check, label) {
  const end = Date.now() + 20000
  while (Date.now() < end) {
    if (await check()) return
    await delay(100)
  }
  throw new Error(`Timed out: ${label}`)
}

async function checkConverter() {
  const app = await newPage(appUrl, true)
  const click = (name, within = 'body') => evaluate(app,
    `Array.from(document.querySelector(${JSON.stringify(within)}).querySelectorAll('button'))
      .find(button => button.textContent.trim() === ${JSON.stringify(name)}).click()`)
  await until(() => evaluate(app, 'document.querySelector("main h1")?.textContent === "Dashboard"'), 'converter app load')
  await click('Obrázky')
  await click('Konvertor')
  assert.equal(await evaluate(app, 'document.querySelector("input[type=range]").value'), '85')
  assert.equal(await evaluate(app, 'document.querySelector(".url-trigger").textContent.trim()'), 'Choose URL')

  const downloads = join(profile, 'downloads')
  await mkdir(downloads)
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads })
  const image = await evaluate(app, `(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 12
    canvas.height = 8
    const context = canvas.getContext('2d')
    context.fillStyle = '#224488'
    context.fillRect(0, 0, 12, 8)
    return canvas.toDataURL('image/png').split(',')[1]
  })()`)
  const png = Buffer.from(image, 'base64')
  const first = join(profile, 'prvni.png')
  const second = join(profile, 'druhy.png')
  await writeFile(first, png)
  await writeFile(second, png)
  const { root } = await call('DOM.getDocument', {}, app)
  const { nodeId } = await call('DOM.querySelector', { nodeId: root.nodeId, selector: 'input[type=file]' }, app)
  await call('DOM.setFileInputFiles', { nodeId, files: [first, second] }, app)
  await until(() => evaluate(app, 'document.querySelectorAll("article").length === 2 && !Array.from(document.querySelectorAll("button")).find(b => b.textContent === "Převést vše").disabled'), 'multiple file selection')

  await evaluate(app, `(() => {
    const transfer = new DataTransfer()
    transfer.items.add(new File(['broken'], 'vadny.png', { type: 'image/png' }))
    const bytes = Uint8Array.from(atob(${JSON.stringify(image)}), character => character.charCodeAt(0))
    transfer.items.add(new File([bytes], 'pretazeny.png', { type: 'image/png' }))
    document.querySelector('input[type=file]').parentElement.dispatchEvent(new DragEvent('drop', {
      dataTransfer: transfer, bubbles: true, cancelable: true,
    }))
  })()`)
  await until(() => evaluate(app, 'document.querySelectorAll("article").length === 4 && !Array.from(document.querySelectorAll("button")).find(b => b.textContent === "Převést vše").disabled'), 'additional files by drop')

  await click('Obrázky z webu')
  await click('Konvertor')
  assert.equal(await evaluate(app, 'document.querySelectorAll("article").length'), 4)
  await evaluate(app, `Array.from(document.querySelectorAll('label'))
    .find(label => label.textContent.trim() === 'Změnit rozměry').querySelector('input').click()`)
  await evaluate(app, `(() => {
    const input = document.querySelector('input[type=number]')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '6')
    input.dispatchEvent(new InputEvent('input', { bubbles: true }))
  })()`)
  await click('Převést vše')
  await until(() => evaluate(app, 'document.querySelectorAll("article input").length === 3'), 'three valid WebP results')
  assert(await evaluate(app, 'document.querySelector("article [role=status]").textContent === "Převedeno"'))
  assert(await evaluate(app, 'Array.from(document.querySelectorAll("article [role=alert]")).length === 1'))
  assert(await evaluate(app, 'document.querySelector("article").textContent.includes("6 × 4 px")'))
  await click('Porovnat', 'article')
  await until(() => evaluate(app, 'Array.from(document.querySelectorAll("article:first-of-type img")).map(img => img.naturalWidth).join(",") === "12,6"'), 'decoded original and resized previews')
  await evaluate(app, `(() => {
    const input = document.querySelector('article input')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'export')
    input.dispatchEvent(new InputEvent('input', { bubbles: true }))
  })()`)
  assert(await evaluate(app, 'document.querySelector("article h3").textContent === "prvni.png"'))
  await click('Stáhnout WebP', 'article')
  await click('Stáhnout ZIP')
  async function downloaded(name) {
    const path = join(downloads, name)
    await until(async () => {
      try { return (await readFile(path)).length > 0 } catch { return false }
    }, name)
    return readFile(path)
  }
  const webp = await downloaded('export.webp')
  assert.equal(webp.toString('ascii', 0, 4), 'RIFF')
  assert.equal(webp.toString('ascii', 8, 12), 'WEBP')
  const zip = unzipSync(await downloaded('axo-webp.zip'))
  assert.deepEqual(Object.keys(zip).sort(), ['druhy.webp', 'export.webp', 'pretazeny.webp'])
  assert.deepEqual(Buffer.from(zip['export.webp']), webp)
  for (const output of Object.values(zip)) assert.equal(Buffer.from(output).toString('ascii', 8, 12), 'WEBP')
  console.log('Offline converter: selected and dropped files, verified WebP and ZIP downloads, resizing, rename, and isolated errors.')
}

async function run() {
  const { id } = await call('Extensions.loadUnpacked', { path: resolve('extension') })
  assert.equal(id, 'hlcfcfhdndlpgikicmaanmjalmmekedd')
  const existing = await newPage(fixture + '/open?private=omit')
  await until(() => evaluate(existing, 'document.title.includes("Fixture /open")'), 'open fixture')
  const app = await newPage(appUrl, true)
  const click = (predicate) => evaluate(app,
    `Array.from(document.querySelectorAll('button')).find(b => ${predicate}).click()`)
  const hasText = (text) => evaluate(app, `(() => {
    const body = document.body?.cloneNode(true)
    body?.querySelectorAll('main [hidden]').forEach(node => node.remove())
    return body?.textContent.includes(${JSON.stringify(text)})
  })()`)
  const navigate = async (label) => {
    await click('b.classList.contains("seo-geo-trigger")')
    await click(`b.closest('.seo-geo-dropdown') && b.textContent.trim() === ${JSON.stringify(label)}`)
    assert.equal(await evaluate(app, 'document.querySelector("main h1").textContent'), label)
    assert.equal(await evaluate(app, 'document.querySelector(".seo-geo-dropdown [aria-current=page]").textContent.trim()'), label)
    assert.equal(await evaluate(app, 'document.querySelector(".seo-geo-trigger").dataset.active'), 'true')
  }
  const navigateToImages = async () => {
    await click('b.textContent.trim() === "Obrázky"')
    assert.equal(await evaluate(app, 'document.querySelector("main h1").textContent'), 'Obrázky')
    assert.equal(await evaluate(app, 'document.querySelector("nav [aria-current=page]").textContent.trim()'), 'Obrázky')
    assert.equal(await evaluate(app, 'document.querySelector(".seo-geo-trigger").dataset.active'), 'false')
  }
  const captured = () => evaluate(app, 'Array.from(document.querySelectorAll("main p")).find(p => p.textContent.startsWith("Captured "))?.textContent')
  const indicator = () => evaluate(app, 'document.querySelector(".index-dot")?.title')
  const indicatorColor = () => evaluate(app, 'getComputedStyle(document.querySelector(".index-dot")).backgroundColor')
  await until(() => hasText('Dashboard'), 'dashboard')
  assert.equal(await indicator(), 'Neznámý stav')
  assert.equal(await indicatorColor(), 'rgb(115, 115, 115)')
  assert(await evaluate(app, `(() => {
    const dot = document.querySelector('.index-dot').getBoundingClientRect()
    const url = document.querySelector('.url-trigger').getBoundingClientRect()
    return dot.width === 8 && dot.height === 8 && dot.top + dot.height / 2 === url.top + url.height / 2
  })()`))
  await click('b.textContent.trim() === "Choose URL"')
  await until(() => hasText('Fixture /open'), 'automatic tab list')
  await click('b.textContent.includes("Fixture /open")')
  await until(() => hasText('Metadata /open'), 'selected tab metadata')
  assert(await hasText(`Connected · v${manifest.version}`))
  assert(!(await hasText('Headings (')))
  assert(!(await hasText('Internal links (')))
  assert(!(await hasText('External links (')))
  assert(await evaluate(app, `document.querySelector('.seo-geo-trigger').parentElement.nextElementSibling.textContent.trim() === 'Obrázky'`))
  assert.deepEqual(await evaluate(app, `Array.from(document.querySelectorAll('.seo-geo-dropdown button'),
    button => button.textContent.trim())`), ['Metadata', 'Nadpisy', 'Odkazy'])
  const initialCapture = await captured()
  const initialUrl = await evaluate(app, 'document.querySelector(".url-trigger").title')
  await delay(1100)
  await navigate('Nadpisy')
  assert(await hasText('H1: Rendered heading /open'))
  await navigate('Odkazy')
  assert(await hasText('Internal links (1)'))
  assert(await hasText('External links (1)'))
  assert(await hasText(fixture + '/internal/open'))
  assert(await hasText('https://example.test/external/open'))
  await navigateToImages()
  assert.deepEqual(await evaluate(app, `Array.from(document.querySelectorAll('[role=tab]'),
    tab => tab.textContent.trim())`), ['Obrázky z webu', 'Konvertor', 'Screenshot', 'Úpravy'])
  assert.equal(await evaluate(app, 'document.querySelector("[role=tab][aria-selected=true]").textContent.trim()'), 'Obrázky z webu')
  const webPanel = '[role=tabpanel]:not([hidden])'
  const firstCard = `${webPanel} article`
  const field = (selector, value) => evaluate(app, `(() => {
    const input = document.querySelector(${JSON.stringify(selector)})
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)})
    input.dispatchEvent(new InputEvent('input', { bubbles: true }))
  })()`)
  await until(() => hasText('image/png'), 'file metadata via Data Bridge')
  assert(await hasText('12 × 8 px'))
  assert(await hasText('6 × 4 px'))
  assert(await hasText('Lazy'))
  assert(await hasText('Eager'))
  assert(await hasText(`${fixturePng.length} B`))
  assert(await hasText('Prázdný'))
  assert(await hasText('Chybí'))
  assert.equal(await evaluate(app, 'document.querySelector("[role=tabpanel]:not([hidden]) article a").href'), fixture + '/image/open?variant=original')
  await field(`${firstCard} input[type=text], ${firstCard} input:not([type])`, 'puvodni-export')
  await click('b.closest("article") && b.textContent.trim() === "Stáhnout"')
  const downloads = join(profile, 'downloads')
  async function downloaded(name) {
    await until(async () => {
      try { return (await readFile(join(downloads, name))).length > 0 } catch { return false }
    }, name)
    return readFile(join(downloads, name))
  }
  assert.deepEqual(await downloaded('puvodni-export.png'), fixturePng)
  await call('Browser.grantPermissions', { origin: new URL(appUrl).origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] })
  await click('b.closest("article") && b.textContent.trim() === "Kopírovat URL"')
  await until(() => hasText('URL zkopírována.'), 'source URL copied')
  await evaluate(app, 'navigator.clipboard.readText().then(value => { window.copiedImage = value }); true')
  await until(() => evaluate(app, `window.copiedImage === ${JSON.stringify(fixture + '/image/open?variant=original')}`), 'copied URL preserves query')
  await click('b.textContent.trim() === "Vybrat vše"')
  await field(`${webPanel} section > div input`, 'davka')
  await click('b.textContent.trim() === "Přejmenovat vybrané"')
  assert(await hasText('open'))
  await click('b.textContent.trim() === "Stáhnout ZIP" && b.getBoundingClientRect().width > 0')
  const webZip = unzipSync(await downloaded('axo-obrazky.zip'))
  assert.deepEqual(Object.keys(webZip), ['davka-1.png', 'davka-2.png', 'davka-3.png'])
  for (const blob of Object.values(webZip)) assert.deepEqual(Buffer.from(blob), fixturePng)
  await click('b.textContent.trim() === "Odeslat do konvertoru"')
  await until(() => evaluate(app, `document.querySelector('[role=tab][aria-selected=true]').textContent.trim() === 'Konvertor'`), 'web images entered converter')
  assert.equal(await evaluate(app, 'document.querySelectorAll("[role=tabpanel]:not([hidden]) article").length'), 3)
  await click('b.textContent.trim() === "Převést vše" && b.getBoundingClientRect().width > 0')
  await until(() => evaluate(app, 'document.querySelectorAll("[role=tabpanel]:not([hidden]) article input").length === 3'), 'actual conversion of imported image bytes')
  await evaluate(app, `document.querySelector('[role=tab][aria-selected=true]')
    .dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))`)
  for (const label of ['Konvertor', 'Screenshot', 'Úpravy']) {
    await click(`b.getAttribute('role') === 'tab' && b.textContent.trim() === ${JSON.stringify(label)}`)
    assert.equal(await evaluate(app, 'document.querySelector("[role=tab][aria-selected=true]").textContent.trim()'), label)
    assert(!(await hasText('Obrázky (3)')))
  }
  await evaluate(app, `document.querySelector('[role=tab][aria-selected=true]')
    .dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))`)
  assert.equal(await evaluate(app, `document.querySelector('[role=tabpanel]:not([hidden]) article input:not([type])')?.value`), 'davka-1')
  assert(await hasText('Obrázky (3)'))
  assert(await hasText(fixture + '/image/open?variant=original'))
  assert(await hasText(fixture + '/empty'))
  assert(await hasText(fixture + '/missing'))
  await navigate('Metadata')
  assert.equal(await captured(), initialCapture)
  assert.equal(await evaluate(app, 'document.querySelector(".url-trigger").title'), initialUrl)
  assert(await hasText('Metadata /open'))
  assert(!(await hasText('Obrázky (')))
  assert.equal(await indicator(), 'Noindex')
  assert.equal(await indicatorColor(), 'rgb(185, 28, 28)')
  assert(!(await hasText('private=omit')))
  console.log('Tab selection used the rendered DOM through native extension messaging.')

  await call('Page.navigate', { url: fixture + '/changed' }, existing)
  await until(() => hasText('Metadata /changed'), 'automatic refresh after tab navigation')
  assert(!(await hasText('Metadata /open')))
  assert.equal(await indicator(), 'Noindex')

  await call('Page.navigate', { url: fixture + '/canonical' }, existing)
  await until(() => hasText('Metadata /canonical'), 'canonical metadata')
  assert.equal(await indicator(), 'Neznámý stav')
  assert.equal(await indicatorColor(), 'rgb(115, 115, 115)')

  await navigateToImages()
  await click('b.classList.contains("url-trigger")')
  await evaluate(app, `const input = document.querySelector('#manual-url')
    input.value = ${JSON.stringify(fixture + '/redirect')}; input.form.requestSubmit()`)
  await until(async () => await indicator() === 'Ověřování…', 'index indicator reset while loading')
  assert.equal(await indicatorColor(), 'rgb(115, 115, 115)')
  await until(() => hasText(fixture + '/image/manual?variant=original'), 'updated images after changing the selected URL')
  assert.equal(await evaluate(app, 'document.querySelector("main h1").textContent'), 'Obrázky')
  await navigate('Odkazy')
  assert(await hasText(fixture + '/internal/manual'))
  await navigate('Nadpisy')
  assert(await hasText('H1: Rendered heading /manual'))
  await navigate('Metadata')
  assert(await hasText('Metadata /manual'))
  assert(!(await hasText('Metadata /canonical')))
  assert.equal(await indicator(), 'Indexovatelné')
  assert.equal(await indicatorColor(), 'rgb(21, 128, 61)')
  assert(!(await hasText('private=omit')))
  const { targetInfos } = await call('Target.getTargets')
  assert(!targetInfos.some((target) => target.url.startsWith(fixture + '/manual')))
  console.log('Navigation refreshed the result and manual URL analysis closed its background tab.')
}

const cutoff = setTimeout(() => browser.kill('SIGTERM'), 60000)
try {
  const checks = async () => {
    await checkConverter()
    if (!process.env.AXO_CONVERTER_ONLY) await run()
  }
  await Promise.race([checks(), waitingForBrowser])
} finally {
  clearTimeout(cutoff)
  browser.kill('SIGTERM')
  await closed
  await new Promise((done) => server.close(done))
  await rm(profile, { recursive: true, force: true, maxRetries: 3 })
}
