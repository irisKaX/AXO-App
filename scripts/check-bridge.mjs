import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const appUrl = 'https://iriskax.github.io/AXO-App/'
const manifest = JSON.parse(await readFile('extension/manifest.json', 'utf8'))
const server = createServer((request, response) => {
  const page = new URL(request.url, 'http://localhost').pathname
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
      '<img src="/image${page}" alt="Fixture ${page}"><img src="/empty" alt=""><img src="/missing">'</script>`)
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
  await evaluate(app, 'document.querySelector("[role=tabpanel]:not([hidden]) summary").click()')
  for (const label of ['Konvertor', 'Screenshot', 'Úpravy']) {
    await click(`b.getAttribute('role') === 'tab' && b.textContent.trim() === ${JSON.stringify(label)}`)
    assert.equal(await evaluate(app, 'document.querySelector("[role=tab][aria-selected=true]").textContent.trim()'), label)
    assert(!(await hasText('Images (3)')))
  }
  await evaluate(app, `document.querySelector('[role=tab][aria-selected=true]')
    .dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }))`)
  assert(await evaluate(app, 'document.querySelector("[role=tabpanel]:not([hidden]) details").open'))
  assert(await hasText('Images (3)'))
  assert(await hasText(fixture + '/image/open · ALT: Fixture /open'))
  assert(await hasText(fixture + '/empty · ALT: Empty'))
  assert(await hasText(fixture + '/missing · ALT: Missing'))
  await navigate('Metadata')
  assert.equal(await captured(), initialCapture)
  assert.equal(await evaluate(app, 'document.querySelector(".url-trigger").title'), initialUrl)
  assert(await hasText('Metadata /open'))
  assert(!(await hasText('Images (')))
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
  await until(() => hasText(fixture + '/image/manual · ALT: Fixture /manual'), 'updated images after changing the selected URL')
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
  await Promise.race([run(), waitingForBrowser])
} finally {
  clearTimeout(cutoff)
  browser.kill('SIGTERM')
  await closed
  await new Promise((done) => server.close(done))
  await rm(profile, { recursive: true, force: true, maxRetries: 3 })
}
