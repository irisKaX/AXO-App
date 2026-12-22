import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { createHash } from 'node:crypto'
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

import { unzipSync } from 'fflate'
import { checkReleaseProfile } from './check-release-profile.mjs'
import { originPattern, PORT_NAME } from '../extension/protocol.js'
import { checkWebpBatch, checkWebpComparison } from './check-webp.mjs'
import { checkQr } from './check-qr.mjs'

const appUrl = 'https://iriskax.github.io/AXO-App/'
const bridgeId = 'hlcfcfhdndlpgikicmaanmjalmmekedd'
const nativeUrl = `chrome-extension://${bridgeId}/app/index.html`
const manifest = JSON.parse(await readFile('extension/manifest.json', 'utf8'))
const fixturePng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAwAAAAICAIAAABChommAAAAEUlEQVR4nGNQcukgiBhGFQEAduVZQWv1vNAAAAAASUVORK5CYII=', 'base64')
const xrayHtml = '<!doctype html><title>X-Ray fixture</title><meta name="lbxid" content="a7000a7001"><style>body{padding:80px 0 120vh} img{width:24px;height:24px}</style>' +
      // A closed global menu (#32): collected and counted in the asset's occurrences, never outlined.
      '<header><nav style="visibility:hidden;height:0;overflow:hidden"><img src="/-a4321" alt="Menu offer"></nav></header>' +
      '<section class="d3-banner" id="mod-a1234"><div class="d3-card"><h2>Fixture heading</h2>' +
      '<a href="/unused" rel="nofollow" target="_self" data-tracking-button-id="a5555">Fixture anchor</a>' +
      '<img src="/-a9999" alt="Other"><img src="/-a4321" alt="First"><img src="/-a4321" alt="Second"></div></section><aside class="d3-other"></aside>'
const faqPath = '/osobni/oneplay/hbo-a-max'
const faqHtml = await readFile('scripts/fixtures/o2/xray-faq.html', 'utf8')
const pdfRequests = []
const server = createServer((request, response) => {
  const address = new URL(request.url, 'http://localhost')
  const page = address.pathname
  // #108: also a PDF served at the page address itself ("?TEST123" on the page, a query-only link).
  if (page === '/guide.PDF' || (page === '/nofollow' && address.search === '?TEST123')) {
    const key = address.searchParams.get('sampleKey') ?? 'query-only'
    pdfRequests.push(key)
    response.end(key === '3' ? '<html>Login</html>' : '%PDF-1.7\n' + key + '\n%%EOF')
    return
  }
  if (page.startsWith('/image/') || page === '/empty' || page === '/missing' || page === '/hidden' || page === '/css-photo') {
    const ok = !page.startsWith('/image/') || address.searchParams.get('variant') === 'original'
    response.writeHead(ok ? 200 : 404, { 'Content-Type': 'image/png' })
    response.end(ok ? fixturePng : undefined)
    return
  }
  if (page === '/long' || page.startsWith('/long/')) {
    // #103 review: long lists for the Inspector scroll checks (104 headings, 106 links, 98 images).
    const rows = Array.from({ length: 103 }, (_, i) => `<h${i % 3 ? 3 : 2}>Long heading ${i + 1}</h${i % 3 ? 3 : 2}>` +
      `<p><a href="/long-link-${i + 1}">Long link ${i + 1}</a>` +
      (i < 98 ? `<img src="/image/long-${i + 1}?variant=original" alt="Long image ${i + 1}" width="12" height="8">` : '') + '</p>').join('')
    response.writeHead(200, { 'Content-Type': 'text/html' })
    response.end(`<!doctype html><title>Long fixture</title><body><main><h1>Long fixture</h1>${rows}
      <p><a href="/long-a">A</a> <a href="/long-b">B</a> <a href="/long-c">C</a></p></main>`)
    return
  }
  if (page === '/long-pdf') {
    // #101: a long document table; names and sizes stand in their own cells, the link only says "Stáhnout".
    const rows = Array.from({ length: 60 }, (_, i) => `<tr><td>Dokument ${i + 1}</td><td>${i === 4 ? '' : (i + 1) * 10 + ' kB'}</td>` +
      `<td><a href="/long-pdf/file-${i + 1}.pdf">Stáhnout</a></td></tr>`).join('')
    response.writeHead(200, { 'Content-Type': 'text/html' })
    response.end(`<!doctype html><meta charset="utf-8"><title>Long PDF fixture</title><main><h1>Documents</h1><table>${rows}</table></main>`)
    return
  }
  if (page === '/relevance' || page === '/relevance-plain') {
    // #32: global menus and drawers versus page content in a header, linked from main, below the fold, lazy,
    // clipped or collapsed; `/relevance-plain` has no main.
    const image = (name, alt, extra = '') => `<img src="/image/${name}?variant=original" alt="${alt}"${extra}>`
    response.writeHead(200, { 'Content-Type': 'text/html' })
    if (page === '/relevance-plain') {
      response.end(`<!doctype html><title>Relevance plain</title><style>img{width:12px;height:8px}</style><body><section>
        <header><a href="/brand">Brand</a><div style="display:none">${image('plain-menu', 'Plain menu image')}<a href="/plain-menu">Menu</a></div></header>
        <h1>Plain heading</h1>${image('plain', 'Plain image')}
        <nav style="display:none">${image('plain-nav', 'Plain nav image')}<a href="/plain-nav">Nav</a></nav>
        <div style="display:none">${image('plain-tab', 'Plain tab image')}</div></section>`)
      return
    }
    response.end(`<!doctype html><title>Relevance fixture</title>
      <style>img{width:12px;height:8px} .slides{width:12px;overflow:hidden;white-space:nowrap}</style><body>
      <header><a href="/home">Logo</a>${image('logo', 'Site logo')}<h1>Product intro</h1>${image('intro', 'Intro image')}<a href="/order">Order</a>
        <button popovertarget="intro-gallery" aria-controls="intro-gallery">Photos</button>
        <button aria-controls="mega" aria-expanded="false">Menu</button><button aria-controls="promo" aria-haspopup="true">More</button>
        <div id="promo" style="display:none">${image('promo', 'Header promo')}</div>
        <nav><h2>Menu heading</h2><div id="mega" style="visibility:hidden;height:0;overflow:hidden">${image('phone', 'Menu phone offer')}<a href="/menu-offer">Offer</a></div></nav></header>
      <div id="intro-gallery" popover><h2>Intro gallery heading</h2>${image('intro-gallery', 'Intro gallery image')}<a href="/intro-gallery-link">Photos</a></div>
      <div style="display:none">${image('drawer', 'Drawer image')}<a href="/drawer-link">Drawer</a></div>
      <div id="gallery" popover><h2>Gallery heading</h2>${image('gallery', 'Gallery image')}<a href="/gallery-link">Gallery</a></div>
      <main><nav aria-label="Breadcrumb"><a href="/parent">Parent</a></nav>
        <button popovertarget="gallery" aria-controls="gallery">Gallery</button>
        <article><header><h2>Relevance heading</h2></header>${image('hero', 'Hero image')}</article>
        <section><header><h2>Section heading</h2></header>
          <div class="slides">${image('slide-1', 'Slide one')}${image('slide-2', 'Slide two')}</div>
          <details><summary>More</summary>${image('accordion', 'Accordion image')}</details>
          <div role="tabpanel" hidden>${image('tab', 'Tab image')}</div></section>
        <div style="height:3000px"></div>${image('lazy', 'Lazy image', ' loading="lazy"')}<a href="/content-link">Content</a></main>
      <footer><h2>Footer heading</h2>${image('payment', 'Footer logo')}<a href="/contact">Contact</a><div hidden>${image('footer-hidden', 'Footer hidden')}</div></footer>`)
    return
  }
  if (page === '/color-fixture') {
    response.writeHead(200, { 'Content-Type': 'text/html' })
    const color = address.searchParams.get('color')
    const background = /^[0-9a-f]{6}$/.test(color ?? '') ? color : '336699'
    const scroll = address.searchParams.has('scroll')
    response.end(`<!doctype html><title>Color fixture</title><style>body{
      ${scroll ? `margin:0;height:5000px;background:linear-gradient(#662211 650px,#${background} 650px)` : `background:#${background}`}
    }</style>`)
    return
  }
  // #94 I11: an image whose response comes only after `ms` (a slow CDN or a stalled request).
  if (page === '/slow-red.svg') {
    setTimeout(() => {
      response.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' })
      response.end('<svg xmlns="http://www.w3.org/2000/svg" width="280" height="95"><rect width="280" height="95" fill="#ff0000"/></svg>')
    }, Number(address.searchParams.get('ms')) || 0).unref()
    return
  }
  if (page === '/screenshot-fixture') {
    response.writeHead(200, { 'Content-Type': 'text/html' })
    response.end(`<!doctype html><title>Screenshot fixture</title><style>
      html, body { margin: 0 }
      body { height: 1600px; background: linear-gradient(#224488 0 45%, #228844 45% 55%, #882244 55%) }
      #target { position:absolute; left:40px; top:80px; width:180px; height:120px; background:#22aa44 }
    </style><div id="target"></div>`)
    return
  }
  if (page === '/access-fixture') {
    // One image from the page's own site and one from another site (localhost), without CORS headers.
    const port = request.headers.host.split(':')[1]
    response.writeHead(200, { 'Content-Type': 'text/html' })
    response.end(`<!doctype html><title>Access fixture</title><a href="/external.pdf?sampleKey=4">PDF</a><img src="/image/own.png?variant=original" alt="own">
      <img src="http://localhost:${port}/image/other.png?variant=original" alt="other">`)
    return
  }
  if (page === '/many-hosts') {
    // Images from 21 hosts: more than one access request (ACCESS_BATCH) covers.
    const port = request.headers.host.split(':')[1]
    response.writeHead(200, { 'Content-Type': 'text/html' })
    response.end(`<!doctype html><title>Many hosts</title>${Array.from({ length: 21 }, (_, index) =>
      `<img src="http://h${index + 1}.localhost:${port}/image/${index}.png?variant=original" alt="h${index + 1}">`).join('')}`)
    return
  }
  if (page === '/slow-access') {
    response.writeHead(200, { 'Content-Type': 'text/html' })
    response.end('<!doctype html><title>Slow access</title><img src="/slow-image" alt="slow">')
    return
  }
  if (page === '/slow-page') {
    setTimeout(() => {
      response.writeHead(200, { 'Content-Type': 'text/html' })
      response.end('<!doctype html><title>Slow page</title>')
    }, 8000)
    return
  }
  if (page === '/slow-image') {
    setTimeout(() => {
      response.writeHead(200, { 'Content-Type': 'image/png' })
      response.end(fixturePng)
    }, 8000)
    return
  }
  if (page === '/redirect') {
    setTimeout(() => {
      response.writeHead(302, { location: '/manual?private=omit' })
      response.end()
    }, 1000)
    return
  }
  // #74: CTA controls, concealed headings, a failed image and the robots header.
  if (page === '/profile-fixture') {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex' })
    response.end(`<!doctype html><title>Profile fixture</title><body><main><h1>Profil</h1>
      <section itemscope itemtype="https://schema.org/Product"><span itemprop="name">Tarif</span><span itemprop="price">200 Kč</span></section>
      <div hidden class="d3-tariff"><script type="application/json">{"token":"PRIVATE"}</script></div><h2 hidden>Skrytý</h2>
      <h2 style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)">Jen pro čtečky</h2>
      <a class="btn-primary" href="/order">Objednat</a><a href="/info">Více informací</a>
      <button aria-haspopup="dialog">Detail tarifu</button><div role="button" aria-expanded="false">Rozbalit</div>
      <form action="/send"><input name="email"><button>Odeslat</button></form>
      <img src="/profile-broken.png" alt="Rozbitý"><img srcset="/image/own.png?variant=original 1x" alt="Responzivní"></main>`)
    return
  }
  if (page === '/profile-broken.png') {
    response.writeHead(404, { 'Content-Type': 'image/png' })
    response.end()
    return
  }
  // #74: real public O2 tariff excerpts. As on www.o2.cz, a script's own request for the page is refused.
  if (page.startsWith('/o2-real/')) {
    const name = page.slice('/o2-real/'.length)
    if (!['oneplay', 'oneplay-hbo-max'].includes(name) || request.headers['sec-fetch-mode'] !== 'navigate') {
      response.writeHead(403)
      response.end()
      return
    }
    readFile(`scripts/fixtures/o2/${name}.html`).then((body) => {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
      response.end(body)
    })
    return
  }
  if (page === '/tariffs') {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    response.end(tariffFixture())
    return
  }
  const robots = page === '/open' ? '<meta name="robots" content="index, follow"><meta name="Googlebot" content="follow, NOINDEX">' :
    page === '/changed' ? '<meta name="robots" content="none">' :
    page === '/nofollow' ? '<meta name="robots" content="nofollow, max-snippet:20"><meta name="googlebot" content="all">' :
    page === '/manual' ? '' :
    '<meta name="bingbot" content="noindex"><meta name="robots" content="index, follow">'
  const canonical = page === '/canonical' ? '<link rel="canonical" href="/other">' : ''
  response.writeHead(200, { 'Content-Type': 'text/html' })
  response.end(`<!doctype html><title>Fixture ${page}</title>
    <meta name="description" content="Metadata ${page}">${robots}${canonical}
    <meta property="og:title" content="Social title ${page}">
    <meta name="og:description" content="Social description ${page}">
    <script type="application/ld+json">${JSON.stringify({ '@type': 'WebPage', name: `Structured fixture ${page}` })}</script><body>
    <script>document.body.innerHTML = '<h1>Rendered heading ${page}</h1>' +
      '<a href="/internal${page}">Internal fixture</a><a href="https://example.test/external${page}">External fixture</a>' +
      '<picture><source media="(max-width:0px)" srcset="/image${page}?variant=alternative"><source srcset="/image${page}?variant=original"><img src="/image${page}?variant=fallback" width="6" height="4" alt="Fixture ${page}"></picture>' +
      '<div style="display:none"><img src="/image${page}?variant=original" alt="Hidden duplicate"><img src="/hidden" alt="Hidden file"></div>' +
      '<img src="/missing"><div style="height:6000px"></div><img src="/empty" loading="lazy" width="12" height="8" alt="">'</script>
    <script>if (location.pathname === '/canonical') setTimeout(() => {
      const background = document.createElement('div')
      background.id = 'css-fixture'
      background.style.cssText = 'position:fixed;left:8px;top:8px;width:50px;height:40px;background-image:linear-gradient(transparent, transparent),url("/css-photo");background-repeat:no-repeat'
      document.body.append(background)
    }, 240)</script>`)
})
// O2-like tariff cards with JSON-LD: known matches, mismatches and an animated channel counter.
function tariffFixture() {
  const offer = (name, price, extra = {}) => ({ '@type': 'Offer', name, price, priceCurrency: 'CZK', availability: 'https://schema.org/InStock', ...extra })
  const property = (name, value) => ({ '@type': 'PropertyValue', name, value })
  const structured = [{
    '@context': 'https://schema.org/', '@type': 'ProductGroup', name: 'Tarify fixture', description: 'Skupina tarifů.',
    additionalProperty: [property('Zpětné přehrávání', 'Pořady lze sledovat až 7 dní zpětně.')],
    hasVariant: [{
      '@type': 'Product', name: 'Oneplay Komfort', description: 'Tarif Komfort se 66 kanály.',
      additionalProperty: [property('Počet kanálů', 'Tarif zahrnuje 66 televizních kanálů.'), property('Současné sledování', 'Sledování na 1 zařízení.'),
        property('Videotéka', 'Tarif obsahuje videotéku.')],
      offers: [offer('Oneplay Komfort – běžná cena', '199')],
    }, {
      '@type': 'Product', name: 'Oneplay tarif Extra Zábava s HBO Max', description: 'Rozšířený tarif.',
      additionalProperty: [property('Počet kanálů', 'Tarif zahrnuje 110 televizních kanálů.')],
      offers: [offer('Extra Zábava s HBO Max – běžná cena', '599'),
        offer('Extra Zábava s HBO Max – akční cena (sleva z běžné ceny 599 Kč)', '399', { validThrough: '2020-01-31T23:59:59+01:00' }),
        offer('Extra Zábava s HBO Max – cena v rámci balíčku O2 Spolu', '549'),
        offer('Extra Zábava s HBO Max – akční cena (sleva z běžné ceny O2 Spolu 549 Kč)', '349')],
    }],
  }, {
    '@context': 'https://schema.org/', '@type': 'FAQPage',
    mainEntity: [{ '@type': 'Question', name: 'Fixture otázka?', acceptedAnswer: { '@type': 'Answer', text: '<p>Fixture&nbsp;odpověď.</p>' } }],
  }]
  const price = (current, label, old = '') => `<div class="d3-tariff__price-comparison__box"><span>${old ? `<s>${old}</s>` : ''}<strong>${current}</strong></span><div class="d3-text"><p>${label}</p></div></div>`
  const card = (id, title, prices, features = '') => `<div class="d3-tariff" id="${id}"><div class="d3-tariff__row"><h3 class="d3-tariff__title">${title}</h3></div>
    <div class="d3-tariff__price-comparison">${prices}</div>${features}</div>`
  const channels = (count) => `<div class="d3-tariff__feature__item"><span class="d3-tariff__feature__item__number d3-show--number">${count}</span>
    <span class="d3-tariff__feature__item__title">Televizních kanálů</span></div><div class="d3-text"><p>Sledování na 1 zařízení</p></div>`
  return `<!doctype html><title>Fixture /tariffs</title>${structured.map((item) =>
    `<script type="application/ld+json">${JSON.stringify(item)}</script>`).join('')}<body>
    ${card('tariff-a1', 'Komfort', price('199&nbsp;Kč', 'samostatně') + price('Výhodněji', 'v O₂ Spolu'), channels(69))}
    ${card('tariff-a2', 'Extra Zábava + HBO Max', price('399 Kč', 'samostatně', '599 Kč') + price('249 Kč', 'v O₂ Spolu', '549 Kč'), channels(110))}
    ${card('tariff-a3', 'Oneplay na zkoušku', price('0 Kč', 'na 7 dní'))}
    <script>document.querySelectorAll('.d3-show--number').forEach((counter) => { counter.textContent = '0' })</script>`
}

await new Promise((done) => server.listen(0, '127.0.0.1', done))
const fixture = `http://127.0.0.1:${server.address().port}`
const profile = await mkdtemp(join(tmpdir(), 'axo-browser-'))
const browser = spawn(process.env.AXO_CHROME || 'google-chrome', [
  ...((process.env.AXO_SCREENSHOT_ONLY || process.env.AXO_PANEL_ONLY || process.env.AXO_RC_STAGE) ? ['--window-size=1000,700'] : ['--headless']), '--no-sandbox', '--disable-gpu', '--disable-background-networking',
  '--no-first-run', '--no-proxy-server', '--remote-debugging-pipe',
  '--enable-unsafe-extension-debugging', `--user-data-dir=${process.env.AXO_RC_ROOT ? join(process.env.AXO_RC_ROOT, 'active') : profile}`, 'about:blank',
], { stdio: ['ignore', 'ignore', 'inherit', 'pipe', 'pipe'] })

let xrayFixtureSession
/** #94 I12: tabs whose www.o2.cz requests get a generated page (session → html of the path). */
const generatedPages = new Map()
const requests = new Map()
const protocolEvents = new EventEmitter()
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
    } else if (event.method === 'Runtime.bindingCalled' || event.method === 'Target.detachedFromTarget') {
      protocolEvents.emit(event.method, event)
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
  if (generatedPages.has(sessionId)) {
    const png = /^\/-a\d+$/.test(url.pathname)
    return call('Fetch.fulfillRequest', {requestId:params.requestId,responseCode:200,
      responseHeaders:[{name:'Content-Type',value:png ? 'image/png' : 'text/html'}],
      body:(png ? fixturePng : Buffer.from(generatedPages.get(sessionId)(url))).toString('base64')},sessionId)
  }
  if (sessionId === xrayFixtureSession) {
    const png = /^\/-a\d+$/.test(url.pathname)
    return call('Fetch.fulfillRequest', {requestId:params.requestId,responseCode:200,
      responseHeaders:[{name:'Content-Type',value:png ? 'image/png' : 'text/html'}],
      body:(png ? fixturePng : Buffer.from(url.pathname === faqPath ? faqHtml : xrayHtml)).toString('base64')},sessionId)
  }
  assert(url.href.startsWith(appUrl))
  const filename = url.pathname.replace(/^\/AXO-App\/(?:next\/)?/, '') || 'index.html'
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

/**
 * Data Bridge starts without access to any website and asks the user per site. Without a display Chrome
 * cannot confirm its permission dialog, so the headless checks load a copy with access to the test sites
 * granted in advance, as after the user allowed them persistently. The dialog itself, refusal, session and
 * persistent access and removal are checked with the real manifest under Xvfb (checkSiteAccess).
 */
let bridgeCopies = 0
async function bridgeWithAccess(patterns = ['http://127.0.0.1/*']) {
  const copy = join(profile, `bridge-${++bridgeCopies}`)
  await cp(resolve('extension'), copy, { recursive: true })
  await writeFile(join(copy, 'manifest.json'), JSON.stringify({ ...manifest, host_permissions: patterns }))
  return copy
}

async function newTab(intercept = false) {
  const { targetId } = await call('Target.createTarget', { url: 'about:blank' })
  const { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true })
  if (intercept) {
    await call('Fetch.enable', { patterns: [{ urlPattern: appUrl + '*' }] }, sessionId)
  }
  return sessionId
}

async function newPage(url, intercept = false) {
  const sessionId = await newTab(intercept)
  await call('Page.navigate', { url }, sessionId)
  return sessionId
}

async function evaluate(sessionId, expression) {
  const { result, exceptionDetails } = await call('Runtime.evaluate',
    { expression, returnByValue: true }, sessionId)
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
  return result.value
}

/** Like evaluate, but waits for a promise returned by the expression. */
async function settle(sessionId, expression) {
  const { result, exceptionDetails } = await call('Runtime.evaluate',
    { expression, returnByValue: true, awaitPromise: true }, sessionId)
  if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text)
  return result.value
}

/** Reads whole object stores of a local IndexedDB database in the page, without upgrading or creating it. */
function readDatabase(session, name, stores) {
  return settle(session, `new Promise((resolve, reject) => {
    const request = indexedDB.open(${JSON.stringify(name)})
    request.onupgradeneeded = () => request.transaction.abort()
    request.onerror = () => resolve(null)
    request.onsuccess = () => {
      const db = request.result
      const stores = ${JSON.stringify(stores)}.filter((store) => db.objectStoreNames.contains(store))
      if (!stores.length) { db.close(); resolve({}); return }
      const transaction = db.transaction(stores)
      const reads = stores.map((store) => transaction.objectStore(store).getAll())
      transaction.oncomplete = () => { db.close(); resolve(Object.fromEntries(stores.map((store, index) => [store, reads[index].result]))) }
      transaction.onerror = () => reject(transaction.error)
    }
  })`)
}

let lastCheckpoint = 'starting Chrome'
async function until(check, label) {
  lastCheckpoint = label
  const end = Date.now() + 20000
  while (Date.now() < end) {
    if (await check()) return
    await delay(100)
  }
  throw new Error(`Timed out: ${label}`)
}

/** Applies or clears a viewport override and waits until the page has the new size and a fresh layout. */
async function setViewport(app, size) {
  const before = await evaluate(app, '[innerWidth, innerHeight].join()')
  if (size) await call('Emulation.setDeviceMetricsOverride', { ...size, deviceScaleFactor: 1, mobile: false }, app)
  else await call('Emulation.clearDeviceMetricsOverride', {}, app)
  await until(() => evaluate(app, size ? `innerWidth === ${size.width} && innerHeight === ${size.height}` : `[innerWidth, innerHeight].join() !== '${before}'`),
    'viewport resize')
  await settle(app, 'new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))')
}

async function checkDashboard(app) {
  for (const [width, height] of [[1366, 768], [1366, 657], [1280, 800], [1920, 1080], [360, 480]]) {
    await setViewport(app, { width, height })
    const layout = await evaluate(app, `(() => {
      const dashboard = document.querySelector('.dashboard')
      return {
        scrollHeight: document.documentElement.scrollHeight,
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
        dockTop: document.querySelector('nav.dock').getBoundingClientRect().top,
        dockBottom: document.querySelector('nav.dock').getBoundingClientRect().bottom,
        cards: [...dashboard.querySelectorAll('.widget-grid .db-tile')].map(card => {
          const { bottom, top, height } = card.getBoundingClientRect()
          return {
            title: card.querySelector('h2').textContent,
            links: card.querySelectorAll('a').length,
            unavailable: card.textContent.includes('V přípravě'),
            top, bottom, height,
          }
        }),
        quickLinks: [...document.querySelectorAll('nav[aria-label="Quick Tools"] a')].map(link => link.hash),
        dockLabels: [...document.querySelectorAll('nav[aria-label="Quick Tools"] a')].map(link => [link.getAttribute('aria-label'), link.innerText.trim()]),
        quickPanels: document.querySelectorAll('nav[aria-label="Quick Tools"]').length,
        fixed: [...dashboard.querySelectorAll('.db-fixed')].map(e=>e.getAttribute('aria-label')),
        grid: [dashboard.scrollHeight, dashboard.clientHeight, getComputedStyle(dashboard.querySelector('.widget-grid')).gap],
      }
    })()`)
    assert.deepEqual(layout.fixed, ['Axolotl Office','Čas','Datum'])
    assert.deepEqual(layout.cards.map(({title}) => title),
      ['Page Inspector','X-Ray','Preflight','Screenshot','PDF dokumenty','WebP Konvertor','AXO Editor','QR Generátor'])
    assert(layout.cards.every(card => !card.unavailable))
    assert.equal(layout.grid[2], '16px')
    if (width > 720) assert.equal(layout.grid[0], layout.grid[1])
    assert.deepEqual(layout.quickLinks, [
      '#/tools/images/converter', '#/tools/images/screenshot',
      '#/tools/images/editor', '#/tools/qr', '#/tools/pdf',
    ])
    assert.equal(layout.quickPanels, 1, 'The dock is the only Quick Tools navigation')
    assert.deepEqual(layout.dockLabels.map(([label]) => label), ['WebP Konvertor', 'Screenshot', 'Editor', 'QR Generátor', 'PDF dokumenty'])
    assert(layout.dockLabels.every(([, text]) => !text), 'The dock shows icons without permanent labels')
    assert(layout.dockBottom <= height, 'The dock is inside the viewport')
    assert(layout.cards.every(card => card.height > 70))
    if (layout.scrollWidth !== layout.clientWidth) console.log('Horizontal overflow at', width, await evaluate(app, `JSON.stringify([...document.querySelectorAll('body *')]
      .filter(e => e.getBoundingClientRect().right > document.documentElement.clientWidth + 1).slice(0, 8)
      .map(e => e.tagName + '.' + e.className + ' ' + Math.round(e.getBoundingClientRect().left) + '-' + Math.round(e.getBoundingClientRect().right)))`))
    assert.equal(layout.scrollWidth, layout.clientWidth, "Dashboard has no horizontal scroll")
    if (width > 720) {
      assert.equal(layout.scrollHeight, height, `Dashboard has no vertical scroll at ${width} × ${height}`)
      assert(layout.cards.every(card => card.bottom < layout.dockTop), 'The dock does not cover Dashboard widgets')
      await evaluate(app, `document.querySelector('.dashboard-office button').click()`)
      await evaluate(app, `document.querySelector('.db-menu[open] button').click()`)
      assert.equal(await evaluate(app, 'document.documentElement.scrollHeight'), height, 'Editing adds no scroll')
      await evaluate(app, `document.querySelector('.db-toolbar button.db-primary').click()`)
      await evaluate(app, `localStorage.removeItem("axo.dashboard.layout.v3")`)
    }
  }
  await setViewport(app)
  await evaluate(app, `document.querySelector('nav.dock a[href="#/tools/qr"]').click()`)
  await until(() => evaluate(app, `Boolean(document.querySelector('main section[aria-label="QR generátor"]:not([hidden])'))`), 'Quick Tools opens QR')
  await evaluate(app, `document.querySelector('header a[href="#/dashboard"]').click()`)
  await until(() => evaluate(app, 'Boolean(document.querySelector("main .dashboard"))'), 'return from Quick Tools')
  console.log('Verified Dashboard Core availability, Quick Tools route and no vertical scroll at all four reference desktop sizes.')
}

async function checkDashboardPersonalization(app) {
  const click = (label, scope = '.dashboard') => evaluate(app, `Array.from(document.querySelectorAll(${JSON.stringify(scope)} + ' button'))
    .find(button => (button.getAttribute('aria-label') || button.textContent.trim()) === ${JSON.stringify(label)}).click()`)
  const titles = () => evaluate(app, 'Array.from(document.querySelectorAll(".widget-grid > .db-tile"), item => item.dataset.id)')
  const geometry = () => evaluate(app, `[
    document.documentElement.scrollHeight,
    ...Array.from(document.querySelectorAll('.widget-grid > .db-fixed'), widget => {
      const { x, y, width, height } = widget.getBoundingClientRect()
      // Relative to the Dashboard: the same layout wherever the surrounding area is scrolled (#103).
      return [x, y - document.querySelector('.dashboard').getBoundingClientRect().top, width, height]
    })
  ]`)
  async function reload(expected) {
    const timeOrigin = await evaluate(app, 'performance.timeOrigin')
    await call('Page.reload', {}, app)
    await until(async () => await evaluate(app, `performance.timeOrigin !== ${timeOrigin}`) &&
      (await titles()).join() === expected.join(), 'Dashboard restored its saved layout after reload')
  }
  const original = await titles()
  const begin = async () => {
    await click('Přizpůsobit Dashboard', '.dashboard-office')
    await click('Přizpůsobit Dashboard', 'dialog[open]')
  }
  await setViewport(app, { width: 360, height: 480 })
  const mobile = await geometry()
  await begin()
  assert.deepEqual(await geometry(), mobile)
  await setViewport(app, {width:1366,height:768})
  const desktop = await geometry()
  assert.equal(await evaluate(app, 'document.querySelector(".dashboard-office button")'), null)
  const handles = 'document.querySelectorAll(".db-grip").length'
  assert.equal(await evaluate(app, handles), 8)
  assert.equal(await evaluate(app, 'document.querySelectorAll(".db-fixed button").length'), 0)
  assert.equal(await evaluate(app, 'document.querySelectorAll(".db-content[inert]").length'), 8)
  const center = (selector) => evaluate(app, `(() => {
    const box = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect()
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  })()`)
  const handle = '[data-id="screenshot"] .db-grip'
  // #103: in a short window the page scrolls under the fixed dock; bring the dragged rows into view first.
  await evaluate(app, `document.querySelector('.widget-grid').scrollIntoView({ block: 'start' })`)
  const from = await center(handle)
  const to = await center('[data-id="converter"]')
  // Headless Chrome occasionally drops the pointer capture between emulated mouse events, which ends the
  // gesture in the app; the whole press-and-move gesture is then repeated, as a person would.
  const highlighted = () => evaluate(app, 'document.querySelector("[data-drop-target]")?.dataset.id === "converter"')
  let dragging = false
  for (let attempt = 0; attempt < 3 && !dragging; attempt++) {
    if (attempt) {
      await call('Input.dispatchMouseEvent', { type: 'mouseReleased', ...from, button: 'left', clickCount: 1 }, app)
      await delay(200)
    }
    await call('Input.dispatchMouseEvent', { type: 'mouseMoved', ...from }, app)
    await call('Input.dispatchMouseEvent', { type: 'mousePressed', ...from, button: 'left', buttons: 1, clickCount: 1 }, app)
    await until(() => evaluate(app, `document.querySelector('${handle}').hasPointerCapture(1)`), 'Dashboard grip captured the mouse')
    for (let step = 0; step < 30 && !dragging; step++) {
      await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: to.x + (step % 2), y: to.y, button: 'left', buttons: 1 }, app)
      dragging = await highlighted()
      if (!dragging) await delay(100)
    }
  }
  assert(dragging, 'Dashboard drag highlighted its drop target')
  await call('Input.dispatchMouseEvent', { type: 'mouseReleased', ...to, button: 'left', clickCount: 1 }, app)
  await until(async () => (await titles())[3] === 'converter', 'Dashboard swap by drag')
  assert.equal((await titles())[5], 'screenshot')
  assert.deepEqual(await geometry(), desktop)
  await click('Zrušit','.db-toolbar')
  assert.deepEqual(await titles(),original)
  await begin()
  for (const id of ['screenshot','converter']) {
    await evaluate(app, `document.querySelector('[data-id="${id}"] .db-grip').focus()`)
    await call('Input.dispatchKeyEvent', { type: 'keyDown', key: ' ', code: 'Space', text: ' ', windowsVirtualKeyCode: 32 }, app)
    await call('Input.dispatchKeyEvent', { type: 'keyUp', key: ' ', code: 'Space', windowsVirtualKeyCode: 32 }, app)
    if (id === 'screenshot') await until(() => evaluate(app, `document.activeElement?.getAttribute('aria-pressed') === 'true'`), 'keyboard selected source widget')
  }
  await until(async () => (await titles())[3] === 'converter', 'Keyboard swap')
  assert.equal(await evaluate(app, 'localStorage.getItem("axo.dashboard.layout.v3")'), null)
  await click('Možnosti PDF dokumenty')
  await click('Odebrat z Dashboardu','dialog[open]')
  assert(!(await titles()).includes('pdf'))
  await click('Přidat widget','.db-toolbar')
  assert.equal(await evaluate(app, 'document.querySelectorAll(".db-library aside small").length'), 7)
  assert.deepEqual(await evaluate(app, 'Array.from(document.querySelectorAll(".db-sizes button"), b=>b.disabled)'),[false,false,true])
  await click('Přidat widget','dialog[open]')
  assert.equal(await evaluate(app, `document.querySelector('[data-id="pdf"]').dataset.size`), 'S')
  await click('Možnosti PDF dokumenty')
  await click('Změnit velikost','dialog[open]')
  assert.deepEqual(await evaluate(app, 'Array.from(document.querySelectorAll(".db-sizes button"), b=>b.disabled)'),[false,true,true])
  await click('Zpět k úpravám','dialog[open]')
  await click('Uložit změny','.db-toolbar')
  const changed = [...original]
  ;[changed[3],changed[5]] = [changed[5],changed[3]]
  await reload(changed)
  assert.equal(await evaluate(app, handles), 0)
  for(const confirm of [false,true]) {
    await click('Přizpůsobit Dashboard','.dashboard-office')
    await click('Obnovit výchozí rozložení','dialog[open]')
    await click(confirm ? 'Obnovit rozložení' : 'Zrušit','dialog[open]')
    assert.deepEqual(await titles(),confirm ? original : changed)
  }
  await reload(original)
  await evaluate(app, `localStorage.removeItem('axo.dashboard.layout.v3')
    localStorage.setItem('axo.dashboard.layout.v1', JSON.stringify(['qr', null, 'converter', 'search', 'editor']))`)
  await reload(['inspector','xray','preflight','qr','converter','editor','screenshot','pdf'])
  await evaluate(app, 'localStorage.removeItem("axo.dashboard.layout.v1")')
  await reload(original)
  await setViewport(app)
  console.log('Verified Dashboard editing, three fixed cards, pointer and keyboard moves, library, persistence, reset and migration.')
}

async function openTool(app, label) {
  const path = { 'Obrázky z webu': '/tools/images/web', 'Page Inspector': '/tools/seo/metadata', 'Obrázky': '/tools/images', QR: '/tools/qr',
    'Hledání': '/tools/search', 'Color Picker': '/tools/color-picker' }[label]
  assert(path, label)
  await evaluate(app, `location.hash = '#${path}'`)
  const screen = label === 'QR' ? 'QR generátor' : label === 'Obrázky z webu' ? 'Page Inspector' : label === 'Obrázky' ? 'WebP Konvertor' : label
  await until(() => evaluate(app, `location.hash === '#${path}' &&
    !!document.querySelector('main > section:not([hidden])[aria-label="${screen}"]')`), 'open ' + label)
}

/**
 * #94 I7 Basic UI: the gallery filters are statistics and selects. This sets the choice the former single filter offered
 * (all, visible, hidden, noAlt, emptyAlt, background); `data-image-filter` names the current one.
 */
function imageFilter(filter) {
  return `(() => {
    const panel = document.querySelector('[data-web-images]')
    panel.querySelector('[data-image-reset]').click()
    const filter = ${JSON.stringify(filter)}
    if (filter === 'all') return
    const select = panel.querySelector('select[aria-label="' + (filter === 'visible' || filter === 'hidden' ? 'Viditelnost' : 'ALT') + '"]')
    select.value = filter
    select.dispatchEvent(new Event('change', { bubbles: true }))
  })()`
}

/** #94 I7: the text of each listed image's detail panel, opened one after another (the facts live in the detail). */
async function imageDetails(app) {
  const count = await evaluate(app, `document.querySelectorAll('[data-web-images] article .image-card-open').length`)
  const texts = []
  for (let index = 0; index < count; index++) {
    await evaluate(app, `(() => { const open = document.querySelectorAll('[data-web-images] article .image-card-open')[${index}]
      if (!open.closest('article').hasAttribute('aria-current')) open.click() })()`)
    await until(() => evaluate(app, `!!document.querySelector('[data-image-detail]')`), 'image detail')
    texts.push(await evaluate(app, `document.querySelector('[data-image-detail]').innerText`))
  }
  await evaluate(app, `document.querySelector('[data-image-detail] button[aria-label="Zavřít detail"]')?.click()`)
  return texts.join('\n')
}

/** #103: the dock chooses the image tool; there is no second tab bar. */
async function imageTool(app, label) {
  const path = { Konvertor: 'converter', Screenshot: 'screenshot', 'Úpravy': 'editor' }[label]
  await evaluate(app, `document.querySelector('nav.dock a[href="#/tools/images/${path}"]').click()`)
  await until(() => evaluate(app, `document.querySelector('main > .screen:not([hidden])')?.dataset.imageTool === ${JSON.stringify(label)}`), 'image tool ' + label)
}

/** #103: one shell for every screen — fixed bands, a workspace that starts at y = 136 and keeps the same edges. */
async function checkLayout() {
  const app = await newPage(appUrl, true)
  await until(() => evaluate(app, 'Boolean(document.querySelector("main .dashboard"))'), 'layout app load')
  const screens = ['/dashboard', '/tools/images/converter', '/tools/images/screenshot', '/tools/images/editor',
    '/tools/qr', '/tools/pdf', '/inspector', '/preflight', '/xray', '/workspace', '/settings', '/tools/search']
  const measure = () => evaluate(app, `(() => {
    const screen = document.querySelector('main > .screen:not([hidden])')
    const body = screen?.querySelector(':scope > .screen-body').getBoundingClientRect()
    const footer = document.querySelector('.app-footer').getBoundingClientRect()
    return {
      header: document.querySelector('.app-header').getBoundingClientRect().height,
      title: screen?.querySelector(':scope > .screen-header').getBoundingClientRect().height,
      top: body?.top, height: body?.height, left: body?.left, right: body?.right,
      footerTop: footer.top, footerBottom: footer.bottom,
      scroll: document.documentElement.scrollHeight, width: document.documentElement.scrollWidth,
    }
  })()`)
  for (const [width, height] of [[1366, 768], [1440, 900], [1920, 1080]]) {
    await setViewport(app, { width, height })
    let edges
    for (const path of screens) {
      await evaluate(app, `location.hash = '#${path}'`)
      await until(() => evaluate(app, `location.hash === '#${path}' && !!document.querySelector('main > .screen:not([hidden]) > .screen-body')`), 'screen ' + path)
      const box = await measure()
      assert.equal(box.header, 64, `header height ${path} ${width}`)
      assert.equal(box.title, 72, `title band ${path} ${width}`)
      assert.equal(box.top, 136, `workspace starts at y = 136 on ${path} at ${width} × ${height}`)
      assert.equal(box.height, height - 224, `workspace height on ${path} at ${width} × ${height}`)
      assert.equal(box.footerBottom, height, `footer stays at the bottom on ${path}`)
      assert.equal(box.scroll, height, `the page itself does not scroll on ${path} at ${width} × ${height}`)
      assert.equal(box.width, width, `no horizontal scroll on ${path} at ${width}`)
      edges ??= [box.left, box.right]
      assert.deepEqual([box.left, box.right], edges, `workspace edges match on ${path} at ${width}`)
    }
  }
  // Below 584 px of height the page scrolls and the dock stays reachable.
  await setViewport(app, { width: 1280, height: 520 })
  await evaluate(app, `location.hash = '#/tools/qr'`)
  await until(() => evaluate(app, `!!document.querySelector('main > .screen[aria-label="QR generátor"]:not([hidden])')`), 'short window QR')
  const short = await measure()
  // #103 review: header and dock keep their rows; the area between them scrolls as one and never runs under the dock.
  assert.equal(short.scroll, 520, 'a short window does not scroll the page itself')
  assert.equal(short.footerBottom, 520, 'the dock stays visible in a short window')
  assert(await evaluate(app, `(() => { const main = document.querySelector('main')
    return main.scrollHeight > main.clientHeight && document.querySelector('.app-footer').getBoundingClientRect().top >= main.getBoundingClientRect().bottom - 0.5 })()`),
    'the content scrolls between header and dock without running under the dock')
  await setViewport(app)
  console.log('Verified the #103 shell: 64 / 72 / workspace / 88 bands, y = 136, equal edges and the short-window fallback.')
}

async function checkRoutes() {
  const path = '/tools/seo/og'
  const app = await newPage(appUrl + '#' + path, true)
  const active = (label) => until(() => evaluate(app,
    `document.querySelector('main > .screen:not([hidden])')?.dataset.imageTool === ${JSON.stringify(label)}`),
  `active route for ${label}`)
  await until(() => evaluate(app, `Boolean(document.querySelector('section[aria-label="Page Inspector"][data-detail="Social"]'))`), 'OG bookmark opens Inspector Social')
  await call('Page.reload', {}, app)
  await until(() => evaluate(app, `Boolean(document.querySelector('section[aria-label="Page Inspector"][data-detail="Social"]'))`), 'OG bookmark opens Inspector Social')
  await openTool(app, 'Obrázky')
  await imageTool(app, 'Screenshot')
  assert.equal(await evaluate(app, 'location.hash'), '#/tools/images/screenshot')
  await evaluate(app, 'history.back()')
  // #103: the bare images route has no tab bar to leave unselected; it opens the converter.
  await until(() => evaluate(app, 'location.hash === "#/tools/images"'), 'Back to Images')
  await active('Konvertor')
  await evaluate(app, 'history.forward()')
  await active('Screenshot')
  await openTool(app, 'Color Picker')
  assert(await evaluate(app, `Boolean(document.querySelector('main section[aria-label="Color Picker"] button[aria-controls]'))`))
  await evaluate(app, 'location.hash = "#/missing"')
  await until(() => evaluate(app, 'Boolean(document.querySelector("main .dashboard"))'), 'unknown route fallback')
  console.log('Routes opened on direct load and reload, Back and Forward restored tabs, and Tools and unknown paths resolved.')
}

async function checkHeaderClock() {
  const app = await newTab(true)
  await call('Page.enable', {}, app)
  await call('Emulation.setTimezoneOverride', { timezoneId: 'America/St_Johns' }, app)
  await call('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      const RealDate = Date
      const midnight = RealDate.parse('2026-12-08T00:00:00-03:30')
      const startsAt = performance.now()
      window.Date = class HeaderTestDate extends RealDate {
        constructor(...args) { super(...(args.length ? args : [Date.now()])) }
        static now() { return Math.floor(midnight - 5000 + performance.now() - startsAt) }
      }
    })()`,
  }, app)
  await call('Page.navigate', { url: appUrl }, app)
  const clock = 'header .header-clock'
  const parts = () => evaluate(app, `Array.from(document.querySelectorAll('${clock} span'), span => span.textContent)`)
  await until(async () => (await parts()).length === 2, 'header clock loaded')
  assert.equal(await evaluate(app, 'Date.name'), 'HeaderTestDate')
  assert.deepEqual(await parts(), ['23:59', 'Po, 7. 12. 2026'])
  const clockBox = () => evaluate(app, `(() => {
    const node = document.querySelector('${clock}')
    return [node.offsetLeft, node.offsetWidth, getComputedStyle(node).fontVariantNumeric]
  })()`)
  const before = await clockBox()
  assert.equal(before[2], 'tabular-nums')
  await until(async () => (await parts())[0] === '00:00', 'clock updated across local midnight without a reload')
  assert.deepEqual(await parts(), ['00:00', 'Út, 8. 12. 2026'])
  assert.deepEqual(await clockBox(), before)

  for (const screen of ['Page Inspector', 'Obrázky', 'QR', 'Hledání', 'Workspace', 'Settings', 'Dashboard']) {
    const section = { QR: 'QR generátor', 'Obrázky': 'WebP Konvertor', Settings: 'Nastavení AXO', Dashboard: 'Přehled AXO' }[screen] ?? screen
    if (['Workspace', 'Settings', 'Dashboard'].includes(screen)) {
      await evaluate(app, `Array.from(document.querySelectorAll('.app-header a.nav-item, .app-header a.nav-icon'))
        .find(link => link.textContent.trim() === ${JSON.stringify(screen === 'Settings' ? 'Nastavení' : screen)}).click()`)
    } else await openTool(app, screen)
    await until(() => evaluate(app, `document.querySelector('main > section:not([hidden])')?.getAttribute('aria-label') === ${JSON.stringify(section)}`),
      `visible ${screen}`)
    assert.deepEqual(await parts(), ['00:00', 'Út, 8. 12. 2026'])
    // #103: every screen names itself in the 72 px title band.
    assert.equal(await evaluate(app, 'Boolean(document.querySelector("main > section:not([hidden]) h1"))'), true)
  }
  // #103: the header is one 64 px row at every width; narrow windows scroll the navigation instead of wrapping.
  for (const [width, heightLimit] of [[360, 64], [480, 64], [540, 64], [541, 64], [1280, 64]]) {
    await call('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false }, app)
    const [height, right, overlap] = await evaluate(app, `(() => {
      const actions = document.querySelector('.header-actions').getBoundingClientRect()
      const lastTab = document.querySelector('header nav.main-nav, header nav').getBoundingClientRect()
      return [
        document.querySelector('.app-header').getBoundingClientRect().height,
        document.querySelector('${clock}').getBoundingClientRect().right,
        lastTab.top < actions.bottom && lastTab.bottom > actions.top && lastTab.right > actions.left,
      ]
    })()`)
    assert(height <= heightLimit, `header grew at ${width}px (${height}px)`)
    assert(right <= width, `clock overflowed the header at ${width}px`)
    assert(!overlap, `navigation overlapped the header actions at ${width}px`)
  }
  console.log('Verified Czech device-local date and time, automatic midnight rollover, header sizing and clock visibility across screens.')
}

async function checkConverter(url = appUrl) {
  const app = await newPage(url, url === appUrl)
  const click = (name, within = 'body') => evaluate(app,
    `Array.from(document.querySelector(${JSON.stringify(within)}).querySelectorAll('button'))
      .find(button => button.textContent.trim() === ${JSON.stringify(name)} || button.ariaLabel === ${JSON.stringify(name)}).click()`)
  await until(() => evaluate(app, 'Boolean(document.querySelector("main .dashboard"))'), 'converter app load')
  await checkDashboard(app)
  await checkDashboardPersonalization(app)
  await openTool(app, 'Obrázky')
  await imageTool(app, 'Konvertor')
  assert.equal(await evaluate(app, 'document.querySelector("input[type=range]").value'), '85')
  assert.equal(await evaluate(app, 'document.querySelector(".url-trigger").ariaLabel'), 'Vyberte stránku')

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

  await openTool(app, 'Obrázky z webu')
  await openTool(app, 'Obrázky')
  await imageTool(app, 'Konvertor')
  assert.equal(await evaluate(app, 'document.querySelectorAll("article").length'), 4)
  await evaluate(app, `Array.from(document.querySelectorAll('label'))
    .find(label => label.textContent.trim() === 'Změnit rozměry').querySelector('input').click()`)
  await evaluate(app, `(() => {
    const input = document.querySelector('[data-webp] input[name=width]')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '6')
    input.dispatchEvent(new InputEvent('input', { bubbles: true }))
  })()`)
  await openTool(app, 'Obrázky')
  assert.equal(await evaluate(app, 'document.querySelector("main > .screen:not([hidden])").dataset.imageTool'), 'Konvertor')
  await openTool(app, 'Page Inspector')
  await openTool(app, 'Obrázky')
  await imageTool(app, 'Konvertor')
  assert.equal(await evaluate(app, 'document.querySelector("[data-webp] input[name=width]").value'), '6')
  assert.equal(await evaluate(app, 'document.querySelectorAll("article").length'), 4)
  await click('Převést vše')
  await until(() => evaluate(app, 'document.querySelectorAll("article input").length === 3'), 'three valid WebP results')
  assert(await evaluate(app, 'document.querySelector("article [role=status]").textContent === "Převedeno"'))
  assert(await evaluate(app, 'Array.from(document.querySelectorAll("article [role=alert]")).length === 1'))
  assert(await evaluate(app, 'document.querySelector("article").textContent.includes("6 × 4 px")'))
  await click('Porovnat', 'article')
  // Decoding can finish before ResizeObserver gives the comparison layers their first size.
  await until(() => evaluate(app, `(() => {
    const images = Array.from(document.querySelectorAll('dialog[open] img'))
    return images.map(img => img.naturalWidth).join(',') === '12,6' && images.every(img => img.width > 0)
  })()`), 'decoded and laid out original and resized previews')
  await evaluate(app, `(() => {
    const range = document.querySelector('dialog[open] input[aria-label="Původní / WebP"]')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(range,'25')
    range.dispatchEvent(new Event('input',{bubbles:true}))
  })()`)
  assert(await evaluate(app, `(() => {
    const [a,b] = document.querySelectorAll('dialog[open] img')
    const bounds = img => JSON.stringify(img.getBoundingClientRect())
    return a.width > 0 && bounds(a) === bounds(b) && a.parentElement.style.clipPath.includes("75%") &&
      b.parentElement.style.clipPath.includes("25%")
  })()`), 'WebP comparison must align the two image bounds and clip at 25%')
  await click('Přiblížit', 'dialog[open]')
  assert(await evaluate(app, 'document.querySelector("dialog[open]").textContent.includes("200 %")'))
  await click('Přizpůsobit', 'dialog[open]')
  await click('Zavřít', 'dialog[open]')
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

  // SVG files (common for icons on O2.cz) are rasterized; createImageBitmap alone cannot decode them.
  await click('Odstranit vše')
  await evaluate(app, `(() => {
    const transfer = new DataTransfer()
    transfer.items.add(new File(['<svg xmlns="http://www.w3.org/2000/svg" width="40" height="20"><rect width="40" height="20" fill="#e00"/></svg>'], 'ikona.svg', { type: 'image/svg+xml' }))
    transfer.items.add(new File(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="5"/></svg>'], 'bez-rozmeru.svg', { type: '' }))
    document.querySelector('input[type=file]').parentElement.dispatchEvent(new DragEvent('drop', { dataTransfer: transfer, bubbles: true, cancelable: true }))
  })()`)
  await until(() => evaluate(app, 'document.querySelectorAll("article").length === 2 && document.body.textContent.includes("40 × 20 px") && document.body.textContent.includes("150 × 150 px")'), 'SVG files inspected')
  await click('Převést vše')
  await until(() => evaluate(app, 'Array.from(document.querySelectorAll("article [role=status]")).filter(item => item.textContent === "Převedeno").length === 2'), 'SVG files converted')
  assert(await evaluate(app, 'document.querySelector("article").textContent.includes("WebP · 6 × 3 px")'))
  // Decode the actual converted alpha channel and verify Chrome emitted a lossless bitstream.
  await click('Odstranit vše')
  const toggle = label => evaluate(app, `[...document.querySelectorAll('label')].find(l => l.textContent.trim() === '${label}').querySelector('input').click()`)
  await toggle('Změnit rozměry')
  await toggle('Bezztrátová komprese')
  await evaluate(app, `(() => {
    const transfer = new DataTransfer()
    transfer.items.add(new File(['<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="4" height="8" fill="#204080"/></svg>'], 'alpha.svg', {type:'image/svg+xml'}))
    document.querySelector('input[type=file]').parentElement.dispatchEvent(new DragEvent('drop', {dataTransfer:transfer, bubbles:true}))
  })()`)
  await until(() => evaluate(app, 'document.querySelector("article [role=status]")?.textContent === "Připraveno"'), 'transparent input')
  for (const alpha of [true,false]) {
    await until(() => evaluate(app, 'document.querySelector("article img")?.naturalWidth === 8'), 'alpha input preview')
    const previous = await evaluate(app, 'document.querySelector("article img")?.src')
    if (!alpha) await toggle('Zachovat průhlednost')
    await click('Převést vše')
    await until(() => evaluate(app, `document.querySelector('article [role=status]')?.textContent === 'Převedeno' &&
      document.querySelector('article img')?.src !== ${JSON.stringify(previous)} && document.querySelector('article img')?.naturalWidth === 8`), 'lossless preview')
    const decoded = await settle(app, `(async () => {
      const img = document.querySelector('article img')
      const ctx = document.createElement('canvas').getContext('2d')
      ctx.drawImage(img, 0, 0)
      const bytes = new DataView(await (await fetch(img.src)).arrayBuffer())
      let offset = 12
      while (offset + 8 <= bytes.byteLength && ![0x5650384c,0x56503820].includes(bytes.getUint32(offset))) {
        const size = bytes.getUint32(offset+4,true)
        offset += 8 + size + size % 2
      }
      return [String.fromCharCode(...new Uint8Array(bytes.buffer,offset,4)),
        [...ctx.getImageData(0,0,1,1).data], [...ctx.getImageData(7,0,1,1).data]]
    })()`)
    assert.deepEqual(decoded, ['VP8L',[32,64,128,255],alpha ? [0,0,0,0] : [255,255,255,255]])
  }
  await checkWebpComparison({ app, click, call, evaluate, settle, until })
  await checkWebpBatch({ app, click, toggle, evaluate, settle, until, setViewport })
  console.log('Offline converter: selected and dropped files, verified WebP and ZIP downloads, resizing, rename, SVG input, and isolated errors.')
}

async function drawInEditor(app, x1, y1, x2 = x1, y2 = y1) {
  const { left, top, sx, sy } = await evaluate(app, `(() => {
    const canvas = document.querySelector('[data-editor]:not([hidden]) canvas')
    const view = canvas.closest('.ed-stage')
    if (canvas.offsetHeight > view.clientHeight) {
      view.scrollTop = canvas.offsetHeight * ${y1} / canvas.height - view.clientHeight / 2
    }
    const rect = canvas.getBoundingClientRect()
    return { left: rect.left, top: rect.top, sx: rect.width / canvas.width, sy: rect.height / canvas.height }
  })()`)
  await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: left + x1 * sx, y: top + y1 * sy, button: 'left', clickCount: 1 }, app)
  await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: left + x2 * sx, y: top + y2 * sy, buttons: 1 }, app)
  await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: left + x2 * sx, y: top + y2 * sy, button: 'left', clickCount: 1 }, app)
}

async function checkEditor(url = appUrl) {
  const app = await newPage(url, url === appUrl)
  const click = (name) => evaluate(app, `Array.from(document.querySelectorAll('button'))
    .find(button => (button.ariaLabel ?? button.textContent.trim()) === ${JSON.stringify(name)} && button.getBoundingClientRect().width > 0).click()`)
  const panel = '.screen[data-image-tool]:not([hidden])'
  const canvas = `${panel} canvas`
  const dimensions = () => evaluate(app, `(() => {
    const canvas = document.querySelector('${canvas}')
    return canvas && [canvas.width, canvas.height]
  })()`)
  const sizeIs = (w, h) => async () => (await dimensions())?.join(',') === `${w},${h}`
  const colorAt = (x, y) => evaluate(app, `Array.from(document.querySelector('${canvas}')
    .getContext('2d').getImageData(${x}, ${y}, 1, 1).data)`)
  const pixels = () => evaluate(app, `document.querySelector('${canvas}').toDataURL()`)
  const pointer = (...points) => drawInEditor(app, ...points)
  await until(() => evaluate(app, 'Boolean(document.querySelector("main .dashboard"))'), 'editor app load')
  await setViewport(app, { width: 1366, height: 768 })
  await openTool(app, 'Obrázky')
  await imageTool(app, 'Úpravy')
  const png = await evaluate(app, `(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 120
    canvas.height = 80
    const context = canvas.getContext('2d')
    for (const [color, x, y] of [['#f00', 0, 0], ['#0f0', 60, 0], ['#00f', 0, 40], ['#fff', 60, 40]]) {
      context.fillStyle = color
      context.fillRect(x, y, 60, 40)
    }
    return canvas.toDataURL('image/png').split(',')[1]
  })()`)
  await evaluate(app, `(() => {
    const transfer = new DataTransfer()
    const bytes = Uint8Array.from(atob(${JSON.stringify(png)}), ch => ch.charCodeAt(0))
    transfer.items.add(new File([bytes], 'editor-original.png', { type: 'image/png' }))
    document.querySelector('${panel} .widget').dispatchEvent(new DragEvent('drop', {
      dataTransfer: transfer, bubbles: true, cancelable: true,
    }))
  })()`)
  await until(sizeIs(120, 80), 'local drop loaded')
  assert(await evaluate(app, `(() => {
    const editor = document.querySelector('[data-editor]')
    const bounds = editor.querySelector('.screen-body').getBoundingClientRect()
    const rail = editor.querySelector('.ed-rail')
    return rail.children.length === 10 && bounds.top === 136 &&
      bounds.bottom <= document.querySelector('.app-footer').getBoundingClientRect().top &&
      ['.ed-actions','.ed-rail','.ed-options','.ed-stage'].every(sel => {
        const node = editor.querySelector(sel)
        return node.scrollWidth <= node.clientWidth && node.scrollHeight <= node.clientHeight
      })
  })()`), '1366 × 768 editor tools and actions fit above the dock')
  const press = async (key, windowsVirtualKeyCode) => {
    const event = { key, code: key, windowsVirtualKeyCode }
    await call('Input.dispatchKeyEvent', { ...event, type: 'keyDown', text: key === 'Enter' ? '\r' : '' }, app)
    await call('Input.dispatchKeyEvent', { ...event, type: 'keyUp' }, app)
  }
  const rail = '[data-editor] .ed-rail button'
  const tip = '[data-editor] [role=tooltip]'
  for (const mode of ['hover', 'keyboard']) {
    if (mode === 'keyboard') await evaluate(app, `Array.from(document.querySelectorAll('[data-editor] .ed-actions button')).at(-1).focus()`)
    for (let i = 0; i < 10; i++) {
      const button = `document.querySelectorAll('${rail}')[${i}]`
      if (mode === 'keyboard') await press('Tab', 9)
      else await call('Input.dispatchMouseEvent', { type: 'mouseMoved', ...await clickPoint(app, button) }, app)
      assert(await settle(app, `new Promise(resolve => requestAnimationFrame(() => {
        const button = ${button}, label = document.querySelector('${tip}')
        const icon = button.getBoundingClientRect(), box = label?.getBoundingClientRect()
        resolve(Boolean(button.ariaLabel && !button.title && label?.textContent === button.ariaLabel &&
          box.left >= icon.right && Math.abs(box.top + box.bottom - icon.top - icon.bottom) < 2))
      }))`), `immediate tool label ${i} on ${mode}`)
    }
    if (mode === 'keyboard') await press('Tab', 9)
    else await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 }, app)
    await until(() => evaluate(app, `!document.querySelector('${tip}')`), 'tool label hidden on exit')
  }
  assert.deepEqual(await colorAt(10, 10), [255, 0, 0, 255])
  await click('Převrácení')
  await click('Převrátit vodorovně')
  assert.deepEqual(await colorAt(10, 10), [0, 255, 0, 255])
  await click('Převrátit svisle')
  assert.deepEqual(await colorAt(10, 10), [255, 255, 255, 255])
  await openTool(app, 'Obrázky')
  assert.equal(await evaluate(app, 'document.querySelector("main > .screen:not([hidden])").dataset.imageTool'), 'Konvertor')
  await imageTool(app, 'Úpravy')
  assert.deepEqual(await colorAt(10, 10), [255, 255, 255, 255])
  await click('Zpět')
  assert.deepEqual(await colorAt(10, 10), [0, 255, 0, 255])
  await click('Vpřed')
  assert.deepEqual(await colorAt(10, 10), [255, 255, 255, 255])
  await click('Obnovit originál')
  assert.deepEqual(await colorAt(10, 10), [255, 0, 0, 255])
  await click('Otočení')
  await click('Otočit vpravo')
  await until(sizeIs(80, 120), 'rotation')
  assert.deepEqual(await colorAt(10, 10), [0, 0, 255, 255])
  await click('Okraje')
  await click('Přidat okraj')
  await until(sizeIs(120, 160), 'border dimensions')
  assert.deepEqual(await colorAt(2, 2), [23, 23, 23, 255])
  await click('Obnovit originál')
  await click('Rozmazání')
  await pointer(48, 20, 72, 35)
  assert((await colorAt(59, 27))[1] > 0)
  assert.deepEqual(await colorAt(59, 10), [255, 0, 0, 255])
  const blurred = await pixels()
  await click('Pixelizace')
  assert.notEqual(await pixels(), blurred)
  assert.deepEqual(await colorAt(59, 10), [255, 0, 0, 255])
  await click('Odebrat vybranou oblast')
  assert.deepEqual(await colorAt(59, 27), [255, 0, 0, 255])
  await click('Vpřed')
  assert((await colorAt(59, 27))[1] > 0)
  await click('Zvýraznění')
  await pointer(5, 5, 25, 25)
  assert((await colorAt(10, 10))[0] < 255)
  for (const tool of ['Obdélník', 'Elipsa', 'Šipka', 'Text']) {
    await click(tool)
    if (tool === 'Text') {
      await evaluate(app, `(() => {
        const input = document.querySelector('${panel} input[maxlength]')
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'AXO')
        input.dispatchEvent(new InputEvent('input', { bubbles: true }))
      })()`)
    }
    const before = await pixels()
    await pointer(35, 40, 100, 70)
    assert.notEqual(await pixels(), before, tool)
  }
  const annotated = await pixels()
  await click('Ořez')
  await click('1 : 1')
  await click('Zrušit ořez')
  assert.equal(await pixels(), annotated)
  await click('Ořez')
  await pointer(20, 10, 100, 70)
  assert(await sizeIs(120, 80)(), 'selection alone does not crop')
  await click('Potvrdit ořez')
  await until(sizeIs(80, 60), 'crop')
  await imageTool(app, 'Screenshot')
  await imageTool(app, 'Úpravy')
  assert(await sizeIs(80, 60)())
  await click('Zpět')
  assert(await sizeIs(120, 80)())
  await click('Vpřed')
  assert(await sizeIs(80, 60)())

  const downloads = join(profile, 'edits')
  await mkdir(downloads)
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads })
  await click('Stáhnout výsledek')
  const path = join(downloads, 'editor-original-uprava.png')
  await until(async () => {
    try { return (await readFile(path)).length > 8 } catch { return false }
  }, 'edited PNG download')
  const result = await readFile(path)
  assert.equal(result.toString('hex', 0, 8), '89504e470d0a1a0a')
  assert.equal(result.readUInt32BE(16), 80)
  assert.equal(result.readUInt32BE(20), 60)
  const exportedPixels = await settle(app, `(async () => {
    const image = new Image()
    image.src = 'data:image/png;base64,${result.toString('base64')}'
    await image.decode()
    const ctx = document.createElement('canvas').getContext('2d')
    ctx.drawImage(image, 0, 0)
    return [17, 0].map(y => Array.from(ctx.getImageData(39,y,1,1).data))
  })()`)
  assert.deepEqual(exportedPixels, [await colorAt(39,17),[255,0,0,255]], 'mask and untouched pixels survive cropped PNG export')
  assert(exportedPixels[0][1] > 0, 'cropped PNG contains the pixelated region at its shifted position')
  await click('Do WebP konvertoru')
  await until(() => evaluate(app, `Boolean(document.querySelector('${panel} article'))`), 'edited file transferred')
  await click('Převést vše')
  await until(() => evaluate(app, `document.querySelector('${panel} article')?.textContent.includes('Převedeno')`), 'edited input converted')
  assert(await evaluate(app, `document.querySelector('${panel} article').textContent.includes('80 × 60 px')`))
  assert.equal(await evaluate(app, `document.querySelector('${panel} article h3').textContent`), 'editor-original.png')
  await evaluate(app, `document.querySelector('${panel} article button[aria-label="Otevřít WebP v AXO Editoru"]').click()`)
  await until(sizeIs(80, 60), 'converted result opened')
  await click('Obnovit originál')
  await until(sizeIs(120, 80), 'original is still available after transfer')
  assert.deepEqual(await colorAt(10, 10), [255, 0, 0, 255])

  const { root } = await call('DOM.getDocument', {}, app)
  const { nodeId } = await call('DOM.querySelector', { nodeId: root.nodeId, selector: `${panel} input[type=file]` }, app)
  await call('DOM.setFileInputFiles', { nodeId, files: [path] }, app)
  await until(sizeIs(80, 60), 'local file selection works')
  assert.equal(await evaluate(app, `document.querySelector('${panel} select').options.length`), 3)
  const selectImage = index => evaluate(app, `(() => {
    const select = document.querySelector('[data-editor] select')
    select.selectedIndex = ${index}
    select.dispatchEvent(new Event('change', {bubbles:true}))
  })()`)
  await selectImage(0)
  await until(async () => await sizeIs(80, 60)() && await pixels() !== 'data:,', 'first draft loaded')
  await click('Zpět')
  await until(async () => await pixels() === annotated, 'first draft retains annotation history')
  await selectImage(2)
  await until(sizeIs(80, 60), 'independent file selection')
  await click('Odebrat')
  await until(sizeIs(120, 80), 'removal returns to restored original')
  await selectImage(0)
  await until(async () => await pixels() === annotated, 'return to annotated draft')
  const selectedName = () => evaluate(app, "document.querySelector('[data-editor] select option:checked').textContent")
  const rename = async text => {
    await click('Přejmenovat obrázek')
    await until(() => evaluate(app, `document.activeElement.matches('dialog[open] input') &&
      document.activeElement.value === 'editor-original'`), 'rename original stem')
    await call('Input.insertText', { text }, app)
  }
  const closed = () => until(() => evaluate(app, `!document.querySelector('dialog[aria-label="Přejmenovat obrázek"]')`), 'rename closed')
  await rename('   ')
  await press('Enter', 13)
  assert(await evaluate(app, `!!document.querySelector('dialog[open] input[aria-invalid=true]')`))
  await press('Escape', 27)
  await closed()
  assert.equal(await selectedName(), 'editor-original.png')
  await rename('HBO Max.PNG')
  await press('Enter', 13)
  await closed()
  assert.equal(await selectedName(), 'HBO Max')
  assert.equal(await pixels(), annotated)
  await click('Vpřed')
  await until(sizeIs(80, 60), 'rename retains redo history')
  await selectImage(1)
  await until(sizeIs(120, 80), 'other draft with identical source name')
  assert.equal(await selectedName(), 'editor-original.png')
  await selectImage(0)
  await until(sizeIs(80, 60), 'renamed image reselected')
  assert.equal(await selectedName(), 'HBO Max')
  await click('Stáhnout výsledek')
  await until(() => readFile(join(downloads, 'HBO Max.png')).then(bytes => bytes.equals(result), () => false), 'same PNG with custom name')
  await click('Do WebP konvertoru')
  const card = `Array.from(document.querySelectorAll('${panel} article')).find(a => a.querySelector('h3')?.textContent === 'HBO Max.png')`
  await until(() => evaluate(app, `Boolean(${card})`), 'renamed converter input')
  await click('Převést vše')
  await until(() => evaluate(app, `${card}.querySelector('input[aria-label="Výstupní název"]')?.value === 'HBO Max'`), 'renamed WebP')
  await evaluate(app, `${card}.querySelector('button[aria-label="Stáhnout WebP"]').click()`)
  await until(() => readFile(join(downloads, 'HBO Max.webp')).then(bytes => bytes.toString('ascii', 8, 12) === 'WEBP', () => false), 'named WebP download')
  await imageTool(app, 'Úpravy')
  console.log('Verified instant tool labels on hover and Tab, per-image rename, redo and named PNG/WebP downloads.')
  await settle(app, `(async () => {
    const tall = document.createElement('canvas')
    tall.width = 1200
    tall.height = 4800
    const file = new File([await new Promise(r=>tall.toBlob(r))], 'long.png', {type:'image/png'})
    const transfer = new DataTransfer()
    transfer.items.add(file)
    document.querySelector('[data-editor] .ed-stage').dispatchEvent(new DragEvent('drop', {dataTransfer:transfer, bubbles:true}))
  })()`)
  await until(sizeIs(1200,4800), 'long screenshot')
  await click('Šipka')
  await pointer(180,4600,640,4600)
  assert.deepEqual(await colorAt(350,4600), [239,68,68,255], 'arrow at original coordinates near the bottom')
  assert(await evaluate(app, "document.querySelector('[data-editor] .ed-stage').scrollTop > 1000"))
  await click('Celý obrázek')
  assert(await evaluate(app, "((e)=>e.scrollHeight <= e.clientHeight)(document.querySelector('[data-editor] .ed-stage'))"))
  console.log('Verified actual pixels, tool history, edited PNG download, and round-trip converter input with the original intact.')
}

async function clickPoint(session, expression) {
  return evaluate(session, `(() => {
    const box = (${expression}).getBoundingClientRect()
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  })()`)
}

async function trustedClick(session, expression) {
  const { x, y } = await clickPoint(session, expression)
  for (const type of ['mousePressed', 'mouseReleased']) {
    await call('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 }, session)
  }
}

// Exercise the hosted fallback without accessing the system picker or clipboard.
async function checkMacColorHistory() {
  const app = await newTab(true)
  await call('Page.enable', {}, app)
  await call('Page.addScriptToEvaluateOnNewDocument', { source: `
    Object.defineProperty(navigator, 'platform', { value: 'MacIntel' })
    window.nativePickerReads = 0
    Object.defineProperty(window, 'EyeDropper', { get() { window.nativePickerReads++; throw Error('unexpected picker') } })
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async value => { window.copiedColor = value } } })
    localStorage.setItem('axo.color-picker.history', JSON.stringify(['#114477']))
  ` }, app)
  await call('Page.navigate', { url: appUrl }, app)
  const trigger = 'button[aria-label="Color Picker"]'
  const swatch = 'button[aria-label="Zkopírovat #114477"]'
  await until(() => evaluate(app, `Boolean(document.querySelector('${trigger}'))`), 'Mac color history trigger')
  assert.equal(await evaluate(app, 'window.nativePickerReads'), 0)
  await evaluate(app, `document.querySelector('${trigger}').click()`)
  await until(() => evaluate(app, `Boolean(document.querySelector('.color-picker-panel:not([hidden]) ${swatch}'))`), 'saved Mac color')
  await evaluate(app, `document.querySelector('${swatch}').click()`)
  assert.equal(await evaluate(app, 'window.copiedColor'), '#114477')
  assert.equal(await evaluate(app, 'window.nativePickerReads'), 0)
}

async function checkColorPicker() {
  const app = await newPage(appUrl, true)
  const { targetInfo: { targetId: appTarget } } = await call('Target.getTargetInfo', {}, app)
  const { windowId: appWindow } = await call('Browser.getWindowForTarget', { targetId: appTarget })
  await until(() => evaluate(app, 'Boolean(document.querySelector("main .dashboard"))'), 'color picker app')
  const historyKey = 'axo.color-picker.history'
  const seed = Array.from({ length: 10 }, (_, index) => '#' + String(index + 11).repeat(3))
  await evaluate(app, `localStorage.setItem(${JSON.stringify(historyKey)}, ${JSON.stringify(JSON.stringify(seed))})`)
  await call('Page.reload', {}, app)
  await until(() => evaluate(app, 'Boolean(document.querySelector("main .dashboard"))'), 'color history restored')
  await evaluate(app, `document.querySelector('header a[href="#/settings"]').click()`)
  await until(() => evaluate(app, 'document.querySelector("main > section:not([hidden])")?.getAttribute("aria-label") === "Nastavení AXO"'), 'Settings')
  assert.equal(await evaluate(app, 'document.querySelector(".url-trigger").ariaLabel'), 'Vyberte stránku')

  await call('Browser.setWindowBounds', { windowId: appWindow, bounds: { left: 0, top: 0, width: 650, height: 700 } })
  const { targetId: sampleTarget } = await call('Target.createTarget', { url: fixture + '/color-fixture', newWindow: true })
  const { sessionId: sample } = await call('Target.attachToTarget', { targetId: sampleTarget, flatten: true })
  const { windowId: sampleWindow } = await call('Browser.getWindowForTarget', { targetId: sampleTarget })
  await call('Browser.setWindowBounds', { windowId: sampleWindow, bounds: { left: 660, top: 0, width: 600, height: 700 } })
  await until(() => evaluate(sample, 'document.title === "Color fixture" && getComputedStyle(document.body).backgroundColor === "rgb(51, 102, 153)"'), 'native pixel source')

  await call('Page.bringToFront', {}, app)
  execFileSync('xdotool', ['search', '--onlyvisible', '--name', '^AXO', 'windowfocus'])
  await call('Browser.grantPermissions', { origin: new URL(appUrl).origin, permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] })
  const trigger = 'button[aria-label="Color Picker"]'
  const panel = '.color-picker-panel'
  const value = () => evaluate(app, `document.querySelector('${panel} button[title="Zkopírovat hodnotu"]')?.textContent`)
  async function start() {
    await trustedClick(app, `document.querySelector('${trigger}')`)
    const localButton = `[...document.querySelectorAll('${panel} button')].find(button => button.textContent === 'Vybrat v AXO')`
    if (await evaluate(app, `Boolean(${localButton})`)) await trustedClick(app, localButton)
    await until(() => evaluate(app, `!document.querySelector('${panel}').hidden &&
      document.querySelector('${panel}').textContent.includes('Vyberte barvu na obrazovce')`), 'native eyedropper running')
  }
  async function clipboard() {
    const result = await call('Runtime.evaluate', {
      expression: 'navigator.clipboard.readText()', awaitPromise: true, returnByValue: true,
    }, app)
    return result.result.value
  }

  await start()
  execFileSync('xdotool', ['mousemove', '1000', '400'])
  await delay(800)
  execFileSync('xdotool', ['click', '1'])
  await until(async () => await value() === '#336699', 'native pixel picked from the other browser window')
  await call('Page.bringToFront', {}, app)
  execFileSync('xdotool', ['search', '--onlyvisible', '--name', '^AXO', 'windowfocus'])
  assert.equal(await clipboard(), '#336699')
  assert.equal(await evaluate(app, `getComputedStyle(document.querySelector('${panel} [role=img]')).backgroundColor`), 'rgb(51, 102, 153)')
  const stored = JSON.parse(await evaluate(app, `localStorage.getItem(${JSON.stringify(historyKey)})`))
  assert.deepEqual(stored.map(({ hex }) => hex), ['#336699', ...seed.slice(0, 9)])

  await evaluate(app, `Array.from(document.querySelectorAll('${panel} [aria-pressed]')).find(b => b.textContent === 'RGB').click()`)
  assert.equal(await value(), 'rgb(51, 102, 153)')
  await evaluate(app, `Array.from(document.querySelectorAll('${panel} [aria-pressed]')).find(b => b.textContent === 'HSL').click()`)
  assert.equal(await value(), 'hsl(210, 50%, 40%)')
  await evaluate(app, `document.querySelector('${panel} button[title="Zkopírovat hodnotu"]').click()`)
  await until(async () => await clipboard() === 'hsl(210, 50%, 40%)', 'manual format copied')
  await evaluate(app, `Array.from(document.querySelectorAll('${panel} [aria-pressed]')).find(b => b.textContent === 'HEX').click()`)
  await evaluate(app, `document.querySelector('${panel} button[title="#111111"]').click()`)
  await until(async () => await clipboard() === '#111111', 'history color copied')

  await start()
  execFileSync('xdotool', ['key', 'Escape'])
  await until(async () => await value() === '#111111', 'Escape canceled color selection')
  assert.deepEqual(JSON.parse(await evaluate(app, `localStorage.getItem(${JSON.stringify(historyKey)})`)), stored)
  console.log('Verified native screen sampling across Chrome windows, formats, automatic and manual clipboard, history and Escape.')
}

async function bindShortcut(name, shortcut) {
  assert.equal(manifest.commands[name].suggested_key.default, shortcut)
  const settings = await newPage('chrome://extensions/shortcuts')
  await until(() => evaluate(settings, 'typeof chrome.developerPrivate?.getExtensionsInfo === "function"'), 'Chrome shortcut settings')
  // Chrome can leave a suggested shortcut unassigned. Assign it in the
  // test profile just as a user would in the extension shortcut settings.
  const { result: binding } = await call('Runtime.evaluate', {
    expression: `(async () => {
      const extensions = await chrome.developerPrivate.getExtensionsInfo({ includeDisabled: true })
      const bridge = extensions.find(extension => extension.name === 'AXO Data Bridge')
      const command = bridge.commands.find(command => command.name === ${JSON.stringify(name)})
      if (!command.keybinding) await chrome.developerPrivate.updateExtensionCommand({
        extensionId: bridge.id, commandName: command.name, keybinding: ${JSON.stringify(shortcut)},
      })
      return (await chrome.developerPrivate.getExtensionsInfo({ includeDisabled: true }))
        .find(extension => extension.id === bridge.id).commands.find(item => item.name === command.name).keybinding
    })()`,
    awaitPromise: true, returnByValue: true,
  }, settings)
  assert.equal(binding.value, shortcut)
  await call('Target.closeTarget', { targetId: (await call('Target.getTargetInfo', {}, settings)).targetInfo.targetId })
}

async function checkColorPickerOnTab() {
  await bindShortcut('pick-color', 'Alt+Shift+C')
  const targetId = async (session) => (await call('Target.getTargetInfo', {}, session)).targetInfo.targetId

  const app = await newPage(nativeUrl)
  const target = await newPage(fixture + '/color-fixture?color=114477&scroll')
  const getWindow = async (session) => call('Browser.getWindowForTarget', { targetId: await targetId(session) })
  const { windowId, bounds } = await getWindow(app)
  assert.equal((await getWindow(target)).windowId, windowId, 'both tabs are in the same Chrome window')
  const trigger = "button[title=\"Color Picker\"]"
  const arm = () => trustedClick(app, `document.querySelector(${JSON.stringify(trigger)})`)
  const prompt = '[data-axo-color-picker]:popover-open'
  const promptOpen = () => evaluate(target, `Boolean(document.querySelector('${prompt}'))`)
  const startPicker = () => trustedClick(target, `document.querySelector('${prompt} button')`)
  const result = () => evaluate(app, `document.querySelector('.color-picker-panel button[title="Zkopírovat hodnotu"]')?.textContent`)
  const text = () => evaluate(app, 'document.querySelector(".color-picker-panel")?.textContent')
  async function focusApp() {
    await call('Page.bringToFront', {}, app)
    // A title of its own: other windows may show another AXO tab in front.
    await until(async () => {
      await evaluate(app, 'document.title = "AXO color check"')
      try {
        execFileSync('xdotool', ['search', '--onlyvisible', '--name', '^AXO color check', 'windowfocus'])
        return true
      } catch {
        return false
      }
    }, 'AXO window focused')
  }
  async function switchTab() {
    execFileSync('xdotool', ['key', 'ctrl+Tab'])
    await until(() => evaluate(target, 'document.visibilityState === "visible"'), 'real tab switch in the same Chrome window')
  }
  const x = String(Math.round((bounds.left ?? 0) + (bounds.width ?? 650) / 2))
  const y = Math.round((bounds.top ?? 0) + (bounds.height ?? 700) * 0.75)
  const scrollY = () => evaluate(target, 'window.scrollY')
  function wheel() {
    execFileSync('xdotool', ['mousemove', x, String(y), 'click', '5'])
  }
  async function sample() {
    await delay(500)
    execFileSync('xdotool', ['mousemove', x, String(y - 20)])
    await delay(300)
    execFileSync('xdotool', ['mousemove', x, String(y)])
    await delay(800)
    execFileSync('xdotool', ['click', '1'])
  }
  async function clipboard() {
    return (await call('Runtime.evaluate', {
      expression: 'navigator.clipboard.readText()', awaitPromise: true, returnByValue: true,
    }, app)).result.value
  }
  const history = () => evaluate(app, 'JSON.parse(localStorage.getItem("axo.color-picker.history"))')
  await focusApp()
  await until(() => evaluate(app, `Boolean(document.querySelector(${JSON.stringify(trigger)}))`), 'AXO color trigger')
  await until(() => evaluate(target, 'document.title === "Color fixture"'), 'same-window color fixture')
  await delay(400)

  // Without access to the site, the armed picker waits for the user's click on AXO (activeTab).
  await arm()
  await switchTab()
  await until(async () => (await text()).includes('AXO nemá přístup k tomuto webu'), 'picker asks for a click on AXO')
  assert(!(await promptOpen()))
  execFileSync('xdotool', ['key', 'alt+shift+s'])
  await until(promptOpen, 'control after the click on AXO')
  execFileSync('xdotool', ['key', 'Escape'])
  await until(async () => (await text()).includes('Výběr barvy byl zrušen.'), 'picker without access dismissed')
  await focusApp()
  // Persistent access to the site: the picker opens on the tab directly from now on.
  await allowSite(app, fixture, 'persistent')
  await focusApp()

  await arm()
  await until(async () => (await text()).includes('Přepněte na cílovou kartu'), 'header armed without native lock')
  await switchTab()
  await until(promptOpen, 'non-modal control on the target tab')
  await evaluate(target, "history.replaceState(null, '', location.pathname + location.search + '#color-check')")
  await until(async () => !await promptOpen(), 'same-document navigation removes the old picker')
  await focusApp()
  await arm()
  await switchTab()
  await until(promptOpen, 'fresh picker after URL change')
  wheel()
  await until(async () => await scrollY() > 0, 'native wheel scrolled with the control open')
  await delay(350)
  const afterWheel = await scrollY()
  await call('Input.synthesizeScrollGesture', {
    x: 200, y: 200, yDistance: -100, speed: 500, gestureSourceType: 'mouse',
  }, target)
  await until(async () => await scrollY() > afterWheel + 50, 'smooth scroll gesture with the control open')
  const afterGesture = await scrollY()
  execFileSync('xdotool', ['key', 'Page_Down'])
  await until(async () => await scrollY() > afterGesture + 160, 'native keyboard scrolled with the control open')
  await delay(350)
  const beforeNative = await scrollY()
  await startPicker()
  await delay(500)
  wheel()
  await delay(350)
  const nativeWheel = await scrollY()
  execFileSync('xdotool', ['key', 'Page_Down'])
  await delay(350)
  console.log(`Scroll positions before native sampling and after native wheel and Page Down: ${beforeNative}, ${nativeWheel}, ${await scrollY()}`)
  execFileSync('xdotool', ['key', 'Escape'])
  await until(promptOpen, 'native Escape restored the non-modal control')
  const afterEscape = await scrollY()
  wheel()
  await until(async () => await scrollY() > afterEscape, 'native wheel scrolled again after Escape')
  await delay(350)
  await startPicker()
  await sample()
  await until(async () => await result() === '#114477', 'real target-tab pixel synchronized into AXO')
  await focusApp()
  assert.equal(await clipboard(), '#114477')
  assert.equal((await history())[0].hex, '#114477')

  await switchTab()
  await call('Page.navigate', { url: fixture + '/color-fixture?color=447711' }, target)
  await until(() => evaluate(target, 'getComputedStyle(document.body).backgroundColor === "rgb(68, 119, 17)"'), 'shortcut pixel source')
  execFileSync('xdotool', ['key', 'alt+shift+c'])
  await delay(700)
  if (await promptOpen()) await startPicker()
  await sample()
  await until(async () => await result() === '#447711', 'shortcut picked on the active tab and synchronized')
  await focusApp()
  assert.equal(await clipboard(), '#447711')
  assert.deepEqual((await history()).slice(0, 2).map(({ hex }) => hex), ['#447711', '#114477'])

  const before = await history()
  await arm()
  await switchTab()
  await until(promptOpen, 'target control before Escape')
  await startPicker()
  await delay(400)
  execFileSync('xdotool', ['key', 'Escape'])
  await until(promptOpen, 'native Escape restored the non-modal control')
  execFileSync('xdotool', ['key', 'Escape'])
  await until(async () => (await text()).includes('Výběr barvy byl zrušen.'), 'Escape dismissed the non-modal control')
  await focusApp()
  assert.deepEqual(await history(), before)
  assert.equal(await clipboard(), '#447711')
  await call('Page.reload', {}, app)
  await until(() => evaluate(app, 'Boolean(document.querySelector("main .dashboard"))'), 'AXO reload')
  assert.deepEqual(await history(), before)
  console.log('Verified actual pixels on another tab in the same window, native shortcut, clipboard, history and Escape.')
}

/** Chrome's permission dialog: Deny has the focus; Tab moves to Allow. */
async function answerChromeDialog(allow) {
  await delay(1200)
  for (const key of allow ? ['Tab', 'Return'] : ['Escape']) {
    execFileSync('xdotool', ['key', key])
    await delay(300)
  }
}

/** Grants access to the origin from AXO's page through the access page and Chrome's dialog. */
async function allowSite(app, origin, choice) {
  await evaluate(app, `(() => {
    const port = chrome.runtime.connect(${JSON.stringify(bridgeId)}, { name: 'AXO_DATA_V2' })
    window.axoAllow = { port, granted: undefined }
    port.onMessage.addListener((message) => { if (message.type === 'AXO_ACCESS_RESULT') window.axoAllow.granted = message.granted })
    port.postMessage({ type: 'AXO_ACCESS_REQUEST', id: 1, origins: [${JSON.stringify(new URL(origin).origin)}] })
  })()`)
  await (await accessPage(bridgeId)).choose(choice)
  // Chrome restores access it granted before without showing its dialog again; keys are sent only when the
  // grant is still missing, so they never land in a page.
  for (let waited = 0; waited < 3000 && await evaluate(app, 'window.axoAllow.granted') !== true; waited += 250) await delay(250)
  if (await evaluate(app, 'window.axoAllow.granted') !== true) await answerChromeDialog(true)
  await until(() => evaluate(app, 'window.axoAllow.granted === true'), `access to ${origin} granted`)
  await evaluate(app, 'window.axoAllow.port.disconnect()')
}

/**
 * Web access with the real manifest and Chrome's own permission dialog (Xvfb): refusal on the access page
 * and in Chrome, access for the session and persistent access, reuse on the same site, cross-origin
 * images, the end of session access when the extension starts again, and removal in AXO.
 */
async function checkSiteAccess() {
  const other = `http://localhost:${new URL(fixture).port}`
  const subject = await newPage(fixture + '/open')
  await until(() => evaluate(subject, 'document.title.includes("Fixture /open")'), 'fixture without access')
  const app = await newAccessCaller(appUrl)
  const panel = ':is(section[aria-label="Page Inspector"], .screen[data-image-tool]:not([hidden]))'
  const notice = (origin) => `document.querySelector('${panel} [data-access=${JSON.stringify(origin)}]')`
  const panelText = () => evaluate(app, `document.querySelector('${panel}')?.textContent ?? ''`)
  await until(() => evaluate(app, 'document.querySelector(".url-trigger")?.ariaLabel === "Vyberte stránku"'), 'app ready')
  await evaluate(app, 'document.querySelector(".url-trigger").click()')
  await until(() => evaluate(app, 'document.querySelector(".url-dialog")?.textContent.includes("Fixture /open")'), 'fixture in URL picker')
  await evaluate(app, `Array.from(document.querySelectorAll('.url-dialog button')).find(button => button.textContent.includes('Fixture /open')).click()`)
  await openTool(app, 'Page Inspector')
  await until(() => evaluate(app, `!!document.querySelector('header [data-site-access=${JSON.stringify(fixture)}] button') && !${notice(fixture)}`), 'single request in the header')
  // The hosted legacy route may still be completing its initial read when the header is ready.
  // Click Analyze exactly once, in the same turn in which it becomes actionable.
  const ask = () => until(() => evaluate(app, `(() => {
    const analyze = document.querySelector('section[aria-label="Page Inspector"] [data-inspect]')
    if (!analyze || analyze.disabled) return false
    analyze.click()
    return true
  })()`), 'enabled Inspector action for the consent request')
  // #132: the denied chip explains the refusal and offers access management in AXO.
  const refused = () => until(() => evaluate(app, `(() => {
    const chip = document.querySelector('header [data-status=denied] .access-chip')
    if (chip && !document.querySelector('header .page-info')) chip.click()
    return !!document.querySelector('header .page-info a[href="#/settings"]')
  })()`), 'refusal offers management in AXO')

  // Refused on the access page, then in Chrome's own dialog.
  await ask()
  await denyAccess(app, await accessPage(bridgeId), bridgeId)
  await refused()
  await ask()
  await (await accessPage(bridgeId)).choose('session')
  await answerChromeDialog(false)
  await refused()
  assert(!(await panelText()).includes('Metadata /open'))

  // Allowed for this session: the page is read again without another step.
  await ask()
  await (await accessPage(bridgeId)).choose('session')
  await answerChromeDialog(true)
  await until(async () => (await panelText()).includes('Metadata /open'), 'page read after access was granted')
  // The same site again: another page of the tab and an address opened by AXO, without asking.
  await call('Page.navigate', { url: fixture + '/changed' }, subject)
  await until(async () => (await panelText()).includes('Metadata /changed'), 'granted site reused after navigation')
  await evaluate(app, 'document.querySelector(".url-trigger").click()')
  await evaluate(app, `const input = document.querySelector('#manual-url')
    input.value = ${JSON.stringify(fixture + '/manual')}; input.form.requestSubmit()`)
  await until(async () => (await panelText()).includes('Metadata /manual'), 'granted site reused for an address')

  // Cross-origin images: the other site is named and allowed persistently; its image then loads.
  await call('Page.navigate', { url: fixture + '/access-fixture' }, subject)
  await evaluate(app, 'document.querySelector(".url-trigger").click()')
  await until(() => evaluate(app, 'document.querySelector(".url-dialog")?.textContent.includes("Access fixture")'), 'image fixture in URL picker')
  await evaluate(app, `Array.from(document.querySelectorAll('.url-dialog button')).find(button => button.textContent.includes('Access fixture')).click()`)
  await openTool(app, 'Obrázky z webu')
  await until(() => evaluate(app, `Boolean(${notice(other)})`), 'images name the other site')
  assert(!(await evaluate(app, `Boolean(${notice(fixture)})`)), 'the granted site is not named')
  await evaluate(app, `${notice(other)}.querySelector('button').click()`)
  await (await accessPage(bridgeId)).choose('persistent')
  await answerChromeDialog(true)
  await until(() => evaluate(app, `!${notice(other)}`), 'images without missing access')
  const image = await settle(app, `new Promise((resolve) => {
    const port = chrome.runtime.connect(${JSON.stringify(bridgeId)}, { name: 'AXO_DATA_V2' })
    port.onMessage.addListener((message) => {
      if (message.type === 'AXO_TABS') {
        const tab = message.tabs.find(({ url }) => url.endsWith('/access-fixture'))
        if (tab) port.postMessage({ type: 'AXO_METADATA', id: 1, source: { kind: 'tab', tabId: tab.id } })
      }
      if (message.type === 'AXO_RESULT') port.postMessage({ type: 'AXO_IMAGE', id: 2, capture: message.result.imageCapture, index: 1, mode: 'file' })
      if (message.type === 'AXO_IMAGE_RESULT') { port.disconnect(); resolve(message) }
    })
  })`)
  assert.equal(image.image?.format, 'image/png', 'cross-origin image loaded with access')

  // Settings: session and persistent access; a new start of the extension ends the session access.
  await evaluate(app, `document.querySelector('header a[href="#/settings"]').click()`)
  const grant = (pattern) => evaluate(app, `document.querySelector('[data-pattern=${JSON.stringify(pattern)}]')?.textContent ?? ''`)
  await until(async () => (await grant('http://127.0.0.1/*')).includes('Jen pro tuto relaci') &&
    (await grant('http://localhost/*')).includes('Trvale'), 'settings list session and persistent access')
  // Loading the extension again starts it like a new browser session: storage.session is empty, granted
  // permissions remain.
  await call('Extensions.loadUnpacked', { path: resolve('extension') })
  await call('Page.bringToFront', {}, app)
  await until(async () => {
    await evaluate(app, 'window.dispatchEvent(new Event("focus"))')
    return !(await grant('http://127.0.0.1/*')) && (await grant('http://localhost/*')).includes('Trvale')
  }, 'session access ended, persistent access kept')

  // Removal in AXO while an image and a page of the site are still loading, and access granted again before
  // they finish: neither is delivered, because the access they started with was removed.
  await call('Page.navigate', { url: other + '/slow-access' }, subject)
  await until(() => evaluate(subject, 'document.readyState === "complete" && document.title === "Slow access"'), 'slow image fixture')
  await evaluate(app, `(() => {
    window.axoRemoval = {}
    const image = chrome.runtime.connect(${JSON.stringify(bridgeId)}, { name: 'AXO_DATA_V2' })
    image.onMessage.addListener((message) => {
      if (message.type === 'AXO_TABS' && !window.axoRemoval.requested) {
        const tab = message.tabs.find(({ url }) => url.endsWith('/slow-access'))
        if (!tab) return
        window.axoRemoval.requested = true
        image.postMessage({ type: 'AXO_METADATA', id: 1, source: { kind: 'tab', tabId: tab.id } })
      }
      if (message.type === 'AXO_RESULT') {
        image.postMessage({ type: 'AXO_IMAGE', id: 2, capture: message.result.imageCapture, index: 0, mode: 'file' })
        window.axoRemoval.imageStarted = true
      }
      if (message.type === 'AXO_IMAGE_RESULT') window.axoRemoval.image = message
    })
    const page = chrome.runtime.connect(${JSON.stringify(bridgeId)}, { name: 'AXO_DATA_V2' })
    page.onMessage.addListener((message) => { if (message.type === 'AXO_RESULT') window.axoRemoval.page = message.result })
    page.postMessage({ type: 'AXO_METADATA', id: 3, source: { kind: 'url', url: ${JSON.stringify(other + '/slow-page')} } })
  })()`)
  await until(() => evaluate(app, 'window.axoRemoval.imageStarted === true'), 'slow image requested')
  await delay(400)
  await evaluate(app, `document.querySelector('[data-pattern="http://localhost/*"] .st-remove').click()`)
  await until(() => evaluate(app, `document.querySelector('[data-access-grants="0"]')?.textContent.includes('nemá přístup')`), 'access removed')
  await allowSite(app, other, 'persistent')
  assert.equal(await evaluate(app, 'Boolean(window.axoRemoval.image || window.axoRemoval.page)'), false, 'access granted again while both still load')
  await until(() => evaluate(app, 'Boolean(window.axoRemoval.image && window.axoRemoval.page)'), 'operations finished after removal')
  const removal = await evaluate(app, 'window.axoRemoval')
  assert.deepEqual([removal.image.image, removal.image.access], [undefined, other], 'image not delivered after removal and new grant')
  assert.deepEqual([removal.page.data, removal.page.access], [undefined, other], 'page not delivered after removal and new grant')
  await evaluate(app, `document.querySelector('[data-pattern="http://localhost/*"] .st-remove').click()`)
  await until(() => evaluate(app, `Boolean(document.querySelector('[data-access-grants="0"]'))`), 'access removed again')

  // The request straight from AXO packaged in the extension: Chrome's dialog, refusal, then access and reading.
  // A site Chrome has never granted: access granted once and removed again is restored by Chrome without its
  // dialog, so there the choice on the access page is the user's consent.
  const nativeSite = `http://native.localhost:${new URL(fixture).port}`
  await call('Page.navigate', { url: nativeSite + '/open' }, subject)
  await until(() => evaluate(subject, 'document.title.includes("Fixture /open")'), 'fixture for native AXO')
  const native = await newPage(`chrome-extension://${bridgeId}/app/index.html#/tools/seo/metadata`)
  await until(() => evaluate(native, `document.querySelector('.page-control')?.dataset.bridgeVersion === '${manifest.version}'`), 'native AXO connected')
  await evaluate(native, 'document.querySelector(".url-trigger").click()')
  await until(() => evaluate(native, 'document.querySelector(".url-dialog")?.textContent.includes("Fixture /open")'), 'native URL picker')
  await evaluate(native, `Array.from(document.querySelectorAll('.url-dialog button')).find(button => button.textContent.includes('Fixture /open')).click()`)
  const nativeNotice = `document.querySelector('header [data-site-access=${JSON.stringify(nativeSite)}]')`
  const nativeAnalyze = `document.querySelector('section[aria-label="Page Inspector"] [data-inspect]')`
  await until(() => evaluate(native, `Boolean(${nativeNotice})`), 'native AXO asks for access')
  await evaluate(native, `${nativeAnalyze}.click()`)
  await (await accessPage(bridgeId)).choose('session')
  await answerChromeDialog(false)
  await until(() => evaluate(native, `${nativeNotice}?.textContent.includes('Přístup zamítnut')`), 'native AXO shows the refusal')
  await evaluate(native, `${nativeAnalyze}.click()`)
  await (await accessPage(bridgeId)).choose('persistent')
  await answerChromeDialog(true)
  await until(() => evaluate(native, `document.querySelector('${panel}')?.textContent.includes('Metadata /open')`), 'native AXO read the page after access')
  await evaluate(native, `document.querySelector('header a[href="#/settings"]').click()`)
  await until(() => evaluate(native, `document.querySelector('[data-pattern="http://native.localhost/*"]')?.textContent.includes('Trvale')`), 'native settings list access')
  await evaluate(native, `document.querySelector('[data-pattern="http://native.localhost/*"] .st-remove').click()`)
  await until(() => evaluate(native, `Boolean(document.querySelector('[data-access-grants="0"]'))`), 'native removal')
  // The new native Settings path uses the same session journal as the separate access page.
  await call('Page.bringToFront', {}, native)
  await trustedClick(native, "document.querySelector('.st-sites .ui-button-primary')")
  const input = "document.querySelector('dialog.settings-dialog[open] .ui-field')"
  await until(() => evaluate(native, `Boolean(${input})`), 'Add website')
  const setDomain = name => evaluate(native, `((input) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,${JSON.stringify(name)})
    input.dispatchEvent(new Event('input',{bubbles:true}))
  })(${input})`)
  const submit = "document.querySelector('.settings-dialog button[type=submit]')"
  await setDomain('*.example.net')
  assert(await evaluate(native, `${submit}.disabled`), 'no wildcard')
  await setDomain('settings.example.net')
  await evaluate(native, "document.querySelector('.settings-dialog input[type=checkbox]').click()")
  assert(await evaluate(native, `${submit}.disabled`), 'no implicit subdomains')
  await evaluate(native, "document.querySelector('.settings-dialog input[type=checkbox]').click()")
  await trustedClick(native, submit)
  await answerChromeDialog(true)
  const row = `document.querySelector('[data-pattern="https://settings.example.net/*"]')`
  await until(() => evaluate(native, `${row}?.querySelector('.st-badge').textContent === 'Jen pro tuto relaci'`), 'Settings grant')
  await trustedClick(native, `${row}.querySelector('.st-menu-button')`)
  await trustedClick(native, `${row}.querySelector('.st-menu button')`)
  await until(() => evaluate(native, `${row}?.querySelector('.st-badge').textContent === 'Trvale'`), 'change lifetime')
  await evaluate(native, `${row}.querySelector('.st-remove').click()`)
  await until(() => evaluate(native, `!${row}`), 'Settings revocation')
  assert(!await accessPageOpen(bridgeId))
  console.log('Verified exact-host Settings grant in Chrome, no wildcard, change of lifetime and removal.')
  // The native tab stays as a blank page: closing it would leave another AXO tab in front of its window,
  // and the color picker checks find the AXO window by its title.
  await call('Page.navigate', { url: 'about:blank' }, native)
  for (const session of [subject, app]) {
    await call('Target.closeTarget', { targetId: (await call('Target.getTargetInfo', {}, session)).targetInfo.targetId })
  }
  console.log('Verified site access in Chrome\'s dialog: refusal, session and persistent access, reuse on the site, cross-origin images, end of session access, removal during loading and the request from native AXO.')
}

async function checkScreenshots() {
  await call('Extensions.loadUnpacked', { path: resolve('extension') })
  // A grant remembered by Chrome skips the later denial dialog, even after revoke.
  // Keep this test on a dedicated loopback host, isolated from the access suite.
  const responsiveOrigin = fixture.replace('127.0.0.1','viewport.localhost')
  const subject = await newPage(responsiveOrigin + '/screenshot-fixture')
  await until(() => evaluate(subject, 'document.title === "Screenshot fixture"'), 'screenshot fixture')
  const preview = await newPage(appUrl, true)
  await until(() => evaluate(preview, `document.querySelector('.page-control')?.dataset.bridgeVersion === '${manifest.version}'`), 'extension ready before toolbar action')
  await call('Page.bringToFront', {}, preview)
  execFileSync('xdotool', ['search', '--onlyvisible', '--name', 'AXO', 'windowfocus'])
  execFileSync('xdotool', ['key', 'alt+shift+s'])
  const nativeTabs = async () => (await call('Target.getTargets')).targetInfos.filter(tab => tab.type === 'page' && tab.url.split('#')[0] === nativeUrl)
  await until(async () => (await nativeTabs()).length === 1, 'toolbar action opened native AXO')
  const targetId = (await nativeTabs())[0].targetId
  const { sessionId: app } = await call('Target.attachToTarget', { targetId, flatten: true })
  await until(() => evaluate(app, 'Boolean(document.querySelector("header nav"))'), 'native AXO from toolbar')
  await call('Page.bringToFront', {}, preview)
  await until(() => evaluate(preview, 'document.hasFocus()'), 'preview focused before second action')
  execFileSync('xdotool', ['key', 'alt+shift+s'])
  await until(() => evaluate(app, 'document.hasFocus()'), 'toolbar reactivated existing AXO')
  assert.deepEqual((await nativeTabs()).map(tab => tab.targetId), [targetId])
  await call('Target.closeTarget', { targetId: (await call('Target.getTargetInfo', {}, preview)).targetInfo.targetId })
  const click = (name) => evaluate(app, `Array.from(document.querySelectorAll('button'))
    .find(button => button.textContent.trim() === ${JSON.stringify(name)} && button.getBoundingClientRect().width > 0).click()`)
  const activePanel = '.screen[data-image-tool]:not([hidden])'
  const articles = () => evaluate(app, `Number(document.querySelector('[data-shot-count]').dataset.shotCount)`)
  const setMode = async mode => {
    if (!await evaluate(app, 'Boolean(document.querySelector("[data-mode]"))')) await click('Nový snímek')
    await evaluate(app, `document.querySelector('[data-mode="${mode}"]').click()`)
  }
  const escape = () => call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, subject)
  const scan = () => evaluate(subject, 'document.querySelector("[data-axo-scan]")?.shadowRoot?.textContent')
  const setField = (selector, value) => evaluate(app, `(() => {
    const field = document.querySelector(${JSON.stringify(selector)})
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, ${JSON.stringify(value)})
    field.dispatchEvent(new InputEvent('input', { bubbles: true }))
  })()`)
  const dimensions = () => evaluate(app, `(() => {
    const image = document.querySelector('${activePanel} article img')
    return image && [image.naturalWidth, image.naturalHeight]
  })()`)
  async function waitResult(count, expectedWidth, expectedHeight) {
    await until(async () => {
      const error = await evaluate(app, `document.querySelector('${activePanel} [role=alert]')?.textContent`)
      if (error) throw new Error(error)
      const [width, height] = await dimensions() ?? []
      return await articles() === count && width > 0 && height > 0 &&
        (expectedWidth === undefined || width === expectedWidth) &&
        (expectedHeight === undefined || height === expectedHeight)
    }, `decoded screenshot ${count} (${expectedWidth ?? '?'} × ${expectedHeight ?? '?'})`)
  }
  async function mouse(type, x, y, button = 'none') {
    await call('Input.dispatchMouseEvent', { type, x, y, button, clickCount: button === 'left' ? 1 : 0 }, subject)
  }
  async function colorAt(x, y) {
    // The image element can report its size before its pixels are decoded, which reads as transparent
    // black; every screenshot pixel checked here is opaque, so keep reading until it is.
    let color
    await until(async () => (color = await readColor(x, y))[3] === 255, `decoded screenshot pixel at ${x}, ${y}`)
    return color
  }
  function readColor(x, y) {
    return evaluate(app, `(() => {
      const image = document.querySelector('${activePanel} article img')
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const context = canvas.getContext('2d')
      context.drawImage(image, 0, 0)
      return Array.from(context.getImageData(${x}, ${y}, 1, 1).data)
    })()`)
  }

  await until(() => evaluate(app, 'document.querySelector(".url-trigger")?.ariaLabel === "Vyberte stránku"'), 'app ready')
  await evaluate(app, 'document.querySelector(".url-trigger").click()')
  await until(() => evaluate(app, 'document.querySelector(".url-dialog")?.textContent.includes("Screenshot fixture")'), 'screenshot tab in URL picker')
  await evaluate(app, `Array.from(document.querySelectorAll('.url-dialog button'))
    .find(button => button.textContent.includes('Screenshot fixture')).click()`)
  await openTool(app, 'Obrázky')
  await imageTool(app, 'Screenshot')
  assert.equal(await articles(), 0)
  assert(await evaluate(app, `[...document.querySelectorAll('${activePanel} button:enabled')].some(b => b.textContent === 'Pořídit snímek')`),
    'header selection enables screenshots before analysis')
  // #45: while Chrome waits for the click on AXO, the target tab says so (badge; the page notice needs site access).
  // Leaving that tab cancels with this reason, not with an unexplained cancellation.
  const subjectTab = await settle(app, `chrome.tabs.query({ title: 'Screenshot fixture' }).then(([tab]) => tab.id)`)
  const badge = () => settle(app, `chrome.action.getBadgeText({ tabId: ${subjectTab} })`)
  await click('Pořídit snímek')
  await until(async () => await badge() === '!', 'target tab asks for the click on AXO')
  await call('Page.bringToFront', {}, app)
  await until(() => evaluate(app, `Boolean(document.querySelector('${activePanel} [role=alert]')?.textContent.includes('nejdřív potřeba potvrdit snímek'))`),
    'leaving the waiting tab explains the cancellation')
  assert.equal(await badge(), '', 'badge cleared after the cancellation')
  await until(() => evaluate(app, `[...document.querySelectorAll('${activePanel} button:enabled')].some(b => b.textContent === 'Pořídit snímek')`), 'ready again')
  await click('Pořídit snímek')
  await until(async () => {
    const error = await evaluate(app, `document.querySelector('${activePanel} [role=alert]')?.textContent`)
    if (error) throw new Error(error)
    return evaluate(app, 'document.body.textContent.includes("Klikněte na ikonu AXO")')
  }, 'request for activeTab grant')
  assert.equal((await readDatabase(app, 'axo', ['collections'])).collections.length, 0, 'requesting a screenshot does not collect metadata')
  execFileSync('xdotool', ['search', '--onlyvisible', '--name', 'Screenshot fixture', 'windowfocus'])
  execFileSync('xdotool', ['key', 'alt+shift+s'])
  const [viewportWidth, viewportHeight] = await evaluate(subject, '[innerWidth, innerHeight]')
  await waitResult(1, viewportWidth, viewportHeight)
  assert.deepEqual(await colorAt(60, 100), [34, 170, 68, 255])
  assert.equal(await badge(), '', 'badge cleared after the grant')

  // #105: verify actual pixels independently in the scrollable UI and in files saved by Chrome.
  const downloads = join(profile, 'screenshots')
  await mkdir(downloads)
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads })
  const bands = [[34, 68, 136, 255], [34, 136, 68, 255], [136, 34, 68, 255]]
  async function sample(image, scroll) {
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image, 0, 0)
    return [30, 800, 1570].map(y => {
      if (scroll) {
        const view = image.closest('[role=region]')
        const offset = image.height * y / image.naturalHeight
        view.scrollTop = offset - view.clientHeight / 2
        const local = image.getBoundingClientRect().top + offset - view.getBoundingClientRect().top
        if (local < 0 || local >= view.clientHeight || view.scrollHeight <= view.clientHeight) {
          throw new Error('Unreachable screenshot row ' + y)
        }
      }
      return Array.from(ctx.getImageData(300, y, 1, 1).data)
    })
  }
  async function checkFullPreview(selector) {
    await until(() => evaluate(app, `document.querySelector('${selector}')?.naturalHeight === 1600`), 'full preview decoded')
    assert.deepEqual(await settle(app, `(${sample})(document.querySelector('${selector}'), true)`), bands)
  }
  async function checkFullResult(name) {
    await checkFullPreview(activePanel + ' article img')
    await setField(`${activePanel} article input`, name)
    await click('Stáhnout PNG')
    const path = join(downloads, name + '.png')
    await until(() => readFile(path).then(data => data.length > 8, () => false), name + ' PNG on disk')
    const png = await readFile(path)
    assert.equal(png.readUInt32BE(20), 1600)
    assert.deepEqual(await settle(app, `(async () => {
      const image = new Image()
      image.src = 'data:image/png;base64,${png.toString('base64')}'
      return (${sample})(image, false)
    })()`), bands, name + ' downloaded PNG')
  }
  await setMode('full')
  await click('Obnovit náhled')
  await checkFullPreview('[data-shot-preview] img')
  await setMode('viewport')
  assert(!await evaluate(app, '!!document.querySelector("[data-shot-preview] img")'), 'full preview hidden in viewport mode')
  await click('Obnovit náhled')
  await until(() => evaluate(app, `document.querySelector('[data-shot-preview] img')?.naturalHeight === ${viewportHeight}`), 'viewport refresh')
  await setMode('full')
  assert(!await evaluate(app, '!!document.querySelector("[data-shot-preview] img")'), 'no stale viewport in full mode')
  // The same long content can scroll inside a full-window shell instead of the document.
  await evaluate(subject, `(() => {
    const shell = document.createElement('main')
    shell.id = 'scroll-shell'
    shell.style.cssText = 'position:fixed;inset:0;overflow:auto'
    const content = document.createElement('div')
    content.style.height = '1600px'
    content.style.backgroundImage = getComputedStyle(document.body).backgroundImage
    shell.append(content)
    document.body.style.height = 'auto'
    document.body.append(shell)
    shell.scrollTop = 241
  })()`)
  await click('Obnovit náhled')
  await checkFullPreview('[data-shot-preview] img')
  assert.equal(await evaluate(subject, 'document.querySelector("#scroll-shell").scrollTop'), 241)
  await evaluate(subject, `document.querySelector('#scroll-shell').remove()
    document.body.style.removeProperty('height')`)
  assert.equal(await articles(), 1, 'preview does not add a gallery entry')
  await evaluate(subject, `scrollTo(0, 120)
    document.body.insertAdjacentHTML('beforeend','<div id="bar" style="position:fixed;top:0;width:100%;height:64px;background:black;visibility:visible!important"></div>')`)
  await evaluate(app, 'document.querySelector("[data-shot-count] input[type=checkbox]").click()')
  await click('3 s')
  await click('Pořídit snímek')
  await until(async () => (await scan())?.includes('Za 3 s'), 'live countdown')
  await escape()
  await until(() => evaluate(app, `Boolean(document.querySelector('${activePanel} [role=alert]'))`), 'countdown cancelled')
  assert.equal(await articles(), 1)
  assert.equal(await evaluate(subject, 'scrollY'), 120)
  assert.equal(await evaluate(subject, 'getComputedStyle(document.querySelector("#bar")).visibility'), 'visible')
  await click('Bez')
  await click('Pořídit snímek')
  await until(async () => (await scan())?.includes('1 / ') &&
    await evaluate(subject, 'document.querySelector("[data-axo-scan]")?.shadowRoot?.firstChild.getAnimations().length > 0'), 'animated tile on live tab')
  await until(async () => (await scan())?.includes('2 / '), 'real second tile progress')
  await waitResult(2, undefined, 1600)
  assert(!await scan())
  assert.equal(await evaluate(subject, 'document.querySelector("#bar").style.getPropertyPriority("visibility")'), 'important')
  assert.equal(await evaluate(subject, 'getComputedStyle(document.querySelector("#bar")).visibility'), 'visible')
  await evaluate(subject, 'document.querySelector("#bar").remove()')
  await checkFullResult('tool-full')
  await click('1:1')
  await until(() => evaluate(app, `document.querySelector('${activePanel} article img').height === 1600`), 'full resolution tall preview')
  await click('Přizpůsobit')
  assert.deepEqual(await colorAt(300, 30), [34, 68, 136, 255])
  assert.deepEqual(await colorAt(300, 1500), [136, 34, 68, 255])
  assert.equal(await evaluate(subject, 'scrollY'), 120)

  for (const full of [true, false]) {
    await evaluate(app, `document.querySelector('header a[href="#/dashboard"]').click()`)
    const label = full ? 'Celá stránka' : 'Viditelná část'
    const widgetButton = `[...document.querySelectorAll('.dashboard [data-id="screenshot"] button')].find(b => b.textContent.trim() === '${label}')`
    await until(() => evaluate(app, `Boolean(${widgetButton})`), 'Screenshot widget ' + label)
    await evaluate(app, `(${widgetButton}).click()`)
    await waitResult(3, full ? undefined : viewportWidth, full ? 1600 : viewportHeight)
    if (full) await checkFullResult('widget-full')
    else assert.deepEqual(await colorAt(60, 10), [34, 170, 68, 255], 'widget viewport starts at scrollY 120')
    assert.equal(await evaluate(subject, 'scrollY'), 120)
    await click('Smazat snímek')
    await click('Smazat snímky')
    await until(async () => await articles() === 2, 'removed only the new widget shot')
  }
  console.log('Verified full-page refresh, scroll to top/middle/footer and downloaded PNG from tool and widget, plus viewport only.')
  await evaluate(subject, 'scrollTo(0, 0)')
  await setMode('element')
  await evaluate(app, 'document.querySelector("[data-shot-count] input[type=checkbox]").click()')
  await setField(`${activePanel} input[placeholder]`, '#target')
  await click('Pořídit snímek')
  await waitResult(3, 180, 120)
  assert.deepEqual(await colorAt(10, 10), [34, 170, 68, 255])

  await setMode('element')
  await setField(`${activePanel} input[placeholder]`, '')
  await click('Pořídit snímek')
  await until(() => evaluate(subject, 'document.body.parentElement.textContent.includes("Klikněte na prvek")'), 'element picker')
  await mouse('mouseMoved', 60, 100)
  assert(await evaluate(subject, 'document.documentElement.textContent.includes("180 × 120 px")'))
  await mouse('mousePressed', 60, 100, 'left')
  await mouse('mouseReleased', 60, 100, 'left')
  await waitResult(4, 180, 120)

  await setMode('area')
  await settle(subject, `new Promise(resolve => {
    const frame = document.createElement('iframe')
    frame.style.cssText = 'position:fixed;left:45px;top:85px;width:120px;height:110px;border:0'
    frame.onload = () => {
      window.frameClick = false
      frame.contentWindow.addEventListener('pointerdown', () => { window.frameClick = true })
      resolve(true)
    }
    document.body.append(frame)
  })`)
  await evaluate(app, 'document.querySelector("[data-shot-count] input[type=checkbox]").click()')
  await click('Pořídit snímek')
  await until(() => evaluate(subject, 'document.body.parentElement.textContent.includes("Přetáhněte oblast")'), 'area picker')
  await mouse('mousePressed', 50, 90, 'left')
  await call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 150, y: 170, buttons: 1 }, subject)
  assert(await evaluate(subject, 'document.documentElement.textContent.includes("100 × 80 px")'))
  await mouse('mouseReleased', 150, 170, 'left')
  await waitResult(5, 100, 80)
  assert.equal(await evaluate(subject, 'window.frameClick'), false, 'picker shields iframe content')
  await evaluate(subject, 'document.querySelector("iframe").remove()')
  assert.deepEqual(await colorAt(10, 10), [34, 170, 68, 255])

  await setField(`${activePanel} article input`, 'vyrez')
  await click('Stáhnout PNG')
  await until(async () => {
    try { return (await readFile(join(downloads, 'vyrez.png'))).length > 8 } catch { return false }
  }, 'renamed PNG download')
  const png = await readFile(join(downloads, 'vyrez.png'))
  assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a')
  assert.equal(png.readUInt32BE(16), 100)
  assert.equal(png.readUInt32BE(20), 80)
  await call('Browser.grantPermissions', { origin: await evaluate(app, 'location.origin'), permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] })
  await click('Kopírovat snímek')
  await until(() => evaluate(app, 'document.body.textContent.includes("Snímek zkopírován")'), 'PNG clipboard write')
  await evaluate(app, 'navigator.clipboard.read().then(items => {window.copiedPng = items.some(item => item.types.includes("image/png"))}); true')
  await until(() => evaluate(app, 'window.copiedPng === true'), 'clipboard PNG type')
  await click('Oříznout')
  await evaluate(app, `document.querySelector('[data-ratio="1"]').click()`)
  await click('Použít ořez')
  await waitResult(5, 80, 80)
  await setField(`${activePanel} article input`, 'ctverec')
  await click('Stáhnout PNG')
  await until(async () => {
    try { return (await readFile(join(downloads, 'ctverec.png'))).readUInt32BE(16) === 80 } catch { return false }
  }, 'cropped PNG file')
  await click('Oříznout')
  await click('Obnovit originál')
  await click('Použít ořez')
  await waitResult(5, 100, 80)
  await click('Odeslat snímek do konvertoru')
  await click('Převést vše')
  await until(() => evaluate(app, `document.querySelector('${activePanel} article').textContent.includes('Převedeno')`), 'actual screenshot converted to WebP')
  await imageTool(app, 'Screenshot')
  assert.equal(await articles(), 5)
  await setMode('area')
  await evaluate(app, 'document.querySelector("[data-shot-count] input[type=checkbox]").click()')
  await click('Pořídit snímek')
  await until(() => evaluate(subject, 'document.body.parentElement.textContent.includes("Přetáhněte oblast")'), 'area picker ready to cancel')
  await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 }, subject)
  await until(() => evaluate(app, `Boolean(document.querySelector('${activePanel} [role=alert]'))`), 'picker cancellation')
  assert.equal(await articles(), 5)
  assert(!(await evaluate(subject, 'document.body.parentElement.textContent.includes("Přetáhněte oblast")')))

  await setMode('viewport')
  await click('WebP')
  await click('Pořídit snímek')
  await waitResult(6, viewportWidth, viewportHeight)
  await setField(`${activePanel} article input`, 'web')
  await click('Stáhnout WebP')
  await until(async () => {
    try { return (await readFile(join(downloads, 'web.webp'))).toString('ascii', 8, 12) === 'WEBP' } catch { return false }
  }, 'WebP file')
  await click('Galerie snímků (6)')
  await click('Vybrat vše')
  await click('Stáhnout ZIP (6)')
  await until(async () => {
    try {
      const files = unzipSync(await readFile(join(downloads, 'screenshoty.zip')))
      return Object.keys(files).length === 6 && files['web.webp'].length > 0 && files['ctverec.png'].length === png.length
    } catch { return false }
  }, 'mixed gallery archive')
  await click('Smazat vybrané (6)')
  await click('Zrušit')
  assert.equal(await articles(), 6)
  await click('Zrušit výběr')
  await evaluate(app, `document.querySelector('${activePanel} article input[type=checkbox]').click()`)
  await click('Smazat vybrané (1)')
  await click('Smazat snímky')
  assert.equal(await articles(), 5)
  await click('Nový snímek')
  await click('PNG')
  console.log('Verified Screenshot Tool live scanner, cancellation, clean tiles, four modes, preview, original, crop, clipboard, WebP/PNG, gallery ZIP and deletion.')
  await evaluate(app, 'document.querySelector(".url-trigger").click()')
  const manual = fixture + '/screenshot-fixture?manual=1'
  await evaluate(app, `const input = document.querySelector('#manual-url')
    input.value = ${JSON.stringify(manual)}; input.form.requestSubmit()`)
  await setMode('viewport')
  await click('Pořídit snímek')
  await until(() => evaluate(app, 'document.body.textContent.includes("Klikněte na ikonu AXO")'), 'manual URL screenshot asks for a new grant')
  execFileSync('xdotool', ['search', '--onlyvisible', '--name', 'Screenshot fixture', 'windowfocus'])
  execFileSync('xdotool', ['key', 'alt+shift+s'])
  await waitResult(6)
  assert.deepEqual(await colorAt(60, 100), [34, 170, 68, 255])
  const { targetInfos } = await call('Target.getTargets')
  assert(!targetInfos.some((target) => target.url === manual))
  await click('Upravit snímek')
  await until(() => evaluate(app, `document.querySelector('${activePanel} canvas')?.width === ${viewportWidth}`), 'screenshot opened in editor')
  assert(await evaluate(app, `document.querySelector('${activePanel} select').selectedOptions[0].textContent.startsWith('screenshot-')`))
  // #116: verify the exported screenshot itself, including both marks after undo/redo.
  const editorAction = label => evaluate(app, `document.querySelector('[data-editor] button[aria-label="${label}"]').click()`)
  const editorPixel = () => evaluate(app, "Array.from(document.querySelector('[data-editor] canvas').getContext('2d').getImageData(80,160,1,1).data)")
  const red = [239,68,68,255]
  await editorAction('Šipka')
  await drawInEditor(app, 40,100,200,100)
  const beforeShape = await editorPixel()
  await editorAction('Obdélník')
  await drawInEditor(app, 80,130,220,220)
  assert.deepEqual(await editorPixel(),red)
  await editorAction('Zpět')
  assert.deepEqual(await editorPixel(),beforeShape)
  await editorAction('Vpřed')
  const shotName = await evaluate(app, "document.querySelector('[data-editor] select').selectedOptions[0].textContent")
  await click('Stáhnout výsledek')
  const exported = join(downloads, shotName.replace(/\.png$/i, '') + '-uprava.png')
  await until(() => readFile(exported).then(data => data.length > 8, () => false), 'annotated screenshot on disk')
  assert.deepEqual(await settle(app, `(async () => {
    const image = new Image()
    image.src = 'data:image/png;base64,${(await readFile(exported)).toString('base64')}'
    await image.decode()
    const ctx = document.createElement('canvas').getContext('2d')
    ctx.canvas.height = image.naturalHeight
    ctx.canvas.width = image.naturalWidth
    ctx.drawImage(image, 0, 0)
    return [[120,100],[80,160],[60,110]].map(([x,y])=>Array.from(ctx.getImageData(x,y,1,1).data))
  })()`), [red,red,[34,170,68,255]])
  console.log('Verified Screenshot to Editor annotations, undo/redo and downloaded PNG coordinates.')
  // #74 Full documents at three widths. The bottom of the fixture is below the fold.
  const caller = await newAccessCaller(appUrl)
  await allowSite(caller,responsiveOrigin,'session')
  await evaluate(subject, `scrollTo(0, 40); window.axoMark = "kept";
    document.body.insertAdjacentHTML('beforeend','<aside style="position:fixed;right:5px;top:3px">Toolbar</aside>')`)
  const position = () => settle(app, `chrome.tabs.get(${subjectTab}).then(({windowId,index}) => ({windowId,index}))`)
  const home = await position()
  const restored = async () => {
    assert.deepEqual(await position(), home, 'tab returned to its place')
    assert.deepEqual(await evaluate(subject, '[window.axoMark,scrollX,scrollY,document.querySelector("aside").style.visibility]'),
      ['kept',0,40,''], 'original document, scroll and fixed elements restored')
    assert.deepEqual(await settle(app, `Promise.all([chrome.tabs.getZoom(${subjectTab}), chrome.tabs.getZoomSettings(${subjectTab}).then(z => z.scope)])`),
      [1,'per-origin'], '#86 user zoom and its scope restored')
  }
  await evaluate(app, await bundle('scripts/preflight-scroll-check.tsx','scrollCheck'))
  const ok = ['V pořádku',null,'Obsah / šířka zobrazení · 1440 / 1440 CSS px']
  assert.deepEqual(await evaluate(app,'scrollCheck.partial()'),{
    failed:[ok,['Neověřeno',null,'Rozložení se změnilo.'],['Neověřeno','notRun','Nespuštěno po selhání předchozí šířky.']],
    stopped:[ok,['Neověřeno','notRun','Snímání nespuštěno.'],['Neověřeno','notRun','Snímání nespuštěno.']],
    idle:Array(3).fill(['Neověřeno','notRun','Snímání nespuštěno.']),
    isolated:[ok,['Neověřeno',null,'Stránka je v této šířce příliš dlouhá.'],['V pořádku',null,'Obsah / šířka zobrazení · 390 / 390 CSS px']],
    zoomed:'Měřeno na skutečném vykreslení v této šířce. Šířka dosažena přiblížením karty na 80 %, protože okno nemohlo mít 1440 px.'}, '#86 F4 partial renders')
  const pixels = await settle(app, `(async () => {
    const port = window.renderPort = chrome.runtime.connect({ name:'AXO_DATA_V2' })
    await new Promise((resolve,reject) => {
      port.onMessage.addListener(m => {
        if (m.type === 'AXO_RESULT') m.result.data ? resolve() : reject(new Error(m.result.error))
      })
      port.postMessage({ type:'AXO_METADATA', id:2, source:{kind:'tab',tabId:${subjectTab}} })
    })
    const { pixels, unmount } = await scrollCheck.inspect(port)
    window.unmountScroll = unmount
    return pixels
  })()`)
  assert.deepEqual(pixels.map(f => f.requested),[1440,768,390])
  console.log('Responsive zoom per width (window limits of this system): ' + pixels.map(f => f.requested + ':' + f.zoom).join(', '))
  for (const frame of pixels) {
    // #86: the 1280 px screen cannot hold a 1440 px window; the tab's own zoom brings the viewport to 1440 CSS px.
    assert.equal(frame.width, frame.requested)
    assert.equal(frame.fits,true)
    assert.equal(frame.height,1600)
    // A zoomed render has fewer device pixels per CSS pixel; the whole page is still there.
    assert(Math.abs(frame.pngHeight - 1600 * frame.zoom) <= 1, 'full page height at the render scale')
    assert.deepEqual(frame.bottom,[136,34,68,255])
  }
  await restored()
  const regions = '#scroll-test [aria-label^="Posouvat stránku"]'
  await until(() => evaluate(app,`document.querySelectorAll('${regions} img').length===3 &&
    [...document.querySelectorAll('${regions} img')].every(i => i.naturalHeight > 0)`),'complete pages in mockups')
  assert.deepEqual(await evaluate(app,`[...document.querySelectorAll('${regions} img')].map(i => i.naturalHeight)`),pixels.map(f => f.pngHeight))
  // #94 Iris 18. 12.: one preview height for all widths; a page taller than it scrolls to its bottom, a shorter one is whole.
  assert.deepEqual(await evaluate(app,`[...document.querySelectorAll('${regions}')].map(r => {
    r.scrollTop = r.scrollHeight
    return (r.scrollHeight <= r.clientHeight || r.scrollTop > 0) && r.scrollTop + r.clientHeight >= r.scrollHeight - 1
  })`),[true,true,true], 'the bottom of each mockup is reachable')
  assert.equal(new Set(await evaluate(app,`[...document.querySelectorAll('${regions}')].map(r => r.getBoundingClientRect().height)`)).size, 1, 'equal preview heights')
  await evaluate(app,'window.unmountScroll()')
  const interrupted = (id, cancel) => settle(app,`new Promise(resolve => {
    const port = window.renderPort
    let tiles = 0
    const skips = []
    const listener = m => {
      if (m.id !== ${id}) return
      if (m.type === 'AXO_RESPONSIVE_TILE' && ++tiles === 2 && ${cancel}) port.postMessage({type:'AXO_RESPONSIVE_CANCEL'})
      if (m.type === 'AXO_RESPONSIVE_SKIP') skips.push(m.requested)
      if (/^AXO_RESPONSIVE_(DONE|ERROR)$/.test(m.type)) {
        port.onMessage.removeListener(listener)
        resolve([m.type,tiles,...(skips.length ? [skips] : [])])
      }
    }
    port.onMessage.addListener(listener)
    port.postMessage({type:'AXO_RESPONSIVE',id:${id},widths:[390,768]})
  })`)
  assert.deepEqual(await interrupted(97,true),['AXO_RESPONSIVE_ERROR',2], 'cancel after scrolling')
  await restored()
  // #86: with the user's own zoom (or a window the screen cannot hold) the tab zoom brings the viewport to the width,
  // and the user's zoom and its per-site scope come back afterwards.
  await settle(app, `chrome.tabs.setZoom(${subjectTab}, 1.5)`)
  const zoomed = await settle(app,`new Promise(resolve => {
    const port = window.renderPort
    const listener = m => {
      if (m.id !== 96) return
      if (m.type === 'AXO_RESPONSIVE_FRAME') port.frame = [m.requested, m.viewportWidth, m.zoom]
      if (/^AXO_RESPONSIVE_(DONE|ERROR|SKIP)$/.test(m.type)) {
        port.onMessage.removeListener(listener)
        resolve([m.type, port.frame, m.error ?? null])
      }
    }
    port.onMessage.addListener(listener)
    port.postMessage({type:'AXO_RESPONSIVE',id:96,widths:[1024]})
  })`)
  assert.deepEqual([zoomed[0], zoomed[1]?.[0], zoomed[1]?.[1]], ['AXO_RESPONSIVE_DONE', 1024, 1024], 'zoomed tab reaches the requested width: ' + JSON.stringify(zoomed))
  assert.deepEqual(await settle(app, `Promise.all([chrome.tabs.getZoom(${subjectTab}), chrome.tabs.getZoomSettings(${subjectTab}).then(z => z.scope)])`),
    [1.5,'per-origin'], 'user zoom 150 % restored')
  await settle(app, `chrome.tabs.setZoom(${subjectTab}, 1)`)
  await restored()
  // #86: a page too long for one width is reported per width; nothing partial is passed off as complete.
  await evaluate(subject,'document.body.style.height="200000px"')
  assert.deepEqual(await interrupted(98,false),['AXO_RESPONSIVE_DONE',0,[390,768]], 'do not pass off a partial page as complete')
  await restored()
  await evaluate(subject, 'document.body.style.height=""; scrollTo(0, 0)')
  await checkResponsiveDynamic(app, subject)
  await evaluate(subject, 'scrollTo(0, 40)')
  await checkResponsiveStalls(app, subject, restored)
  await evaluate(app, 'window.renderPort.disconnect()')
  console.log('Verified complete scrollable Preflight renders, bottom pixels, cancellation, size limit and tab restoration.')

  // A new document in a different tab has site access but no activeTab gesture.
  // Exercise the first request from the actual UI, including a real switch away and back.
  const cold = await newPage(responsiveOrigin + '/screenshot-fixture?cold=1')
  await until(() => evaluate(cold, 'document.title === "Screenshot fixture"'),'first capture fixture')
  await evaluate(cold, 'document.title="Preflight cold fixture"; scrollTo(0,55)')
  const coldId = await settle(app, `chrome.tabs.query({title:'Preflight cold fixture'}).then(([t])=>t.id)`)
  await call('Page.bringToFront',{},app)
  await evaluate(app,`location.hash = '#/preflight?tab=${coldId}'`)
  const start = 'section[aria-label=Preflight] header button'
  await until(() => evaluate(app,`document.querySelector('${start}')?.disabled === false`),'first capture site access')
  await evaluate(app,`document.querySelector('${start}').click()`)
  await until(() => evaluate(app,`document.querySelector('#profile-responsive button')?.textContent.includes('Nasnímat')`),'fresh Preflight capture')
  await evaluate(app,`document.querySelector('[data-settings] input[type=checkbox]').click()
    document.querySelector('#profile-responsive button').click()`)
  const notice = 'document.querySelector("[data-axo-screenshot-prompt]")'
  await until(() => evaluate(cold,`${notice}?.textContent.includes('Potvrďte náhledy')`),'gesture instructions on the active source tab')
  execFileSync('xdotool', ['search','--onlyvisible','--name','Preflight cold fixture','windowfocus'])
  execFileSync('xdotool', ['key','alt+shift+s'])
  const previews = '#profile-responsive [aria-label^="Posouvat stránku"] img'
  await until(() => evaluate(app,`document.querySelectorAll('${previews}').length === 3 &&
    [...document.querySelectorAll('${previews}')].every(i => i.complete && i.naturalHeight === 1600) &&
    document.querySelector('#profile-responsive').textContent.includes('Snímání dokončeno')`),'first gesture completes all Preflight widths')
  // #86: each width appears as soon as it is rendered; the tab is restored before the capture reports completion.
  assert.deepEqual(await evaluate(cold,`[!!${notice},scrollY]`),[false,55])
  // The mobile preview is taller than the uniform preview height, so its scroll position is the state to keep.
  await evaluate(app,`window.firstPreview = [...document.querySelectorAll('${previews}')].at(-1)
    window.firstPreview.parentElement.scrollTop = 55`)
  const reportState = () => evaluate(app,`[window.firstPreview === [...document.querySelectorAll('${previews}')].at(-1),
    window.firstPreview.parentElement?.scrollTop, document.querySelector('[data-settings] input[type=checkbox]')?.checked]`)
  assert.deepEqual(await reportState(),[true,55,true],'loaded Preflight report before tab switch')
  const otherTab = await settle(app,`chrome.tabs.getCurrent().then(tab =>
    chrome.tabs.create({windowId:tab.windowId,active:true,url:'about:blank'})).then(tab=>tab.id)`)
  await until(() => evaluate(app,'document.hidden'),'AXO is in the background')
  await settle(app,`chrome.tabs.getCurrent().then(tab => chrome.tabs.update(tab.id,{active:true}))`)
  await until(() => evaluate(app,'!document.hidden'),'AXO is visible again')
  await settle(app,`chrome.tabs.remove(${otherTab})`)
  assert.deepEqual(await reportState(),[true,55,true],'same Preflight report, UI and preview scroller survive tab switch')
  // #94 I11: Page Inspector shows the same renders of this analysis without another capture; they stay in memory only.
  const renderAttempts = (await readDatabase(app,'axo',['captures'])).captures?.length
  await evaluate(app,`location.hash = '#/inspector?tab=${coldId}&detail=Display'`)
  const inspectorPreviews = 'section[aria-label="Page Inspector"] [aria-label^="Posouvat stránku"] img'
  await until(() => evaluate(app,`document.querySelectorAll('${inspectorPreviews}').length === 3 &&
    document.querySelector('section[aria-label="Page Inspector"] nav button[data-section="Display"]')?.textContent === 'Zobrazení3'`),'Inspector shows the Preflight renders')
  assert.equal((await readDatabase(app,'axo',['captures'])).captures?.length, renderAttempts, 'renders are not stored')
  await evaluate(app,`location.hash = '#/preflight?tab=${coldId}'`)
  await until(() => evaluate(app,`document.querySelectorAll('${previews}').length === 3`),'Preflight keeps the shared renders')
  console.log('Verified first Preflight capture with a fresh gesture, notice cleanup, original scroll and tab switch.')
  await settle(app,`chrome.permissions.remove({ origins:[${JSON.stringify(originPattern(responsiveOrigin))}] })`)
  await until(() => evaluate(app,`!document.querySelector('${previews}') && !document.querySelector('#profile-offers')`),'revoking access removes the report and previews')
  await call('Target.closeTarget', { targetId:(await call('Target.getTargetInfo', {}, cold)).targetInfo.targetId })
  await call('Target.closeTarget', { targetId:(await call('Target.getTargetInfo', {}, caller)).targetInfo.targetId })
  await evaluate(app, `location.hash = '#/dashboard'`)
  console.log('Verified actual Viewport, Full Page, CSS and pointer Element, and Area PNG captures, clipboard, converter, cancellation, and manual URL cleanup.')
}

/**
 * #94 I11 (Codex diagnosis): a page that is still rendering while it is captured. Its sticky banner must not repeat
 * over content, a block revealed by a transition (1.2 s, longer than the former fixed wait and capture pacing of up to 760 ms) must be captured finished,
 * and a block that grows while the 390 px width is captured must lead to one new measurement and a complete render,
 * not a lost width. Every width is
 * compared with the page's own layout from the banner to the footer.
 */
async function checkResponsiveDynamic(app, subject) {
  const grows = 3, fades = 8, sticks = 11, slow = 13
  const color = (i) => [30 + 9 * i, 200 - 7 * i, (i % 2) * 120 + 40]
  await evaluate(subject, `(() => {
    window.axoSaved = [document.body.innerHTML, document.body.getAttribute('style')]
    const listeners = window.axoDynamic = new AbortController()
    document.body.setAttribute('style', 'margin:0;height:auto;background:#fff')
    document.body.innerHTML = '<header style="position:sticky;top:0;z-index:2;height:96px;background:#cc0000"></header>' +
      Array.from({ length: 16 }, (_, i) => '<div data-block="' + i + '"></div>').join('') +
      '<footer style="height:41px;background:#00aa00"></footer>'
    document.querySelectorAll('[data-block]').forEach((node, i) => {
      node.style.cssText = 'height:100px;background:rgb(' + [30 + 9 * i, 200 - 7 * i, (i % 2) * 120 + 40] + ')'
    })
    const sticky = document.querySelector('[data-block="${sticks}"]')
    Object.assign(sticky.style, { position: 'sticky', top: '0px', zIndex: '1' })
    // Revealed on every entry into the viewport, hidden again when it leaves (a common scroll animation).
    const fade = document.querySelector('[data-block="${fades}"]')
    fade.style.opacity = '0.08'
    new IntersectionObserver(([entry]) => {
      fade.style.transition = entry.isIntersecting ? 'opacity 1.2s linear' : 'none'
      fade.style.opacity = entry.isIntersecting ? '1' : '0.08'
    }).observe(fade)
    // At 768 px: an image of fixed size inserted when its block first comes into view, answered only after 6 s.
    const late = document.querySelector('[data-block="${slow}"]')
    late.style.position = 'relative'
    new IntersectionObserver(([entry], observer) => {
      if (!entry.isIntersecting || innerWidth !== 768) return
      observer.disconnect()
      late.insertAdjacentHTML('beforeend', '<img width="280" height="95" style="position:absolute;left:0;top:0" src="/slow-red.svg?ms=6000&r=' + Math.random() + '">')
    }).observe(late)
    addEventListener('resize', () => { if (innerWidth !== 768) late.querySelector('img')?.remove() }, { signal: listeners.signal })
    // At 390 px: the second pass below 700 px makes one block 160 px taller, 60 ms later (late content).
    const grow = document.querySelector('[data-block="${grows}"]')
    let crossings = 0, below = true
    addEventListener('resize', () => { crossings = 0; below = scrollY < 700; grow.style.height = '100px' }, { signal: listeners.signal })
    addEventListener('scroll', () => {
      if (below && scrollY >= 700 && ++crossings === 2 && innerWidth === 390) setTimeout(() => { grow.style.height = '260px' }, 60)
      below = scrollY < 700
    }, { signal: listeners.signal })
  })()`)
  const { frames, restarts } = await settle(app, 'scrollCheck.bands(window.renderPort)')
  const layout = (width) => {
    const parts = [['banner', 0, 96, [204, 0, 0]]]
    let top = 96
    for (let i = 0; i < 16; i++) {
      const height = i === grows && width === 390 ? 260 : 100
      if (i === slow && width === 768) parts.push(['slow image', top, top + 95, [255, 0, 0]])
      else parts.push(['block ' + i, top, top + height, color(i)])
      top += height
    }
    parts.push(['footer', top, top + 41, [0, 170, 0]])
    return parts
  }
  assert.deepEqual(frames.map(f => f.requested), [1440, 768, 390], 'all three widths rendered')
  assert.equal(restarts.length, 1, 'the 390 px width measured once more after its layout changed')
  for (const frame of frames) {
    const expected = layout(frame.requested)
    assert.equal(frame.pageHeight, expected.at(-1)[2], `the whole page at ${frame.requested} px`)
    for (const [y, ...rgb] of frame.samples) {
      const part = expected.find(([, from, to]) => y >= from + 3 && y < to - 3)
      if (!part) continue
      assert(part[3].every((value, i) => Math.abs(value - rgb[i]) <= 6),
        `${frame.requested} px at y = ${y}: ${part[0]} expected rgb(${part[3]}), got rgb(${rgb})`)
    }
  }
  await evaluate(subject, `window.axoDynamic.abort()
    document.body.innerHTML = window.axoSaved[0]
    document.body.setAttribute('style', window.axoSaved[1] ?? '')
    if (window.axoSaved[1] === null) document.body.removeAttribute('style')
    scrollTo(0, 0)`)
  console.log('Verified responsive renders of a page still rendering at 1440, 768 and 390 px: sticky banner once, finished reveal, an image answered after 6 s, one new measurement after late growth, banner to footer as laid out.')
}

/**
 * #94 I11 review: a visible image that never finishes fails its width with the reason (the other width stays), and a
 * stop during the walk down the page halts the scrolling at once and returns the tab, confirmed before "zastaveno".
 */
async function checkResponsiveStalls(app, subject, restored) {
  await evaluate(subject, `window.axoStall = new AbortController()
    window.axoStallImage = (fixed) => { document.querySelector('[data-axo-stall]')?.remove()
      document.body.insertAdjacentHTML('beforeend', '<img data-axo-stall width="280" height="95" style="position:' + fixed +
        ';left:0;top:0;z-index:5" src="/slow-red.svg?ms=12000&r=' + Math.random() + '">') }
    addEventListener('resize', () => innerWidth === 390 ? axoStallImage('absolute') : document.querySelector('[data-axo-stall]')?.remove(),
      { signal: axoStall.signal })`)
  const stalled = await settle(app, `new Promise(resolve => {
    const port = window.renderPort, seen = []
    const listener = m => {
      if (m.id !== 95) return
      if (m.type === 'AXO_RESPONSIVE_SKIP') seen.push(['skip', m.requested, m.error])
      if (m.type === 'AXO_RESPONSIVE_FRAME') seen.push(['frame', m.requested])
      if (/^AXO_RESPONSIVE_(DONE|ERROR)$/.test(m.type)) { port.onMessage.removeListener(listener); resolve([m.type, seen]) }
    }
    port.onMessage.addListener(listener)
    port.postMessage({ type:'AXO_RESPONSIVE', id:95, widths:[390, 768] })
  })`)
  assert.equal(stalled[0], 'AXO_RESPONSIVE_DONE', 'a stalled width does not stop the run')
  assert.deepEqual(stalled[1].map(([kind, width]) => [kind, width]), [['skip', 390], ['frame', 768]], 'stalled 390 px fails, 768 px is kept')
  assert.match(stalled[1][0][2], /^Obsah se v této šířce neustálil do 7,5 s.*část 1 \/ \d+.*požadováno 390 px/, 'the reason of the stalled width')
  await evaluate(subject, 'axoStall.abort(); document.querySelector("[data-axo-stall]")?.remove()')
  await restored()

  // A stop during the walk of a long page whose visible fixed image never loads (each step waits its whole budget).
  await evaluate(subject, 'document.body.style.height = "15000px"; axoStallImage("fixed")')
  const stop = await settle(app, 'scrollCheck.stop(window.renderPort, 1500)')
  const right = await evaluate(subject, '[scrollX, scrollY]')
  await new Promise(resolve => setTimeout(resolve, 3000))
  assert.deepEqual([stop.name, await evaluate(subject, '[scrollX, scrollY]')], ['AbortError', right], 'no scrolling after the stop')
  assert(stop.elapsed < 6000, 'the stop returned the tab in ' + stop.elapsed + ' ms')
  await evaluate(subject, 'document.querySelector("[data-axo-stall]").remove(); document.body.style.height = ""')
  await restored()
  console.log('Verified a width whose visible image never loads fails with the reason while the next width is kept, and a stop during the walk halts scrolling and returns the tab in ' + stop.elapsed + ' ms.')
}

/**
 * #45: the real screenshot worker module (extension/screenshots.js) and page function in a page, with Chrome's
 * tab APIs replaced. Covers cancellations while the confirmation is cleaned up and while the page is read,
 * the notice after a same-document URL change, and a notice painted only after the confirmation.
 */
async function checkScreenshotRaces() {
  const page = await newPage(fixture + '/screenshot-fixture')
  await until(() => evaluate(page, 'document.title === "Screenshot fixture"'), 'race fixture')
  await evaluate(page, `(() => {
    const events = () => { const set = new Set(); return { addListener: f => set.add(f), removeListener: f => set.delete(f), fire: (...a) => set.forEach(f => f(...a)) } }
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
    const notice = () => Boolean(document.querySelector('[data-axo-screenshot-prompt]'))
    window.race = { log: [], delays: {}, granted: false, notice, windowId: 1 }
    const tab = () => ({ id: 5, windowId: race.windowId, active: true, status: 'complete', url: location.href })
    Object.defineProperty(window, 'chrome', { configurable: true, value: {
      tabs: { get: async () => tab(), update: async () => {}, query: async () => [],
        onActivated: events(), onUpdated: events(), onRemoved: events(),
        captureVisibleTab: async () => {
          if (!race.granted) throw new Error("Either the '<all_urls>' or 'activeTab' permission is required.")
          race.log.push('capture' + (notice() ? ' with notice' : ''))
          return 'data:image/png;base64,'
        } },
      windows: { get: async () => ({ focused: true }), update: async () => {} },
      action: { setBadgeText: async () => {} },
      scripting: { executeScript: async ({ func, args: [url, command] }) => {
        race.log.push(command.kind)
        await sleep(race.delays[command.kind] ?? 0)
        return [{ result: await func(url, command) }]
      } },
    } })
  })()`)
  await evaluate(page, await bundle('extension/screenshots.js', 'axoShots'))
  await evaluate(page, `(() => {
    const events = () => { const set = new Set(); return { addListener: f => set.add(f), removeListener: f => set.delete(f), fire: (...a) => set.forEach(f => f(...a)) } }
    const port = { sender: { tab: { id: 9, windowId: 1 } }, onMessage: events(), onDisconnect: events(),
      postMessage: message => { if (/ERROR|DONE/.test(message.type)) race.log.push(message.error ?? 'done') } }
    axoShots.attachScreenshots(port, () => ({ kind: 'tab', tabId: 5 }), new Set())
    let id = 0
    race.start = (mode, granted = false, delays = {}) => {
      Object.assign(race, { log: [], granted, delays })
      port.onMessage.fire({ type: 'AXO_SCREENSHOT', id: ++id, mode, selector: '' })
    }
    race.cancel = () => port.onMessage.fire({ type: 'AXO_SCREENSHOT_CANCEL' })
    race.grant = () => { race.granted = true; return axoShots.grantScreenshot({ id: 5 }) }
  })()`)
  const log = () => evaluate(page, 'race.log')
  const finished = (label) => until(async () => (await log()).some(entry => entry === 'done' || /\./.test(entry)), label)
  const waitFor = (kind, label) => until(async () => (await log()).includes(kind), label)
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms))
  const layers = () => evaluate(page, 'document.documentElement.children.length')
  const baseLayers = await layers()

  // Cancelled while the notice is removed after the confirmation: no read, no selection layer.
  await evaluate(page, `race.start('area', false, { cancel: 300 })`)
  await waitFor('prompt', 'notice requested')
  await pause(100)
  assert(await evaluate(page, 'race.notice()'), 'notice on the page while waiting')
  assert(await evaluate(page, 'race.grant()'))
  await pause(50)
  await evaluate(page, 'race.cancel()')
  await finished('cancelled during cleanup')
  await pause(500)
  let entries = await log()
  assert(!entries.includes('inspect') && !entries.includes('select'), 'no selection after a cancellation during cleanup: ' + entries)
  assert.equal(await layers(), baseLayers, 'no AXO layer left on the page')

  // Cancelled while the page is read: the selection layer is not opened afterwards.
  await evaluate(page, `race.start('area', true, { inspect: 300 })`)
  await waitFor('inspect', 'page read started')
  await evaluate(page, 'race.cancel()')
  await finished('cancelled during the read')
  await pause(500)
  entries = await log()
  assert(!entries.includes('select'), 'no selection after a cancellation during the read: ' + entries)
  assert.equal(await layers(), baseLayers)

  // A queued injection must not resurrect the picker after cancellation.
  await evaluate(page, `race.start('area', true, { select: 300 })`)
  await waitFor('select', 'picker queued')
  await evaluate(page, 'race.cancel()')
  await finished('cancelled queued selection')
  assert.equal(await layers(), baseLayers)
  await evaluate(page, `race.start('viewport', true, { inspect: 300 })`)
  await waitFor('inspect', 'before tab move')
  await evaluate(page, 'race.windowId = 2')
  await finished('moved tab refused')
  assert(!(await log()).includes('done'))
  assert.equal((await log()).filter(entry => entry === 'capture').length, 1, 'only initial grant probe in original window')
  await evaluate(page, 'race.windowId = 1')

  // A same-document URL change cancels the capture and removes the notice of the old address.
  await evaluate(page, `race.start('viewport')`)
  await until(() => evaluate(page, 'race.notice()'), 'notice shown')
  await evaluate(page, `history.replaceState(null, '', '#moved'); chrome.tabs.onUpdated.fire(5, { url: location.href })`)
  await finished('cancelled by the URL change')
  await until(async () => !await evaluate(page, 'race.notice()'), 'notice removed after the URL change')
  await evaluate(page, `history.replaceState(null, '', location.pathname)`)

  // A notice painted only after the confirmation is removed before the frame is taken.
  await evaluate(page, `race.start('viewport', false, { prompt: 400 })`)
  await waitFor('prompt', 'slow notice requested')
  assert(await evaluate(page, 'race.grant()'))
  await finished('slow notice capture')
  entries = await log()
  assert.deepEqual(entries.filter(entry => entry.startsWith('capture') || entry === 'done'), ['capture', 'done'], 'frame without the notice: ' + entries)
  assert(!await evaluate(page, 'race.notice()'))

  // A slow notice cleanup of cancelled capture A must not remove the notice of capture B started right after A ended.
  await evaluate(page, `race.start('viewport', false, { cancel: 1500 })`)
  await until(() => evaluate(page, 'race.notice()'), 'notice of capture A')
  await evaluate(page, 'race.cancel()')
  await finished('capture A cancelled')
  await evaluate(page, `race.start('viewport')`)
  await until(() => evaluate(page, 'race.notice()'), 'notice of capture B')
  // B shows its notice only after its first frame is refused; outlast the slow cleanup of A in any order.
  await pause(1700)
  assert(await evaluate(page, 'race.notice()'), 'notice of capture B survives the cleanup of A: ' + await log())
  assert(await evaluate(page, 'race.grant()'), 'capture B can be confirmed')
  await finished('capture B')
  entries = await log()
  assert.deepEqual(entries.filter(entry => entry.startsWith('capture') || entry === 'done'), ['capture', 'done'], 'capture B completes: ' + entries)
  assert(!await evaluate(page, 'race.notice()'))
  assert.equal(await layers(), baseLayers)
  console.log('Verified screenshot cancellation during confirmation cleanup and page read, notice removal after a URL change, a late notice and a new capture after a slow cleanup.')
}

async function checkPublicImages() {
  const pageUrl = process.env.AXO_PUBLIC_IMAGES
  const { id } = await call('Extensions.loadUnpacked', { path: await bridgeWithAccess(['https://*/*']) })
  const subject = await newPage(pageUrl)
  await until(() => evaluate(subject, `location.hostname === new URL(${JSON.stringify(pageUrl)}).hostname &&
    document.readyState === 'complete' && document.images.length > 10`), 'O2 Oneplay live DOM')

  const app = await newPage(appUrl, true)
  const click = (predicate) => evaluate(app, `Array.from(document.querySelectorAll('button')).find(b => ${predicate}).click()`)
  await until(() => evaluate(app, 'document.querySelector(".url-trigger")?.ariaLabel === "Vyberte stránku"'), 'live AXO UI')
  await click('b.ariaLabel === "Vyberte stránku"')
  await until(() => evaluate(app, 'document.querySelector(".url-dialog")?.textContent.includes("www.o2.cz/osobni/oneplay")'), 'Oneplay tab discovered')
  await click('b.textContent.includes("www.o2.cz/osobni/oneplay")')
  const url = await evaluate(subject, 'location.href')
  const result = await call('Runtime.evaluate', {
    expression: `new Promise(resolve => {
      const port = chrome.runtime.connect(${JSON.stringify(id)}, { name: 'AXO_DATA_V2' })
      let requested = false
      port.onMessage.addListener(message => {
        if (message.type === 'AXO_TABS' && !requested) {
          const tab = message.tabs.find(tab => tab.url === ${JSON.stringify(url.split(/[?#]/)[0])})
          if (!tab) return
          requested = true
          port.postMessage({ type: 'AXO_METADATA', id: 1, source: { kind: 'tab', tabId: tab.id } })
        }
        if (message.type === 'AXO_RESULT') { resolve(message.result); port.disconnect() }
      })
    })`,
    awaitPromise: true, returnByValue: true,
  }, app)
  const images = result.result.value?.data?.images ?? []
  assert(images.length > 10, 'Bridge captured images on the live page')

  await openTool(app, 'Obrázky z webu')
  const panel = '[data-web-images]'
  const list = () => evaluate(app, `Array.from(document.querySelectorAll('${panel} article'), row => row.dataset.source)`)
  const setFilter = (filter) => evaluate(app, imageFilter(filter))
  await until(async () => (await list()).length > 5, 'Oneplay image cards')
  await setFilter('visible')
  const visible = (await list()).filter(url => /^(?:https?:|data:)/.test(url))
  await setFilter('hidden')
  const hidden = (await list()).filter(url => /^(?:https?:|data:)/.test(url))
  await setFilter('all')
  const all = (await list()).filter(url => /^(?:https?:|data:)/.test(url))
  const fileKey = (url) => new URL(url).href.split('#')[0]
  assert.equal(new Set(all.map(fileKey)).size, all.length, 'live image files are deduplicated')
  assert(visible.every(url => all.some(entry => fileKey(entry) === fileKey(url))))
  assert(hidden.every(url => all.some(entry => fileKey(entry) === fileKey(url))))
  const dom = await evaluate(subject, `({
    title: document.title,
    images: document.images.length,
    cssHidden: Array.from(document.images).filter(image =>
      !image.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})).length,
    belowFold: Array.from(document.images).filter(image => image.currentSrc &&
      image.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) && image.getBoundingClientRect().top > innerHeight)
      .map(image => image.currentSrc)
  })`)
  assert(dom.belowFold.some(url => visible.some(entry => fileKey(entry) === fileKey(url))), 'live list includes images below the fold')
  assert(dom.cssHidden > 0 && hidden.length > 0, 'live page has hidden image files that can be inspected separately')
  const widgetUrl = 'https://widget.o2.cz/content/widget/icon_1.svg'
  assert(visible.includes(widgetUrl), 'the visible O2 CSS widget has the exact URL in AXO')
  await call('Page.bringToFront', {}, subject)
  assert(await evaluate(subject, `Array.from(document.querySelectorAll('body *')).some(element =>
    element.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) &&
    getComputedStyle(element).backgroundImage.includes(${JSON.stringify(widgetUrl)}))`),
  'the CSS widget has a rendered element using the exact background URL')
  const sources = visible.filter(url => /^(?:https?:|data:)/.test(url))
  const candidates = await evaluate(subject, `(() => {
    const sources = new Set(${JSON.stringify(sources)})
    window.axoProbe = Array.from(document.images).filter(image => sources.has(image.currentSrc) &&
      image.naturalWidth && image.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))
    return window.axoProbe.map(image => ({url: image.currentSrc, alt: image.alt}))
  })()`)
  assert(candidates.length, 'decoded visible images have exact matching sources')
  let paintedImage
  for (let index = 0; index < Math.min(candidates.length, 20); index++) {
    const inView = await evaluate(subject, `(() => {
      const image = window.axoProbe[${index}]
      image.scrollIntoView({block:'center', inline:'nearest', behavior:'instant'})
      const rect = image.getBoundingClientRect()
      return document.elementsFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2).includes(image)
    })()`)
    if (!inView) continue
    const capture = () => call('Page.captureScreenshot', { fromSurface: true }, subject)
    const painted = (await capture()).data
    try {
      await evaluate(subject, `window.axoProbe[${index}].style.setProperty("visibility", "hidden", "important")`)
      await delay(120)
      if ((await capture()).data !== painted) {
        paintedImage = candidates[index]
        break
      }
    } finally {
      await evaluate(subject, `window.axoProbe[${index}].style.removeProperty("visibility")`)
    }
  }
  assert(paintedImage, 'the exact live image exported by AXO was visually verified in Chrome')
  await evaluate(subject, 'delete window.axoProbe')
  if (process.env.GITHUB_ACTIONS) {
    const file = paintedImage.url.startsWith('http') ? new URL(paintedImage.url).pathname.split('/').pop() : 'inline PNG'
    console.log(`::notice::Oneplay matched rendered images: ${file} (${paintedImage.alt || 'no ALT'}), CSS widget icon_1.svg (computed style and visible element).`)
  }
  const summary = `Oneplay: DOM ${dom.images}, CSS hidden ${dom.cssHidden}, visible files ${visible.length}, hidden files ${hidden.length}, unique files ${all.length}.`
  console.log(summary)
  if (process.env.GITHUB_ACTIONS) console.log(`::notice::${summary}`)
}

async function checkLegacyVisibility() {
  await call('Extensions.loadUnpacked', { path: resolve(process.env.AXO_LEGACY_BRIDGE) })
  await newPage(fixture + '/open')
  const app = await newPage(appUrl, true)
  const click = (predicate) => evaluate(app, `Array.from(document.querySelectorAll('button')).find(b => ${predicate}).click()`)
  await until(() => evaluate(app, 'document.querySelector(".url-trigger")?.ariaLabel === "Vyberte stránku"'), 'legacy AXO')
  await click('b.ariaLabel === "Vyberte stránku"')
  await until(() => evaluate(app, 'document.querySelector(".url-dialog")?.textContent.includes("Fixture /open")'), 'legacy bridge sees the tab')
  await click('b.textContent.includes("Fixture /open")')
  await openTool(app, 'Obrázky z webu')
  await until(() => evaluate(app, 'document.querySelector("[data-web-images]").textContent.includes("Viditelnost nelze určit.")'), 'incompatible visibility data warning')
  assert.equal(await evaluate(app, 'document.querySelector("[data-inspector-section] h2").textContent'), 'Obrázky')
  await evaluate(app, imageFilter('all'))
  assert(await evaluate(app, 'document.querySelector("[data-web-images] article img").src.includes("variant=original")'))
  // A bridge older than site access has access to every site: AXO asks for nothing and says so in Settings.
  assert(!(await evaluate(app, 'Boolean(document.querySelector("[data-access]"))')), 'no access request with a legacy bridge')
  await openTool(app, 'Hledání')
  assert(!(await evaluate(app, 'Boolean(document.querySelector("[data-access]"))')))
  await evaluate(app, `document.querySelector('header a[href="#/settings"]').click()`)
  await until(() => evaluate(app, 'document.querySelector("[aria-label=Settings]")?.textContent.includes("má přístup ke všem webům")'), 'legacy access explained')
  console.log('Legacy bridge reports an unavailable visibility filter and still exposes the collected image in All; it needs no site access requests.')
}

async function run() {
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: join(profile, 'downloads') })
  const { id } = await call('Extensions.loadUnpacked', { path: await bridgeWithAccess() })
  assert.equal(id, 'hlcfcfhdndlpgikicmaanmjalmmekedd')
  const existing = await newPage(fixture + '/open?private=omit')
  await until(() => evaluate(existing, 'document.title.includes("Fixture /open")'), 'open fixture')
  const app = await newPage(nativeUrl)
  const click = (predicate) => evaluate(app,
    `Array.from(document.querySelectorAll('button')).find(b => ${predicate}).click()`)
  const hasText = (text) => evaluate(app, `(() => {
    const body = document.body?.cloneNode(true)
    body?.querySelectorAll('main [hidden]').forEach(node => node.remove())
    return body?.textContent.includes(${JSON.stringify(text)})
  })()`)
  const activeSection = 'main section:not([hidden])'
  const activeTab = () => evaluate(app, `document.querySelector('${activeSection} [role=tab][aria-selected=true]')?.textContent.trim() ?? null`)
  const header = (label) => openTool(app, label)
  const navigate = async (label) => {
    // #94 D1: Czech section names; the legacy bookmarks still open the same sections.
    const [slug, title] = { Metadata: ['metadata','Metadata'], OG: ['og','Social (OG)'], Nadpisy: ['headings','Nadpisy'],
      Odkazy: ['links','Odkazy a CTA'], 'Strukturovaná data': ['structured-data','Strukturovaná data'] }[label]
    await evaluate(app, `location.hash = '#/tools/seo/${slug}'`)
    await until(() => evaluate(app, `document.querySelector('section[aria-label="Page Inspector"] article h2')?.textContent === '${title}'`), 'Inspector section ' + title)
  }
  // #94 I7: the Inspector section Obrázky (with the section navigation); Quick Tools open the same gallery without it.
  // Quick Tools: the same gallery without the Inspector navigation; the Inspector section has it.
  const navigateToImages = async (section = false) => {
    if (section) await evaluate(app, `location.hash = '#/inspector?detail=Images'`)
    else await openTool(app, 'Obrázky z webu')
    await until(() => evaluate(app, `Boolean(document.querySelector('[data-web-images] select')) && ${section} === !!document.querySelector('section[aria-label="Page Inspector"]:not([hidden]) nav [data-section="Images"]')`), 'web images' + (section ? ' in the Inspector' : ' in Quick Tools'))
  }
  // The legacy bookmark and the integrated #56 hierarchy must both retain level and text in one row.
  // #94 I5: one row per heading, level and text side by side.
  const renderedH1 = path => evaluate(app, `[...document.querySelectorAll('article li')].some(row =>
    row.textContent === 'H1: Rendered heading ' + '${path}' ||
    (row.children[0]?.textContent === 'H1' && row.children[1]?.firstElementChild?.textContent === 'Rendered heading ' + '${path}') ||
    (row.dataset.heading === '1' && row.querySelector('b')?.textContent === 'H1' && row.querySelector('b + span')?.textContent === 'Rendered heading ' + '${path}') ||
    (row.dataset.heading === '1' && row.querySelector('.tree-text')?.textContent === 'Rendered heading ' + '${path}'))`)
  const captured = () => evaluate(app, `document.querySelector('[data-captured]')?.dataset.captured`)
  const indicator = () => evaluate(app, 'document.querySelector(".index-dot")?.title')
  const indicatorColor = () => evaluate(app, 'getComputedStyle(document.querySelector(".index-dot")).backgroundColor')
  // #128: AXO status colours: unknown #696970, noindex error #C51634, indexable success #007441.
  await until(() => evaluate(app, 'Boolean(document.querySelector("main .dashboard"))'), 'dashboard')
  // #132: indexability is its own chip, shown only for a readable selected page.
  assert.equal(await indicator(), undefined)
  await click('b.ariaLabel === "Vyberte stránku"')
  await until(() => hasText('Fixture /open'), 'automatic tab list')
  await click('b.textContent.includes("Fixture /open")')
  await until(() => evaluate(app, `document.querySelector('.url-trigger')?.title === ${JSON.stringify(fixture + '/open')}`), 'header selects the fixture')
  assert(await evaluate(app, 'Boolean(document.querySelector("main .dashboard"))'), 'native Dashboard retains its route')
  await header('Page Inspector')
  assert.equal(await evaluate(app, `Array.from(document.querySelectorAll('.app-header nav a'), link => link.textContent.trim()).join('|')`), 'Dashboard|Inspector|Preflight|X-Ray|Workspace')
  assert.equal(await evaluate(app, `document.querySelector('.header-actions a[href="#/settings"]').textContent`), 'Nastavení')
  assert.equal(await evaluate(app, `document.querySelector('[data-captured]')`), null)
  const analyze = `document.querySelector('section[aria-label="Page Inspector"] [data-inspect]:enabled')`
  await until(() => evaluate(app, `Boolean(${analyze})`), 'selected tab awaits explicit analysis')
  assert.equal(await evaluate(app, `document.querySelectorAll('section[aria-label="Page Inspector"] [data-inspect]').length`), 1)
  await evaluate(app, `${analyze}.click()`)
  await until(() => hasText('Metadata /open'), 'selected tab metadata')
  // #94 Iris: the Inspector title band carries no technical line; the address stays in the global URL bar.
  assert(!(await hasText(`Connected · v${manifest.version}`)), 'no Data Bridge line under the Inspector title')
  assert.equal(await evaluate(app, `document.querySelector('section[aria-label="Page Inspector"] [data-page-context]')`), null)
  assert(!(await hasText('Open Graph (')))
  assert(!(await hasText('Robots (')))
  assert(!(await hasText('Microdata and RDFa (')))
  assert.equal(await indicator(), 'noindex/follow')
  assert(!(await hasText('Headings (')))
  assert(!(await hasText('Internal links (')))
  assert(!(await hasText('External links (')))
  assert(!(await hasText('Zdrojové JSON-LD bloky (')))
  const initialCapture = await captured()
  const initialUrl = await evaluate(app, 'document.querySelector(".url-trigger").title')
  assert(initialCapture)
  await navigate('OG')
  await delay(1100)
  assert(await hasText('Open Graph · 2'))
  for (const [name, value] of [['og:title', 'Social title /open'], ['og:description', 'Social description /open']])
    assert(await evaluate(app, `document.querySelector('[data-field="${name}"] dd')?.textContent.includes(${JSON.stringify(value)})`), name)
  assert(!(await hasText('Microdata and RDFa (')))
  assert.equal(await captured(), initialCapture)
  await navigate('Nadpisy')
  assert(await renderedH1('/open'))
  await navigate('Odkazy')
  // #94 B2: the count in the Inspector navigation is the number its section states.
  assert(await evaluate(app, `(() => {
    const nav = document.querySelector('section[aria-label="Page Inspector"] nav button[data-section="Links"] span')?.textContent
    const stat = [...document.querySelectorAll('article button[aria-pressed]')].find(b => b.textContent.startsWith('Všechny odkazy'))?.textContent
    return !!nav && stat === 'Všechny odkazy' + nav })()`), 'one link count in navigation and section')
  const summary = label => evaluate(app, `Array.from(document.querySelectorAll('article button[aria-pressed]'))
    .find(button => button.textContent === ${JSON.stringify(label)} + '1').click()`)
  await summary('Interní')
  assert(await hasText('Zobrazeno 1 z 2'))
  assert(!(await hasText('External fixture')))
  await summary('Externí')
  assert(!(await hasText('Internal fixture')))
  await summary('Externí')
  assert(await hasText(fixture + '/internal/open'))
  assert(await hasText('https://example.test/external/open'))
  const filterLinks = (index, value) => evaluate(app, `(() => {
    const field = document.querySelectorAll('[aria-label="Analýza odkazů"] select')[${index}]
    field.value = '${value}'
    field.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)
  await summary('Externí')
  await filterLinks(0, 'main')
  assert(await hasText('Zobrazeno 0 z 2'))
  await filterLinks(0, 'unknown')
  assert(await hasText('Zobrazeno 1 z 2'))
  assert(!(await hasText('Internal fixture')))
  assert(await hasText('External fixture'))
  await click('b.getAttribute("aria-label")?.startsWith("HTML důkaz External fixture")')
  assert(await hasText('č. 2 · '))
  await evaluate(app, `(() => {
    const input = document.querySelector('article input[type=search]')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'internal')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  assert(await hasText('Zobrazeno 0 z 2'))
  await click('b.getAttribute("aria-label") === "Zrušit filtry"')
  assert(await hasText('Zobrazeno 2 z 2'))
  assert(!(await hasText('Ověřit dostupnost')))
  await navigate('Strukturovaná data')
  assert(await hasText('1 blok JSON-LD · 1 entita'))
  assert(await evaluate(app, `document.querySelector('tr[data-entity="WebPage"]')?.textContent.includes('Structured fixture /open')`))
  assert.equal(await captured(), initialCapture)
  assert.equal(await evaluate(app, 'document.querySelector(".url-trigger").title'), initialUrl)
  await navigateToImages(true)
  assert.equal(await evaluate(app, 'document.querySelectorAll("[data-web-images]").length'), 1)
  await until(() => evaluate(app, `(() => {
    const nav = document.querySelector('section[aria-label="Page Inspector"] nav button[data-section="Images"] span')?.textContent
    return !!nav && document.querySelector('[data-image-summary]')?.dataset.unique === nav && document.querySelector('[data-image-summary] caption').textContent === 'Obsah stránky' })()`),
    'one image count in navigation and section')
  // #94 parity: every section of v0.6.8 plus Ceny a nabídky and Zobrazení, with Czech names.
  assert.deepEqual(await evaluate(app, `[...document.querySelectorAll('section[aria-label="Page Inspector"] nav button')].map(b => b.dataset.section)`),
    ['Overview','Metadata','Headings','Links','Images','Offers','Structured Data','Social','Display','Assets'])
  assert.equal(await evaluate(app, 'document.querySelector(".tools-navigation")'), null)
  const webPanel = '[data-web-images]'
  const firstCard = `${webPanel} article`
  const field = (selector, value) => evaluate(app, `(() => {
    const input = document.querySelector(${JSON.stringify(selector)})
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)})
    input.dispatchEvent(new InputEvent('input', { bubbles: true }))
  })()`)
  // File metadata loads when a card is on screen (#94 put the context bar above the list).
  await until(() => evaluate(app, `(card => (card?.scrollIntoView({ block: 'center' }), Boolean(card)))(document.querySelector('${firstCard}'))`), 'first image card on screen')
  // #94 I7: the format badge of a card comes from the file facts Data Bridge reads.
  await until(() => evaluate(app, `[...document.querySelectorAll('${webPanel} .image-badge')].some(b => b.textContent === 'PNG')`), 'file metadata via Data Bridge')
  const setFilter = (value) => evaluate(app, imageFilter(value))
  const shown = (n) => until(async () => n === 4 ? await evaluate(app,`document.querySelector('[data-image-summary]')?.dataset.unique === '4' && document.querySelectorAll('[data-web-images] article[data-source]').length === 4`) && !(await hasText('Zobrazeno 4 z 4')) : hasText(`Zobrazeno ${n} z 4`), 'images listed · ' + n)
  await setFilter('visible')
  assert.equal(await evaluate(app, `document.querySelector('[data-image-filter]').dataset.imageFilter`), 'visible')
  await shown(3)
  let details = await imageDetails(app)
  assert(details.includes('Výskyty · 2'))
  assert(details.includes('Hidden duplicate'))
  assert(!details.includes('Hidden file'))
  assert(!(await hasText('variant=alternative')))
  assert(!(await hasText('variant=fallback')))
  assert(details.includes(fixture + '/empty'))
  assert(await evaluate(existing, 'document.querySelector("img[loading=lazy]").getBoundingClientRect().top > innerHeight && scrollY === 0'))
  await setFilter('hidden')
  await shown(2)
  assert((await imageDetails(app)).includes('Hidden file'))
  assert(!(await evaluate(app, `[...document.querySelectorAll('${webPanel} article')].some(a => a.dataset.source === ${JSON.stringify(fixture + '/empty')})`)))
  await setFilter('all')
  await shown(4)
  await setFilter('visible')
  await shown(3)
  details = await imageDetails(app)
  for (const text of ['12 × 8 px', '6 × 4 px', 'Lazy', 'Eager', `${fixturePng.length} B`, 'Prázdný', 'Chybí']) assert(details.includes(text), text)
  // The first card's detail: output name, download, copy and the original.
  const openFirst = () => evaluate(app, `document.querySelector('${firstCard} .image-card-open').click()`)
  await openFirst()
  await until(() => evaluate(app, `!!document.querySelector('[data-image-detail]')`), 'first image detail')
  assert.equal(await evaluate(app, 'document.querySelector("[data-image-detail] a").href'), fixture + '/image/open?variant=original')
  await field('[data-image-detail] input', 'puvodni-export')
  await click('b.closest("[data-image-detail]") && b.textContent.trim() === "Stáhnout"')
  const downloads = join(profile, 'downloads')
  async function downloaded(name) {
    await until(async () => {
      try { return (await readFile(join(downloads, name))).length > 0 } catch { return false }
    }, name)
    return readFile(join(downloads, name))
  }
  assert.deepEqual(await downloaded('puvodni-export.png'), fixturePng)
  await call('Browser.grantPermissions', { origin: await evaluate(app, 'location.origin'), permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] })
  await click('b.closest("[data-image-detail]") && b.textContent.trim() === "Kopírovat URL"')
  await until(() => hasText('URL zkopírována.'), 'source URL copied')
  await evaluate(app, 'navigator.clipboard.readText().then(value => { window.copiedImage = value }); true')
  await until(() => evaluate(app, `window.copiedImage === ${JSON.stringify(fixture + '/image/open?variant=original')}`), 'copied URL preserves query')
  // ←/→ move in the detail and Esc closes it.
  await evaluate(app, `window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))`)
  await until(() => evaluate(app, `document.querySelector('[data-image-detail] header span')?.textContent === '2 / 3'`), 'next image in the detail')
  await evaluate(app, `window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))`)
  await until(() => evaluate(app, `!document.querySelector('[data-image-detail]')`), 'Esc closes the detail')
  await click('b.textContent.trim() === "Vybrat vše zobrazené"')
  await until(() => hasText('Vybráno: 3 obrázky'), 'all shown images selected')
  await click('b.textContent.trim() === "Přejmenovat"')
  await field(`${webPanel} input[aria-label="Hromadný název"]`, 'davka')
  await click('b.textContent.trim() === "Použít"')
  assert(await hasText('open'))
  await click('b.textContent.trim() === "Stáhnout ZIP" && b.getBoundingClientRect().width > 0')
  const webZip = unzipSync(await downloaded('axo-obrazky.zip'))
  assert.deepEqual(Object.keys(webZip), ['davka-1.png', 'davka-2.png', 'davka-3.png'])
  for (const blob of Object.values(webZip)) assert.deepEqual(Buffer.from(blob), fixturePng)
  await click('b.textContent.trim() === "Odeslat do WebP Konvertoru"')
  await until(() => evaluate(app, `document.querySelector('main > .screen:not([hidden])')?.dataset.imageTool === 'Konvertor'`), 'web images entered converter')
  assert.equal(await evaluate(app, 'document.querySelectorAll(".screen[data-image-tool]:not([hidden]) article").length'), 3)
  await click('b.textContent.trim() === "Převést vše" && b.getBoundingClientRect().width > 0')
  await until(() => evaluate(app, 'document.querySelectorAll(".screen[data-image-tool]:not([hidden]) article input").length === 3'), 'actual conversion of imported image bytes')
  // #103: the dock switches image tools; the Inspector's web images stay out of every tool.
  for (const label of ['Konvertor', 'Screenshot', 'Úpravy']) {
    await imageTool(app, label)
    assert(!(await hasText('Zobrazeno 3 z 4')))
  }
  await imageTool(app, 'Konvertor')
  await navigateToImages()
  await shown(3)
  await openFirst()
  await until(() => evaluate(app, `document.querySelector('[data-image-detail] input')?.value === 'davka-1'`), 'the output name survives a tool switch')
  details = await imageDetails(app)
  assert(details.includes(fixture + '/image/open?variant=original'))
  assert(details.includes(fixture + '/empty'))
  assert(details.includes(fixture + '/missing'))
  await openFirst()
  await until(() => evaluate(app, `!!document.querySelector('[data-image-detail]')`), 'first image detail again')
  await click('b.closest("[data-image-detail]") && b.textContent.trim() === "Upravit"')
  await until(() => evaluate(app, 'document.querySelector(".screen[data-image-tool]:not([hidden]) canvas")?.width === 12'), 'web image opened in editor')
  assert.equal(await evaluate(app, 'document.querySelector(".screen[data-image-tool]:not([hidden]) canvas").height'), 8)
  await navigateToImages()
  await navigate('Metadata')
  assert.equal(await captured(), initialCapture)
  assert.equal(await evaluate(app, 'document.querySelector(".url-trigger").title'), initialUrl)
  assert(await hasText('Metadata /open'))
  assert(!(await hasText('Obrázky (')))
  assert.equal(await indicator(), 'noindex/follow')
  assert.equal(await indicatorColor(), 'rgb(197, 22, 52)')
  assert(!(await hasText('private=omit')))
  console.log('Tab selection used the rendered DOM through native extension messaging.')

  await navigate('Strukturovaná data')
  await call('Page.navigate', { url: fixture + '/changed' }, existing)
  await until(() => hasText('WebPageStructured fixture /changed'), 'JSON-LD refresh after tab navigation')
  assert(!(await hasText('Structured fixture /open')))
  await navigate('Metadata')
  assert(await hasText('Metadata /changed'))
  assert(!(await hasText('Metadata /open')))
  assert.equal(await indicator(), 'noindex/nofollow')
  assert.equal(await indicatorColor(), 'rgb(197, 22, 52)')

  await call('Page.navigate', { url: fixture + '/nofollow' }, existing)
  await until(async () => await indicator() === 'index/nofollow', 'nofollow without an indexing restriction')
  assert.equal(await indicatorColor(), 'rgb(0, 116, 65)')

  await navigate('OG')
  await call('Page.navigate', { url: fixture + '/canonical' }, existing)
  await until(() => evaluate(app, `document.querySelector('[data-field="og:title"] dd')?.textContent.includes('Social title /canonical')`), 'Open Graph refresh on the active OG tab')
  assert(!(await evaluate(app, `document.querySelector('[data-field="og:title"] dd')?.textContent.includes('Social title /changed')`)))
  await navigate('Metadata')
  await until(() => hasText('Metadata /canonical'), 'canonical metadata')
  await navigateToImages()
  const listed = (url) => evaluate(app, `[...document.querySelectorAll('[data-web-images] article[data-source]')].some(a => a.dataset.source === ${JSON.stringify(url)})`)
  await until(() => listed(fixture + '/css-photo'), 'CSS background listed')
  assert(await hasText('Pozadí CSS'))
  assert(await evaluate(existing, `document.elementsFromPoint(12, 12).some(el => el.id === 'css-fixture') &&
    getComputedStyle(document.getElementById('css-fixture')).backgroundImage.includes('/css-photo')`))
  await call('Page.bringToFront', {}, existing)
  const paintedFixture = (await call('Page.captureScreenshot', { fromSurface: true }, existing)).data
  await evaluate(existing, 'document.getElementById("css-fixture").style.backgroundImage = "none"')
  await delay(120)
  assert.notEqual((await call('Page.captureScreenshot', { fromSurface: true }, existing)).data, paintedFixture)
  await call('Page.bringToFront', {}, app)

  assert.equal(await indicator(), 'index/follow')
  assert.equal(await indicatorColor(), 'rgb(0, 116, 65)')

  await navigateToImages()
  await click('b.classList.contains("url-trigger")')
  await evaluate(app, `const input = document.querySelector('#manual-url')
    input.value = ${JSON.stringify(fixture + '/redirect')}; input.form.requestSubmit()`)
  // #132: no stale indexability while the new address loads; the chip returns with the new result.
  await until(async () => await indicator() !== 'index/follow', 'robots indicator reset while loading')
  assert(!(await listed(fixture + '/image/canonical?variant=original')))
  await until(() => listed(fixture + '/image/manual?variant=original'), 'updated images after changing the selected URL')
  assert.equal(await evaluate(app, `document.querySelector('${activeSection}').getAttribute('aria-label')`), 'Page Inspector')
  await navigate('OG')
  assert(await evaluate(app, `document.querySelector('[data-field="og:title"] dd')?.textContent.includes('Social title /manual')`))
  assert(!(await evaluate(app, `document.querySelector('[data-field="og:title"] dd')?.textContent.includes('Social title /canonical')`)))
  await navigate('Odkazy')
  assert(await hasText(fixture + '/internal/manual'))
  await navigate('Nadpisy')
  assert(await renderedH1('/manual'))
  await navigate('Metadata')
  assert(await hasText('Metadata /manual'))
  assert(!(await hasText('Metadata /canonical')))
  assert.equal(await indicator(), 'index/follow')
  assert.equal(await indicatorColor(), 'rgb(0, 116, 65)')
  assert(!(await hasText('private=omit')))
  const { targetInfos } = await call('Target.getTargets')
  assert(!targetInfos.some((target) => target.url.startsWith(fixture + '/manual')))
  console.log('Navigation refreshed the result and manual URL analysis closed its background tab.')

  await navigate('Strukturovaná data')
  await click('b.classList.contains("url-trigger")')
  await evaluate(app, `(() => { const input = document.querySelector('#manual-url')
    input.value = ${JSON.stringify(fixture + '/tariffs')}; input.form.requestSubmit() })()`)
  const panel = 'section[aria-label="Page Inspector"] article[data-inspector-section]'
  const count = (status) => evaluate(app, `document.querySelector('${panel} [data-count=${status}]')?.textContent ?? null`)
  // #94 I9: products are entities in a list; each opens a readable detail with its comparison against the card.
  const detail = `${panel} [data-entity-detail]`
  const openEntity = (type) => evaluate(app, `document.querySelector('${panel} tr[data-entity=${type}] button')?.click()`)
  await until(() => evaluate(app, `!!document.querySelector('${panel} tr[data-entity=ProductGroup]')`), 'structured data product group')
  // #94 B10/I8: the card and price comparison moved from Structured Data to its own Inspector section.
  assert.equal(await evaluate(app,`document.querySelectorAll('${panel} [data-tariff]').length`),0,
    'price comparison is not repeated in Structured Data')
  assert.deepEqual([await count('match'), await count('mismatch'), await count('warning'), await count('review'), await count('unknown')], ['19', '3', '2', '0', '2'])
  assert(await hasText('Karty na webu bez strukturovaných dat · Oneplay na zkoušku'))
  // #94 I9: the group opens a readable detail; its product tree selects each product with its comparison to the card.
  await openEntity('ProductGroup')
  await until(() => evaluate(app, `!!document.querySelector('${detail} .structured-tree')`), 'product tree')
  assert.deepEqual(await evaluate(app, `Array.from(document.querySelectorAll('${detail} .structured-node .font-semibold'), n => n.textContent)`),
    ['Oneplay Komfort', 'Oneplay tarif Extra Zábava s HBO Max'])
  let productDetails = ''
  for (const index of [0, 1]) {
    await evaluate(app, `document.querySelectorAll('${detail} .structured-node')[${index}].click()`)
    await until(() => evaluate(app, `document.querySelectorAll('${detail} .structured-node')[${index}].getAttribute('aria-current') === 'true'`), 'product ' + index)
    productDetails += await evaluate(app, `document.querySelector('${detail}').innerText`)
    // #94 Iris I9: each product row, its frame and its arrow stay in the list column; the list stays compact.
    assert(await evaluate(app, `(() => { const nav = document.querySelector('${detail} nav[aria-label="Produkty ve skupině"]'), edge = nav.nextElementSibling.getBoundingClientRect().left
      return [...nav.querySelectorAll('.structured-node, .structured-node *')].every(n => n.getBoundingClientRect().right <= edge) })()`), 'product list stays in its column')
  }
  for (const part of ['Počet TV kanálů: web 69 · data 66', '199 Kč\n', 'Dostupné',
    'Cena (O2 Spolu)', 'web 249 Kč · aktuální · data 349 Kč', 'Platnost skončila', 'Všechny kontroly'])
    assert(productDetails.includes(part), part + ' · ' + productDetails)
  await click('b.textContent.trim() === "Zpět na přehled"')
  await openEntity('FAQPage')
  await until(() => evaluate(app, `document.querySelector('${detail}')?.innerText.includes('Fixture otázka?')`), 'FAQ readable view')
  await click('b.textContent.trim() === "Zpět na přehled"')
  await click('b.textContent.startsWith("Jen problémy")')
  assert(await evaluate(app, `!!document.querySelector('${panel} tr[data-entity=ProductGroup]') && !document.querySelector('${panel} tr[data-entity=FAQPage]')`))
  await click('b.textContent.startsWith("Jen problémy")')
  assert(await evaluate(app, `!!document.querySelector('${panel} tr[data-entity=FAQPage]')`))
  await evaluate(app, `document.querySelector('section[aria-label="Page Inspector"] nav button[data-section="Offers"]').click()`)
  await until(() => evaluate(app,`document.querySelectorAll('${panel} [data-tariff]').length === 3`),
    'two linked products and one DOM-only card in shared Inspector comparison')
  // The card's source data keep the origin of an animated counter.
  await evaluate(app, `[...document.querySelectorAll('${panel} [data-tariff]')].find(c => c.textContent.includes('69'))?.querySelector('footer button').click()`)
  await click('b.getAttribute("role") === "tab" && b.textContent === "Zdrojová data"')
  await until(() => hasText('Televizních kanálů · 69 (animovaný čítač, hodnota ze zdrojového HTML)'), 'card parameters keep the source of an animated counter')
  // #94 I8: the real card is offered as an on-demand screenshot of its element (never stored), next to its text.
  assert(await evaluate(app, `(c => !!c && c.textContent.includes('Karta na stránce') && !c.querySelector('img'))(document.querySelector('${panel} [data-card-shot]'))`), 'card screenshot offered, not taken')
  await click('b.textContent.trim() === "Zpět na přehled"')
  // #94 I8: the Inspector states facts; the Preflight verdict colour is not used there.
  assert.equal(await evaluate(app,`document.querySelectorAll('${panel} [data-tariffs] .text-destructive').length`),0)
  console.log('Structured data compared JSON-LD products, offers and properties with the visible tariff cards.')
  await checkInspectorScroll(app, click, navigate)
  await checkPdfScroll(app, click)

  await checkAssetEvidence(app)
  await checkOccurrenceWrites(app)
  await checkCollector(app)
  await checkSiteSearch(app, click)
  const hosted = await newAccessCaller(appUrl + 'next/')
  await until(() => evaluate(hosted, 'Boolean(document.querySelector("header nav"))'), 'Pages preview')
  await checkExtensionFoundation(hosted, id)
  await checkDomainIdentity(app)
  await checkSiteAccessLifecycle()
  await checkSiteAccessHeadless(hosted, id)
}

/**
 * #101: in PDF dokumenty only the document table scrolls. Source, search, batch actions and the column header stay in
 * place, the last row is reachable and usable above the dock, and the page itself never scrolls.
 */
async function checkPdfScroll(app, click) {
  await evaluate(app, `document.querySelector('nav.dock a[href="#/tools/pdf"]').click()`)
  await click('b.classList.contains("url-trigger")')
  await evaluate(app, `(() => { const input = document.querySelector('#manual-url')
    input.value = ${JSON.stringify(fixture + '/long-pdf')}; input.form.requestSubmit() })()`)
  const panel = 'section[aria-label="PDF"] .pdf-panel'
  await until(() => evaluate(app, `document.querySelectorAll('${panel} tbody tr').length === 60`), 'long PDF list')
  assert.deepEqual(await evaluate(app, `Array.from(document.querySelectorAll('${panel} tbody tr'), row =>
    row.querySelector('.pdf-name > span').textContent + ' · ' + row.querySelector('.pdf-col-size').textContent).slice(3, 6)`),
    ['Dokument 4 · 40 kB', 'Dokument 5 · —', 'Dokument 6 · 60 kB'], 'names and sizes from the table cells')
  const state = () => evaluate(app, `(() => {
    const box = (selector) => { const r = document.querySelector(selector).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom)] }
    const list = document.querySelector('${panel} .pdf-scroll')
    const area = list.getBoundingClientRect()
    const rows = list.querySelectorAll('tbody tr')
    const last = rows[rows.length - 1].getBoundingClientRect()
    const button = rows[rows.length - 1].querySelector('.pdf-col-actions button').getBoundingClientRect()
    const hit = document.elementFromPoint(button.left + button.width / 2, button.top + button.height / 2)
    return { page: document.scrollingElement.scrollTop, list: Math.round(list.scrollTop), max: list.scrollHeight - list.clientHeight,
      header: box('${panel} .pdf-header'), toolbar: box('${panel} .pdf-toolbar'), head: box('${panel} thead th'),
      area: [Math.round(area.top), Math.round(area.bottom)], dockTop: Math.round(document.querySelector('nav.dock').getBoundingClientRect().top),
      lastShown: last.top >= area.top - 1 && last.bottom <= area.bottom + 1,
      lastUsable: !!hit?.closest('tr') && hit.closest('tr') === rows[rows.length - 1] }
  })()`)
  for (const [width, height] of [[1366, 768], [1024, 600]]) {
    await setViewport(app, { width, height })
    await evaluate(app, `document.querySelector('${panel} .pdf-scroll').scrollTop = 0`)
    const start = await state()
    assert(start.max > 200, `the document table scrolls on its own at ${width} × ${height}`)
    const { x, y } = await evaluate(app, `(() => { const r = document.querySelector('${panel} .pdf-scroll').getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 } })()`)
    for (let step = 0; step < 40 && !(await state()).lastShown; step++) {
      await call('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: 480 }, app)
      await delay(100)
    }
    const end = await state()
    assert.equal(end.page, 0, `the page itself does not scroll (${width} × ${height})`)
    assert(end.list > 0 && end.lastShown && end.lastUsable, `the last row is reachable and usable at ${width} × ${height}`)
    for (const part of ['header', 'toolbar', 'area']) assert.deepEqual(end[part], start[part], `${part} stays in place at ${width} × ${height}`)
    assert.equal(end.head[0], end.area[0], `the column header stays at the top of the list (${width} × ${height})`)
    assert(end.area[1] <= end.dockTop, `the list ends above the dock (${width} × ${height})`)
  }
  await setViewport(app)
  console.log('Verified PDF dokumenty with 60 documents at 1366 × 768 and 1024 × 600: only the table scrolls, header, search, actions and column header stay, last row usable above the dock.')
}

/**
 * #103 review: with long lists the Inspector keeps its page context, evidence, section title and filters in place while
 * the section's own content scrolls; every section opens at its start; a short window never puts the dock over content.
 */
async function checkInspectorScroll(app, click, navigate) {
  const scroller = 'section[aria-label="Page Inspector"] [data-inspector-scroll]'
  await navigate('Nadpisy')
  await click('b.classList.contains("url-trigger")')
  await evaluate(app, `(() => { const input = document.querySelector('#manual-url')
    input.value = ${JSON.stringify(fixture + '/long')}; input.form.requestSubmit() })()`)
  await until(() => evaluate(app, `document.querySelectorAll('${scroller} [data-heading-index]').length >= 100`), 'long headings listed')
  const open = async (name, title) => {
    await until(() => evaluate(app, `!!document.querySelector('section[aria-label="Page Inspector"] nav button[data-section="${name}"]')`), 'Inspector sections')
    await evaluate(app, `document.querySelector('section[aria-label="Page Inspector"] nav button[data-section="${name}"]').click()`)
    await until(() => evaluate(app, `document.querySelector('section[aria-label="Page Inspector"] article h2')?.textContent === '${title}'`), 'Inspector section ' + title)
  }
  const wheel = async (selector, deltaY) => {
    const { x, y } = await evaluate(app, `(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 120) } })()`)
    await call('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY }, app)
    await delay(150)
  }
  const state = (rows) => evaluate(app, `(() => {
    const box = (selector) => { const r = document.querySelector(selector)?.getBoundingClientRect(); return r && [Math.round(r.top), Math.round(r.bottom)] }
    const list = document.querySelector('${scroller}')
    const area = list.getBoundingClientRect()
    const dock = document.querySelector('nav.dock').getBoundingClientRect()
    const filters = list.querySelector('.inspector-filters')?.getBoundingClientRect()
    // Every row that shows inside the scroll area is itself under its centre: no filters or dock on top.
    const edge = Math.max(area.top, filters?.bottom ?? area.top)
    const shown = [...list.querySelectorAll(${JSON.stringify(rows)})].filter(row => {
      const r = row.getBoundingClientRect(); return r.bottom > edge + 2 && r.top < area.bottom - 2 })
    const free = (row) => {
      const r = row.getBoundingClientRect()
      const top = Math.max(r.top, edge), bottom = Math.min(r.bottom, area.bottom)
      return row.contains(document.elementFromPoint(r.left + Math.min(r.width / 2, 40), (top + bottom) / 2))
    }
    const covered = shown.filter(row => !free(row)).length
    // #103 re-review: at least one row must be readable, whole or (taller than the free space) filling all of it.
    const readable = shown.filter(row => { const r = row.getBoundingClientRect()
      const seen = Math.min(r.bottom, area.bottom) - Math.max(r.top, edge)
      return seen >= Math.min(r.height, area.bottom - edge) - 1 && free(row) }).length
    return { page: document.scrollingElement.scrollTop, list: Math.round(list.scrollTop), max: list.scrollHeight - list.clientHeight,
      evidence: box('section[aria-label="Page Inspector"] [data-evidence-line]'),
      title: box('section[aria-label="Page Inspector"] article h2'), filters: filters && [Math.round(filters.top), Math.round(filters.bottom)],
      area: [Math.round(area.top), Math.round(area.bottom)], dockTop: Math.round(dock.top), shown: shown.length, covered, readable,
      sticky: list.hasAttribute('data-sticky-filters'),
      last: shown.includes(list.querySelectorAll(${JSON.stringify(rows)})[list.querySelectorAll(${JSON.stringify(rows)}).length - 1]) }
  })()`)
  for (const [width, height] of [[1366, 768], [1440, 900], [1920, 1080]]) {
    await setViewport(app, { width, height })
    await open('Headings', 'Nadpisy')
    const start = await state('[data-heading-index]')
    assert.equal(start.list, 0, 'Headings open at their start')
    assert(start.max > 400, `the heading list scrolls on its own at ${width} × ${height}`)
    let middle
    for (let step = 0; step < 40 && (await state('[data-heading-index]')).list < start.max / 2; step++) await wheel(scroller, 240)
    middle = await state('[data-heading-index]')
    for (let step = 0; step < 80 && !(await state('[data-heading-index]')).last; step++) await wheel(scroller, 480)
    const end = await state('[data-heading-index]')
    for (const [label, now] of [['middle', middle], ['end', end]]) {
      assert.equal(now.page, 0, `the page itself stays at ${label} (${width} × ${height})`)
      assert(now.list > 0, `the list moved at ${label}`)
      for (const part of ['context', 'evidence', 'title', 'area']) {
        assert.deepEqual(now[part], start[part], `${part} stays in place at ${label} of the headings (${width} × ${height})`)
      }
      // The filters scroll up with the summary above them and then stay at the top edge of the list.
      assert(start.filters[0] >= start.area[0] && start.filters[1] <= start.area[1], 'filters start in view')
      assert.equal(now.filters[0], now.area[0], `filters stay at the top of the list at ${label} (${width} × ${height})`)
      assert(now.readable > 0 && now.covered === 0, `whole headings are readable and none covered at ${label} (${width} × ${height})`)
      assert(now.sticky, `with enough room the heading filters stick (${width} × ${height})`)
      assert(now.area[1] <= now.dockTop, 'the scroll area ends above the dock')
    }
    assert(end.last, `the last heading is reachable at ${width} × ${height}`)
    // A section opened from the end of another starts at its own beginning.
    await evaluate(app, `document.querySelector('section[aria-label="Page Inspector"] nav button[data-section="Links"]').click()`)
    await until(() => evaluate(app, `document.querySelector('section[aria-label="Page Inspector"] article h2')?.textContent === 'Odkazy a CTA'`), 'Links after Headings')
    const links = await state('tbody tr')
    assert.equal(links.list, 0, 'Links do not inherit the position of Headings')
    assert.deepEqual(links.title, start.title, 'the Links title is in view')
    for (let step = 0; step < 80 && !(await state('tbody tr')).last; step++) await wheel(scroller, 480)
    const linksEnd = await state('tbody tr')
    assert(linksEnd.list > 0 && linksEnd.readable > 0 && linksEnd.covered === 0 && linksEnd.page === 0, 'Links scroll on their own: ' + JSON.stringify(linksEnd))
    await evaluate(app, `document.querySelector('section[aria-label="Page Inspector"] nav button[data-section="Images"]').click()`)
    await until(() => evaluate(app, `document.querySelectorAll('${scroller} [data-web-images] article').length >= 90`), 'long images listed')
    const images = await state('[data-web-images] article')
    assert.equal(images.list, 0, 'Images do not inherit the position of Links')
    // A sliver of the last row is not the end of the list. Keep using the real
    // wheel until the scroll limit, including after image metadata settles.
    let imagesEnd = images
    for (let step = 0; step < 120 && (!imagesEnd.last || imagesEnd.max - imagesEnd.list > 1); step++) {
      await wheel(scroller, 600)
      imagesEnd = await state('[data-web-images] article')
    }
    assert(imagesEnd.max - imagesEnd.list <= 1, 'image list reaches its end: ' + JSON.stringify(imagesEnd))
    assert(imagesEnd.last && imagesEnd.readable > 0 && imagesEnd.covered === 0 && imagesEnd.page === 0, `the last image is reachable at ${width} × ${height} ${JSON.stringify(imagesEnd)}`)
    // A tall occurrences table can unpin the toolbar. It must remain in view
    // and closing it from a pinned toolbar must return to the same image row.
    if (imagesEnd.sticky) {
      const toggle = () => evaluate(app, `document.querySelector('${scroller} .astra-image-details summary').click()`)
      await toggle()
      await until(() => evaluate(app, `(() => {
        const list = document.querySelector('${scroller}'), area = list.getBoundingClientRect()
        const details = list.querySelector('.astra-image-details[open]')?.getBoundingClientRect()
        return details && details.top >= area.top - 1 && details.bottom <= area.bottom + 1
      })()`), 'the occurrence breakdown is visible from the last image row')
      await toggle()
      await until(async () => {
        const now = await state('[data-web-images] article')
        return now.sticky && now.last && now.readable && now.max - now.list <= 1
      }, 'closing occurrences restores the last image row')
    }
  }
  // #103 re-review: just above the 584 px limit wrapped filters would fill the list. They then scroll away with the
  // content; whole rows stay readable and every control reached with Tab is the element under its own centre.
  const roomy = async (label) => {
    for (const [name, title, rows] of [['Headings', 'Nadpisy', '[data-heading-index]'], ['Links', 'Odkazy a CTA', 'tbody tr'],
      ['Images', 'Obrázky', '[data-web-images] article'], ['Assets', 'Assety', '[data-asset]']]) {
      await open(name, title)
      if (name === 'Images') await until(() => evaluate(app, `document.querySelectorAll('${scroller} [data-web-images] article').length >= 90`), 'images listed')
      if (!(await evaluate(app, `!!document.querySelector('${scroller} .inspector-filters') && document.querySelectorAll('${scroller} ${rows}').length > 0`))) {
        assert.equal(name, 'Assets', `${title} has filters and rows (${label})`)
        continue
      }
      for (let moved = 0; moved < 1900; moved += 380) await wheel(scroller, 380)
      // The final wheel event can still be snapping a gallery row into place.
      // Measure settled geometry, independent of how many cards fit across.
      if (name === 'Images') await evaluate(app, `(async () => {
        const area = document.querySelector('${scroller}')
        let y = area.scrollTop, still = 0
        for (let frame = 0; frame < 60 && still < 4; frame++) {
          await new Promise(resolve => requestAnimationFrame(resolve))
          still = area.scrollTop === y ? still + 1 : 0
          y = area.scrollTop
        }
        if (still !== 4) throw Error('Image gallery did not settle')
      })()`)
      const after = await state(rows)
      assert(after.list > 0 && after.page === 0, `${title} scrolled inside its list (${label})`)
      assert(after.readable > 0 && after.covered === 0, `${title}: whole rows stay readable after scrolling (${label}, sticky ${after.sticky}) ${JSON.stringify(after)}`)
      const free = after.area[1] - Math.max(after.area[0], after.filters[1])
      assert(free >= (after.area[1] - after.area[0]) / 2 - 1, `${title}: at least half of the list shows rows (${label}, free ${free} px)`)
      if (after.sticky) assert(free >= 159, `${title}: sticky filters leave room (${label})`)
      // Keyboard from the last filter control into the rows.
      await evaluate(app, `[...document.querySelectorAll('${scroller} .inspector-filters :is(button, select, input):not(:disabled)')].at(-1).focus()`)
      let reached = false
      for (let step = 0; step < 8 && !reached; step++) {
        await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, app)
        await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, app)
        const focus = await evaluate(app, `(() => { const e = document.activeElement, r = e.getBoundingClientRect()
          const row = e.closest(${JSON.stringify(rows)}), inFilters = !!e.closest('.inspector-filters')
          return { row: !!row, inFilters, own: e.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)) } })()`)
        if (focus.inFilters) continue
        if (!focus.row) break
        reached = true
        assert(focus.own, `${title}: the focused row control is not covered (${label})`)
      }
      if (name === 'Links' || name === 'Images') assert(reached, `${title}: Tab reaches a row control (${label})`)
    }
  }
  for (const [width, height] of [[1024, 600], [1024, 590]]) {
    await setViewport(app, { width, height })
    await roomy(`${width} × ${height}`)
  }
  // The same with a page address that wraps to two lines in the page context.
  await click('b.classList.contains("url-trigger")')
  await evaluate(app, `(() => { const input = document.querySelector('#manual-url')
    input.value = ${JSON.stringify(fixture + '/long/' + 'axo-layout-review-'.repeat(6))}; input.form.requestSubmit() })()`)
  await until(() => evaluate(app, `!!document.querySelector('.url-trigger')?.title.includes('axo-layout-review-axo')`), 'long address selected')
  await open('Headings', 'Nadpisy')
  await until(() => evaluate(app, `document.querySelectorAll('${scroller} [data-heading-index]').length >= 100`), 'long address analysed')
  await setViewport(app, { width: 1093, height: 614 })
  // #94 Iris: with no technical line, a long address cannot push the title band; its actions stay on one row beside the title.
  assert(await evaluate(app, `(() => { const h = document.querySelector('section[aria-label="Page Inspector"] header'), t = h.querySelector('h1, h2').getBoundingClientRect()
    return [...h.querySelectorAll('button, a')].every(b => { const r = b.getBoundingClientRect(); return r.width > 0 && r.top < t.bottom && r.right <= innerWidth })
      && !h.textContent.includes('axo-layout-review-axo') })()`), 'the Inspector title band stays one row with a long address')
  await roomy('1093 × 614, long address')
  // Short window (200 % zoom of 1366 × 768): the area between header and dock scrolls; the dock never lies over it.
  await setViewport(app, { width: 683, height: 384 })
  await open('Headings', 'Nadpisy')
  const lowRows = 'section[aria-label="Page Inspector"] [data-heading-index]'
  for (const offset of [0, 154, 1200, 'end']) {
    await evaluate(app, `document.querySelector('main').scrollTo(0, ${offset === 'end' ? "document.querySelector('main').scrollHeight" : offset})`)
    await delay(100)
    const low = await evaluate(app, `(() => {
      const dock = document.querySelector('.app-footer').getBoundingClientRect()
      const main = document.querySelector('main').getBoundingClientRect()
      const rows = [...document.querySelectorAll('${lowRows}')].filter(row => { const r = row.getBoundingClientRect(); return r.bottom > main.top + 2 && r.top < main.bottom - 2 })
      const covered = rows.filter(row => { const r = row.getBoundingClientRect()
        const y = (Math.max(r.top, main.top) + Math.min(r.bottom, main.bottom)) / 2
        return !row.contains(document.elementFromPoint(r.left + Math.min(r.width / 2, 40), y)) }).length
      return { overlap: dock.top < main.bottom - 0.5, covered, rows: rows.length, page: document.scrollingElement.scrollTop, dockBottom: dock.bottom }
    })()`)
    assert(!low.overlap, `the dock never lies over the content in a short window (offset ${offset})`)
    assert(([0, 154].includes(offset) || low.rows > 0) && low.page === 0 && low.dockBottom === 384, `headings in view and the dock visible (offset ${offset})`)
    assert.equal(low.covered, 0, `no heading in view is covered in a short window (offset ${offset})`)
  }
  // Keyboard: every link row reached with Tab ends in view and outside the dock.
  await open('Links', 'Odkazy a CTA')
  await until(() => evaluate(app, `document.querySelector('${scroller}')?.tabIndex === -1`), 'the non-scrolling section is not a full-page tab stop')
  await evaluate(app, `document.querySelector('main').scrollTo(0, 0); [...document.querySelectorAll('${scroller} .inspector-filters button:enabled')].at(-1).focus()`)
  let tabbed = 0
  for (let step = 0; step < 16; step++) {
    await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, app)
    await call('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 }, app)
    const focus = await evaluate(app, `(() => { const r = document.activeElement.getBoundingClientRect(), d = document.querySelector('.app-footer').getBoundingClientRect()
      return { label: (document.activeElement.ariaLabel || document.activeElement.textContent).trim().slice(0, 40), scrollTop: document.querySelector('main').scrollTop, inMain: !!document.activeElement.closest('main'), top: r.top, bottom: r.bottom, dockTop: d.top, dockBottom: d.bottom, height: innerHeight } })()`)
    if (!focus.inMain) break
    assert(await evaluate(app, "!!document.activeElement.closest('tbody tr')"), 'Tab advances through the actual link rows')
    tabbed++
    assert(!(focus.bottom > focus.dockTop && focus.top < focus.dockBottom), `keyboard focus never sits under the dock: ${JSON.stringify(focus)}`)
    assert(focus.top >= 64 && focus.bottom <= focus.dockTop, 'keyboard focus is in view between header and dock')
  }
  assert(tabbed >= 10, 'keyboard moved through the link rows')
  await setViewport(app)
  await open('Headings', 'Nadpisy')
  console.log('Verified Inspector scrolling with 104 headings, 106 links and 98 images: fixed context and filters, per-section position, no dock overlap in a short window.')
}

/** Page captures are stored as assets unique per domain, with every occurrence on every page. */
async function checkAssetEvidence(app) {
  const host = new URL(fixture).hostname
  const pageOf = (path) => fixture + path
  let stored
  await until(async () => {
    stored = await readDatabase(app, 'axo', ['assets', 'occurrences'])
    return ['/open', '/changed', '/manual'].every((path) => stored?.occurrences?.some(({ pageUrl }) => pageUrl === pageOf(path)))
  }, 'captured pages stored as asset occurrences')
  const { assets, occurrences } = stored
  assert(assets.length && assets.every(({ domain, source }) => domain === host && source === 'dom'))
  assert.equal(new Set(assets.map(({ key }) => key)).size, assets.length, 'one asset per address within the domain')
  for (const { assetId } of occurrences) assert(assets.some(({ id }) => id === assetId), 'every occurrence points to a stored asset')
  // The same file on one page: one asset, two occurrences told apart by their position.
  const pictureKey = pageOf('/image/open?variant=original')
  const picture = assets.find(({ key }) => key === pictureKey)
  const openChannel = occurrences.find(({ pageUrl }) => pageUrl === pageOf('/open'))?.channel
  const onOpen = occurrences.filter(({ assetId, pageUrl, channel }) => assetId === picture?.id && pageUrl === pageOf('/open') && channel === openChannel)
  assert.equal(onOpen.length, 2)
  assert.notEqual(onOpen[0].position, onOpen[1].position)
  assert.deepEqual(onOpen.map(({ visible }) => visible).sort(), [false, true])
  // The same file on several pages of the domain: still one asset.
  const shared = assets.filter(({ key }) => key === pageOf('/missing'))
  assert.equal(shared.length, 1)
  const pages = new Set(occurrences.filter(({ assetId }) => assetId === shared[0].id).map(({ pageUrl }) => pageUrl))
  assert(pages.size >= 3, `shared asset seen on ${pages.size} pages`)
  // The collector says whether the page address had a query, without its value: /changed has none.
  const { captures } = await readDatabase(app, 'axo', ['captures'])
  assert(captures.some(({ pageUrl }) => pageUrl === pageOf('/changed')))
  assert(occurrences.filter(({ pageUrl }) => pageUrl === pageOf('/changed')).every(({ channel }) => channel === 'page'))
  assert(!JSON.stringify(stored).includes('private=omit'), 'the page query is not stored')
  // An element without a source never turns the page address into an asset.
  assert(!assets.some(({ key }) => ['/open', '/changed', '/manual'].some((path) => key === pageOf(path))))
  // A repeated capture of a page replaces its occurrences instead of adding duplicates.
  const perPage = occurrences.filter(({ pageUrl, channel }) => pageUrl === pageOf('/open') && channel === openChannel).map(({ position }) => position)
  assert.equal(new Set(perPage).size, perPage.length)
  console.log(`Stored ${assets.length} domain-unique assets with ${occurrences.length} occurrences, including repeated use on one page and across pages.`)
}

// Site search over pages stored in IndexedDB; fetching live www.o2.cz pages is checked manually.
async function checkSiteSearch(app, click) {
  const fetchedAt = Date.UTC(2026, 0, 2)
  const seed = [{
    url: 'https://www.o2.cz/a', status: 'ok', origin: 'sitemap', source: 'html', fetchedAt, title: 'Stránka A',
    sections: [{ heading: '', text: 'Úvodní text o Rodinném sledování.' },
      { heading: 'Rodinné sledování', level: 2, text: 'Rodinné sledování stojí 99 Kč. Také rodinne sledovani bez diakritiky.' }],
    layout: 'Menu Rodinné sledování', meta: [{ name: 'title', value: 'Stránka A' }], headings: [{ level: 2, text: 'Rodinné sledování' }],
    alts: ['Rodinné sledování na TV'], structured: ['Product\u0000Rodinné sledování · 99'],
  }, {
    url: 'https://www.o2.cz/podpora/b', status: 'ok', origin: 'sitemap', source: 'html', fetchedAt, title: 'Stránka B',
    // AXO 0.1 stored the redirect as it came, token included; the one-time copy must not carry it.
    finalUrl: 'https://www.o2.cz/podpora/b?token=synthetic18#x',
    sections: [{ heading: '', text: 'Nic tu není, jen balíček O₂ Spolu.' }], layout: '',
    meta: [{ name: 'canonical', value: 'https://www.o2.cz/podpora/b?token=synthetic18#x' }], headings: [], alts: [], structured: [],
  }, { url: 'https://www.o2.cz/c', status: 'pending', origin: 'custom' },
  { url: 'https://www.o2.cz/d', status: 'error', origin: 'sitemap', error: 'HTTP 404', httpStatus: 404, fetchedAt }]
  // The pages are stored the way AXO 0.1 stored them; the new shared database is removed first, so the
  // reload has to migrate them.
  const sitemapState = { sitemapsReadAt: fetchedAt, sitemaps: ['https://www.o2.cz/sitemap.xml'], updatedAt: fetchedAt }
  // Without an AXO 0.1 database nothing is marked, so data stored by 0.1 later is still imported.
  assert.equal((await readDatabase(app, 'axo', ['meta'])).meta.some(({ key }) => key === 'migration.axo-site-search'), false)
  await settle(app, `new Promise((resolve, reject) => {
    const removal = indexedDB.deleteDatabase('axo')
    removal.onerror = () => reject(removal.error)
    removal.onsuccess = () => {
      const request = indexedDB.open('axo-site-search', 1)
      request.onupgradeneeded = () => {
        request.result.createObjectStore('pages', { keyPath: 'url' })
        request.result.createObjectStore('state')
      }
      request.onsuccess = () => {
        const transaction = request.result.transaction(['pages', 'state'], 'readwrite')
        for (const page of ${JSON.stringify(seed)}) transaction.objectStore('pages').put(page)
        transaction.objectStore('state').put(${JSON.stringify(sitemapState)}, 'state')
        transaction.oncomplete = () => { request.result.close(); resolve(true) }
        transaction.onerror = () => reject(transaction.error)
      }
      request.onerror = () => reject(request.error)
    }
  })`)
  await call('Page.reload', {}, app)
  await until(() => evaluate(app, 'Boolean(document.querySelector("header nav"))'), 'reloaded AXO')
  await until(() => evaluate(app, 'document.body.textContent.includes("Starší texty")'), 'legacy rows withheld until a new read')
  await checkMigration(app, seed, sitemapState)
  // Rebuild using real Collector writes. A copied legacy title/section must
  // never masquerade as a newly protected page, even after an interruption.
  const bodies = [
    '<title>Stránka A</title><p>Úvodní text o Rodinném sledování.</p><h2>Rodinné sledování</h2>' +
      '<p>Rodinné sledování stojí 99 Kč. Také rodinne sledovani bez diakritiky.</p><header>Menu Rodinné sledování</header>' +
      '<img alt="Rodinné sledování na TV"><script type="application/ld+json">{"@type":"Product","name":"Rodinné sledování","price":99,"nested":[{"token":"ProbeToken"}]}</script><form>ProbeForm</form>',
    '<title>Stránka B</title><p>Nic tu není, jen balíček O₂ Spolu.</p>',
  ]
  await settle(app, `(async () => {
    ${await collectorModule()}
    const urls = ${JSON.stringify(seed.map(row => row.url))}
    for (const [i, body] of ${JSON.stringify(bodies)}.entries()) {
      await axoCollector.collectServed(urls[i], 'sitemap', {page:{body, finalUrl:urls[i], status:200, contentType:'text/html'}})
    }
  })()`)
  await call('Page.reload', {}, app)
  await until(() => evaluate(app, 'Boolean(document.querySelector("header nav"))'), 'reindexed AXO')
  await evaluate(app, `document.querySelector('header a[href="#/dashboard"]').click()`)
  await until(() => evaluate(app, 'document.querySelector(".dashboard-global-search [aria-live]")?.textContent.includes("2 z 4 URL")'), 'real Web Brain status on Dashboard')
  await evaluate(app, `(() => {
    const input = document.querySelector('.dashboard-global-search input')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'rodinné sledování')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await evaluate(app, 'document.querySelector(".dashboard-global-search form").requestSubmit()')
  await until(() => evaluate(app, 'location.hash === "#/tools/search" && document.querySelector("[data-result=occurrences]")?.textContent === "3"'),
    'Dashboard Global Search shows real results from the local index')
  const section = 'main section[aria-label="Hledání"]'
  const stat = (name) => evaluate(app, `document.querySelector('${section} [data-pages=${name}]')?.textContent ?? null`)
  await until(async () => await stat('total') === '4', 'stored pages loaded')
  assert.deepEqual([await stat('ok'), await stat('error'), await stat('blocked'), await stat('pending')], ['2', '1', '0', '1'])
  const setValue = (selector, value) => evaluate(app, `(() => {
    const input = document.querySelector('${section} ${selector}')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, ${JSON.stringify(value)})
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  const toggle = (label, checked) => evaluate(app, `(() => {
    const box = Array.from(document.querySelectorAll('${section} label')).find((item) => item.textContent.trim() === ${JSON.stringify(label)}).querySelector('input')
    if (box.checked !== ${checked}) box.click()
  })()`)
  const find = async (query, url = '') => {
    await setValue('input[type=search]', query)
    await setValue('input[aria-label="Část URL"]', url)
    await click('b.textContent === "Hledat"')
    return evaluate(app, `['searched', 'pages', 'occurrences'].map((name) => document.querySelector('${section} [data-result=' + name + ']')?.textContent)`)
  }
  assert.deepEqual(await find('rodinné   sledování'), ['2', '1', '3'])
  assert(await evaluate(app, `document.querySelector('${section} [role=note]').textContent.includes('2 URL v rozsahu není načteno')`))
  assert.equal(await evaluate(app, `document.querySelector('${section} mark').textContent`), 'Rodinné sledování')
  assert.equal(await evaluate(app, `document.querySelector('${section} [data-result-url] ul li span').textContent`), 'Text · nadpis H2')
  assert.equal(await evaluate(app, `document.querySelector('${section} [data-result-url] a').target`), '_blank')
  await toggle('Rozlišovat diakritiku', true)
  assert.deepEqual(await find('rodinné sledování'), ['2', '1', '2'])
  await toggle('Rozlišovat diakritiku', false)
  await toggle('Rozlišovat velká a malá písmena', true)
  assert.deepEqual(await find('rodinne sledovani'), ['2', '1', '1'])
  await toggle('Rozlišovat velká a malá písmena', false)
  assert.deepEqual(await find('rodinn'), ['2', '1', '4'])
  await toggle('Celá slova', true)
  assert.deepEqual(await find('rodinn'), ['2', '0', '0'])
  await toggle('Celá slova', false)
  // O2 writes O₂; a typed O2 must find it and the highlight must cover the original characters.
  assert.deepEqual(await find('o2 spolu'), ['2', '1', '1'])
  assert.equal(await evaluate(app, `document.querySelector('${section} mark').textContent`), 'O₂ Spolu')
  for (const scope of ['Hlavička, menu a patička', 'Metadata', 'Nadpisy', 'ALT texty', 'Strukturovaná data']) await toggle(scope, true)
  assert.deepEqual(await find('rodinné sledování'), ['2', '1', '6'])
  assert.deepEqual(await find('rodinné sledování', '/podpora/'), ['1', '0', '0'])
  await find('rodinné sledování')
  const downloads = join(profile, 'downloads')
  await mkdir(downloads, { recursive: true })
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads })
  await click('b.textContent === "Export CSV"')
  const csvName = `axo-hledani-${new Date().toISOString().slice(0, 10)}.csv`
  let csv = ''
  await until(async () => {
    csv = await readFile(join(downloads, csvName), 'utf8').catch(() => '')
    return csv.includes('Strukturovaná data · Product')
  }, 'CSV export')
  assert(!csv.includes('Probe'), 'protected text excluded from the downloaded CSV')
  assert(csv.startsWith('\ufeff# Hledaný výraz: rodinné sledování; prohledáno URL: 2; neprohledáno nebo nedostupné: 2'))
  assert(csv.includes('URL,Title,Počet výskytů,Umístění,Úryvek,Data z,Stav dat,Úplnost,Poslední pokus,Výsledek pokusu,Zdroj obsahu'))
  assert.equal(csv.split('\r\n').filter((line) => line.startsWith('https://www.o2.cz/a,')).length, 6)
  console.log('Site search found phrases in stored pages with case, diacritics, whole-word, scope and URL filters, and exported CSV.')
  await evaluate(app, `(() => {
    const field = document.querySelector('textarea[aria-label="Vlastní seznam URL"]')
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(field, 'https://www.o2.cz/example?opaque=fixture24')
    field.dispatchEvent(new Event('input', { bubbles: true }))
    field.form.requestSubmit()
  })()`)
  await until(() => evaluate(app, 'document.body.textContent.includes("1 adres bylo vynecháno")'), 'preview address rejected before indexing')
}

/** The AXO 0.1 index is copied once, completely, without changing the old database or newer data. */
async function checkMigration(app, seed, sitemapState) {
  const byUrl = (pages) => [...pages].sort((left, right) => left.url.localeCompare(right.url))
  const current = await readDatabase(app, 'axo', ['pages', 'meta'])
  const copied = seed.map(({ url, status, origin, finalUrl, fetchedAt }, i) => status !== 'ok' ? seed[i] : {
    url, status: 'pending', origin, fetchedAt, needsRefresh: true,
    ...(finalUrl && { finalUrl: url, meta: [{ name: 'canonical', value: url }] }),
  })
  assert.deepEqual(byUrl(current.pages), byUrl(copied), 'every page migrated, without a redirect token')
  const marker = current.meta.find(({ key }) => key === 'migration.axo-site-search')?.value
  assert.deepEqual([marker?.found, marker?.added, marker?.kept, marker?.source], [4, 4, 0, 'axo-site-search'])
  assert.deepEqual(current.meta.find(({ key }) => key === 'search.state')?.value, sitemapState)
  const legacy = await readDatabase(app, 'axo-site-search', ['pages', 'state'])
  assert.deepEqual(byUrl(legacy.pages), byUrl(seed), 'the AXO 0.1 database is left unchanged')
  assert.deepEqual(legacy.state, [sitemapState])

  // Reloading does not migrate again.
  await call('Page.reload', {}, app)
  const stored = (status) => evaluate(app, `document.querySelector('main section[aria-label="Hledání"] [data-pages=${status}]')?.textContent ?? null`)
  await until(async () => await stored('total') === '4' && await stored('ok') === '0' && await stored('pending') === '3', 'legacy text stays unavailable after second start')
  const again = await readDatabase(app, 'axo', ['meta'])
  assert.deepEqual(again.meta.find(({ key }) => key === 'migration.axo-site-search')?.value, marker)

  // An interrupted migration is repeated, and a page saved in the new database meanwhile is kept.
  const newer = { url: seed[1].url, origin: 'sitemap', status: 'ok', protection: 1, title: 'Novější stránka B',
    fetchedAt: seed[1].fetchedAt + 1, sections: [], httpStatus: 200 }
  await settle(app, `new Promise((resolve, reject) => {
    const request = indexedDB.open('axo')
    request.onsuccess = () => {
      const transaction = request.result.transaction(['pages', 'meta'], 'readwrite')
      transaction.objectStore('meta').delete('migration.axo-site-search')
      transaction.objectStore('pages').put(${JSON.stringify(newer)})
      transaction.objectStore('pages').delete(${JSON.stringify(seed[0].url)})
      transaction.oncomplete = () => { request.result.close(); resolve(true) }
      transaction.onerror = () => reject(transaction.error)
    }
    request.onerror = () => reject(request.error)
  })`)
  await call('Page.reload', {}, app)
  await until(async () => await stored('total') === '4' && await stored('ok') === '1', 'index after repeated migration')
  const repeated = await readDatabase(app, 'axo', ['pages', 'meta'])
  const second = repeated.meta.find(({ key }) => key === 'migration.axo-site-search')?.value
  assert.deepEqual([second?.found, second?.added, second?.kept], [4, 1, 3])
  assert.deepEqual(repeated.pages.find(({ url }) => url === newer.url), newer, 'newer data is not overwritten by the old copy')
  assert.deepEqual(repeated.pages.find(({ url }) => url === seed[0].url), copied[0], 'a missing URL is restored without unverified text')
  console.log('Migrated the AXO 0.1 search index once and completely, kept the old database and newer pages, and repeated an interrupted migration.')
}

/** Bundles the real data-layer module with the project's Vite, for scenarios that the UI cannot time. */
async function bundle(entry, name) {
  const { build } = await import('vite')
  const output = await build({
    configFile: false, logLevel: 'silent',
    // React reads the mode from process.env, which a page does not have.
    define: { 'process.env.NODE_ENV': '"production"' },
    build: { write: false, minify: false, lib: { entry: resolve(entry), name, formats: ['iife'] } },
  })
  return [output].flat()[0].output[0].code
}
const dataModule = () => bundle('src/core/data/assets.ts', 'axoData')
const domainModule = () => bundle('scripts/domain-checks.ts', 'axoDomains')

/**
 * Occurrence rules (src/core/data/assets.ts) under every delivery order: incomplete, late, empty and
 * equal-time captures, clean and query/unknown addresses sharing a page key, shared assets, empty
 * sources and secret URL parameters. Every order of a scenario must give the same, expected state.
 */
async function checkOccurrenceWrites(app) {
  await evaluate(app, await dataModule())
  // Current captures include a measured scope. Missing legacy evidence may never remove an occurrence.
  const sample = await newPage(fixture + '/open')
  await until(() => evaluate(sample, 'document.readyState === "complete"'), 'occurrence sample')
  await evaluate(sample, await bundle('extension/collect.js','occurrenceReader'))
  const diagnostics = await settle(sample, 'occurrenceReader.collectMetadata(location.href, new WeakMap()).then(d => d.diagnostics)')
  await call('Target.closeTarget', { targetId:(await call('Target.getTargetInfo', {}, sample)).targetInfo.targetId })
  const image = (url) => ({ url, alt: null, kind: 'image', visible: true })
  // P: clean address, V: address with a query, U: older Data Bridge without hasQuery; T: truncated.
  const capture = (type, at, urls, base) => ({ at, data: {
    url: `${base}/PAGE`, images: urls.map((name) => image(name.includes(':') || !name.trim() ? name : `${base}/${name}.png`)),
    diagnostics:{...diagnostics, coverage:{...diagnostics.coverage, images:{state:'complete', processed:urls.length, total:urls.length}}},
    truncated: type.includes('T'), ...(type.startsWith('U') ? {} : { hasQuery: type.startsWith('V') }),
    title: '', metaTitle: '', description: '', canonical: '', robots: [], headings: [], links: [], openGraph: [], structured: [], structuredMarkup: [],
  } })
  const scenario = async (name, base, captures, expected) => {
    const orders = await settle(app, `(async () => {
      const captures = ${JSON.stringify(captures)}
      const permutations = (list) => list.length < 2 ? [list] : list.flatMap((item, index) =>
        permutations([...list.slice(0, index), ...list.slice(index + 1)]).map((rest) => [item, ...rest]))
      const orders = permutations(captures.map((_, index) => index))
      for (const [order, indexes] of orders.entries()) {
        for (const index of indexes) {
          const { data, at } = captures[index]
          await axoData.recordPageAssets({ ...data, url: data.url.replace('/PAGE', '/order-' + order) }, at)
        }
      }
      return orders.length
    })()`)
    const host = new URL(base).hostname
    const { assets, occurrences } = await readDatabase(app, 'axo', ['assets', 'occurrences'])
    const keys = new Map(assets.map(({ id, key }) => [id, key.replace(base + '/', '').replace(/\.png/, '')]))
    for (let order = 0; order < orders; order++) {
      const state = occurrences.filter(({ pageUrl }) => pageUrl === `${base}/order-${order}`)
        .map(({ channel, assetId, ordinal, seenAt }) => `${channel} ${keys.get(assetId)}#${ordinal}@${seenAt}`).sort()
      assert.deepEqual(state, [...expected.occurrences].sort(), `${name}: delivery order ${order}`)
    }
    const domainAssets = assets.filter(({ domain }) => domain === host)
    assert.deepEqual(domainAssets.map(({ id }) => keys.get(id)).sort(), [...expected.assets].sort(), `${name}: assets`)
    for (const { id } of domainAssets) assert(occurrences.some(({ assetId }) => assetId === id), `${name}: no asset without occurrence`)
    return orders
  }

  let orders = 0
  // Incomplete, late and empty captures of the clean address together with query and unknown variants
  // that share the page key and an asset (x). A later complete capture supersedes older clean evidence
  // only; variant evidence is never removed or outdated.
  const mixed = 'https://mixed.test'
  orders += await scenario('mixed', mixed, [
    capture('P', 100, ['a', 'x'], mixed), capture('P', 300, ['x', 'x'], mixed), capture('PT', 200, ['b'], mixed),
    capture('V', 150, ['v1', 'x'], mixed), capture('U', 250, ['v2'], mixed), capture('VT', 50, ['x'], mixed),
  ], { occurrences: ['page x#0@300', 'page x#1@300', 'variant v1#0@150', 'variant x#0@150', 'variant v2#0@250'], assets: ['x', 'v1', 'v2'] })

  // The review case: the same image on the clean address and on a variant, then an empty complete capture.
  const shared = 'https://shared.test'
  orders += await scenario('shared asset and empty capture', shared, [
    capture('V', 100, ['x'], shared), capture('P', 100, ['x'], shared), capture('P', 200, [], shared), capture('U', 150, ['x'], shared),
  ], { occurrences: ['variant x#0@150'], assets: ['x'] })

  // A late variant keeps its own occurrence; a late clean capture does not restore superseded evidence.
  const late = 'https://late.test'
  orders += await scenario('late captures', late, [
    capture('V', 200, ['b'], late), capture('V', 100, ['a'], late), capture('P', 300, ['c'], late), capture('P', 150, ['old'], late),
  ], { occurrences: ['variant b#0@200', 'variant a#0@100', 'page c#0@300'], assets: ['a', 'b', 'c'] })

  // Equal capture times: neither capture supersedes the other, so the result is their union.
  const tie = 'https://tie.test'
  orders += await scenario('equal times', tie, [
    capture('P', 100, ['old'], tie), capture('P', 400, [], tie), capture('P', 400, ['x'], tie), capture('P', 400, ['y', 'x'], tie),
  ], { occurrences: ['page x#0@400', 'page y#0@400'], assets: ['x', 'y'] })

  // A truncated capture after the original image was pushed beyond the 250-image limit.
  const cut = 'https://truncated.test'
  const inserted = Array.from({ length: 250 }, (_, index) => `inserted-${index}`)
  orders += await scenario('truncated', cut, [capture('P', 100, ['original'], cut), capture('PT', 200, inserted, cut)], {
    occurrences: ['page original#0@100', ...inserted.map((name) => `page ${name}#0@200`)], assets: ['original', ...inserted],
  })

  // Rotating signatures and tokens are not part of the identity; harmless variant parameters are.
  const signed = 'https://signed.test'
  orders += await scenario('rotating signatures', signed, [
    capture('P', 100, [`${signed}/photo.png?w=200&hdnts=exp~1~hmac=canary1`], signed),
    capture('P', 200, [`${signed}/photo.png?hdnts=exp~2~hmac=canary2&w=200`], signed),
    capture('V', 150, [`${signed}/photo.png?w=400&__token__=canary3`, `${signed}/photo.png?w=400&s=canary4`], signed),
  ], { occurrences: ['page photo?w=200#0@200', 'variant photo?w=400#0@150', 'variant photo?w=400#1@150'], assets: ['photo?w=200', 'photo?w=400'] })

  // No secret value or unknown parameter is stored, in any table.
  const secret = 'https://secret.test'
  await settle(app, `axoData.recordPageAssets(${JSON.stringify(capture('P', 100, [
    `${secret}/a.png?token=canary5&w=10`, `${secret}/a.png?X-Amz-Signature=canary6&X-Amz-Credential=canary7&w=10`,
    `https://user:canary8@secret.test/a.png?sig=canary9&se=2026-01-01&sp=r&w=10`, `${secret}/a.png?api_key=canary10&w=10`,
    `${secret}/a.png?Expires=1&Signature=canary11&Key-Pair-Id=canary12&w=10`, `${secret}/b.png?unknown=canary13&w=${'9'.repeat(40)}`,
    `${secret}/b.png?w=%3Cscript%3E`,
  ], secret).data)}, 100)`)
  const stored = await readDatabase(app, 'axo', ['assets', 'occurrences'])
  assert(!JSON.stringify(stored).includes('canary'), 'no secret value is stored')
  assert.deepEqual(stored.assets.filter(({ domain }) => domain === 'secret.test').map(({ key }) => key).sort(), [`${secret}/a.png?w=10`, `${secret}/b.png`])

  // O2 (synthetic IDs): the adapter's real ID joins renditions and paths of one file into one asset and
  // keeps the rendition on each occurrence; other addresses on the page stay derived from the URL.
  const o2 = 'https://www.o2.cz'
  orders += await scenario('O2 identity', o2, [
    capture('P', 100, [`${o2}/osobni/-a100001?field=data&_linka=a900001`, `${o2}/-a100001?field=data2x&_linka=a900001`,
      `${o2}/static/logo.svg?token=canary14`, 'https://cdn.example.test/-a100002'], o2),
    capture('V', 200, [`${o2}/-a100001?field=image&_linka=a900001`], o2),
  ], { occurrences: ['page a100001#0@100', 'page a100001#1@100', 'page static/logo.svg#0@100',
    'page https://cdn.example.test/-a100002#0@100', 'variant a100001#0@200'], assets: ['a100001', 'static/logo.svg', 'https://cdn.example.test/-a100002'] })
  const o2State = await readDatabase(app, 'axo', ['assets', 'occurrences'])
  const o2Assets = o2State.assets.filter(({ domain }) => domain === 'www.o2.cz')
  assert.deepEqual(o2Assets.map(({ key, identity, identitySource }) => `${key} ${identity} ${identitySource}`).sort(), [
    'a100001 real o2:url-path', 'https://cdn.example.test/-a100002 derived url', `${o2}/static/logo.svg derived url`])
  assert.equal(o2Assets.find(({ key }) => key === 'a100001').url, `${o2}/-a100001`, 'the stored address keeps no O2 parameter')
  assert.deepEqual(new Set(o2State.occurrences.filter(({ domain }) => domain === 'www.o2.cz').map(({ variant }) => variant ?? '-')),
    new Set(['data', 'data2x', 'image', '-']))

  // Elements without a source create no asset; an empty address must not become the page itself.
  const empty = 'https://empty.test'
  orders += await scenario('empty sources', empty, [capture('P', 100, ['', '   ', 'real', 'data:image/png;base64,AA=='], empty)],
    { occurrences: ['page real#0@100'], assets: ['real'] })
  console.log(`Occurrence rules held in all ${orders} delivery orders: incomplete, late, empty and equal-time captures, clean and query variants, shared assets, empty sources and rotating signatures; no secret parameter was stored.`)
}

async function checkPreflightRules(app) {
  const social = await newPage(fixture + '/empty')
  await until(() => evaluate(social, 'document.readyState === "complete"'), 'social privacy fixture')
  await evaluate(social, await bundle('scripts/social-privacy-check.ts', 'socialPrivacy'))
  const base = 'https://cdn.example.test/photo.png'
  assert.deepEqual(await settle(social, 'socialPrivacy.inspect()'), {
    active: [[base + '?field=data', true], [base, false], [base, false], [base, false], [base, false],
      [base + '?w=320&h=180', true], ['https://example.test/a', null], ['320', null]],
    publicPrice: true, privateData: false, stored: false, history: false, transferred: false,
  })
  console.log('Verified public OG renditions, protected tariff fields, IndexedDB, history and transfer redaction.')

  await evaluate(app, await bundle('src/core/collector/html.ts', 'preflightHtml'))
  await evaluate(app, await bundle('src/modules/preflight/rules.ts', 'preflightRules'))
  const evidence = await evaluate(app, `preflightHtml.servedFields(preflightHtml.servedDocument(
    '<html lang="cs"><head><title>Fixture</title><link rel="canonical" href="https://live.test/page">' +
    '<meta name="robots" content="noindex"><meta name="viewport" content="width=device-width">' +
    '<script type="application/ld+json">{bad}</script><script type="application/ld+json">{"@graph":[{"@type":"Product"}]}</script></head>' +
    '<body><h1>Produkt</h1><h3></h3><a href="">A</a><a href="http://[">B</a><a href="mailto:test@example.test">C</a><img><img alt="" src="/image"></body></html>'
  ), 'https://preview.test/page')`)
  const check = (profile, purpose, complete, changes = {}, config) => evaluate(app,
    `Object.fromEntries(preflightRules.checkPage(${JSON.stringify({ ...evidence, url:'https://preview.test/page', ...changes })},
      ${complete}, ${JSON.stringify(profile)}, ${JSON.stringify(purpose)}, ${JSON.stringify(config) ?? 'undefined'})
      .map(f => [f.title, f.status]))`)
  const preview = await check('CMS Preview', 'unknown', true)
  assert.equal(preview.Canonical, 'V pořádku')
  assert.equal(preview.Robots, 'V pořádku')
  for (const name of ['Syntaxe JSON-LD', 'Neplatné cíle']) assert.equal(preview[name], 'Chyba')
  for (const name of ['Prázdné cíle', 'Hierarchie H1–H6', 'Prázdné nadpisy', 'Chybějící atribut ALT', 'Chybějící zdroj']) assert.equal(preview[name], 'Varování')
  for (const name of ['H1','Typy JSON-LD','Jazyk dokumentu','Viewport']) assert.equal(preview[name], 'V pořádku')
  for (const name of ['HTTP dostupnost odkazů','Prázdný alternativní text','Nedoložené rozměry']) assert.equal(preview[name], 'Neověřeno')
  // #86 F3: a snapshot without a mobile-width layout has no permanent unverified overflow row; renders measure it.
  assert.equal(preview['Vodorovný přesah'], undefined)
  // #86: manual checks and missing sources are typed so they are counted apart from Neověřeno.
  const typed = await evaluate(app, `Object.fromEntries(preflightRules.checkPage(${JSON.stringify({ ...evidence, url:'https://preview.test/page' })},
    true, 'Live Web', 'indexed').map(f => [f.title, preflightRules.outcome(f)]))`)
  for (const name of ['HTTP dostupnost odkazů','Prázdný alternativní text','Klávesnice a fokus']) assert.equal(typed[name], 'Ruční ověření', name)
  // #86 F1: a DOM snapshot has no X-Robots-Tag. Without a meta restriction the index result is not proven.
  const dom = await evaluate(app, `preflightRules.checkPage(${JSON.stringify({ ...evidence, url:'https://preview.test/page', robots:[] })},
    true, 'Live Web', 'indexed').find(f => f.title === 'Robots')`)
  assert.deepEqual([dom.status, dom.basis, dom.subject], ['Neověřeno', 'sourceLacks', 'robots'])
  for (const [profile, purpose] of [['CMS Preview','unknown'],['Live Web','private']]) assert.equal((await check(profile, purpose, true, {robots:[]})).Robots, 'Neověřeno')
  assert.equal((await check('Live Web','indexed',true,{robots:[],robotsHeader:''})).Robots, 'V pořádku', 'read and absent header')
  assert.equal((await check('Live Web','indexed',true)).Robots, 'Chyba')
  assert.equal((await check('Live Web','private',true)).Robots, 'V pořádku')
  assert.equal((await check('Live Web','unknown',true)).Robots, 'Neověřeno')
  const partial = await check('Live Web','indexed',false, {description:'',headings:[],robots:[],diagnostics:undefined})
  for (const name of ['Description','H1','Robots','Syntaxe JSON-LD','Neplatné cíle','Viewport']) assert.equal(partial[name], 'Neověřeno')
  const configured = await check('Live Web','indexed',true,{
    diagnostics:{ ...evidence.diagnostics, images:{total:3,missingAlt:1,emptyAlt:1,noSource:1,noSize:0},layout:{width:360,content:420} }
  },{ avoid:'Fixture',required:'Produkt',urlPrefix:'https://preview.test/other' })
  for (const name of ['Chybějící atribut ALT','Vodorovný přesah','Terminologie','Rozsah URL']) assert.equal(configured[name], 'Varování')
  assert.equal(configured['Prázdný alternativní text'], 'Neověřeno')
  assert.equal(configured['Nedoložený zdroj'], 'Neověřeno')
  assert.equal(configured['Povinný text'], 'V pořádku')
  const htmlReport = html => evaluate(app, `(()=>{
    const doc = preflightHtml.servedDocument(${JSON.stringify(html)})
    const url = 'https://preview.test/page'
    const d = preflightHtml.servedFields(doc, url + '?token=private')
    const record = {...d, url, method:'served-html', channel:'page', collectedAt:1, finalUrl:url}
    const page = {...preflightHtml.parsePage(doc,url), url, finalUrl:url, fetchedAt:1, status:'ok', source:'html'}
    const config = {avoid:'body-only', required:'body-only', urlPrefix:''}
    const report = body => Object.fromEntries(preflightRules.checkPage(record, !d.truncated, 'Live Web','indexed',config,body)
      .map(f => [f.title, [f.status,f.evidence]]))
    return {snapshot:report(), indexed:report(preflightRules.indexedText(record,page)),
      stale:report(preflightRules.indexedText(record,{...page,fetchedAt:2}))}
  })()`)
  const clipped = await htmlReport('<meta name="robots" content="' + 'follow,'.repeat(291) + 'ab, noindexable">')
  assert.equal(clipped.snapshot.Robots[0], 'Neověřeno', 'a clipped token cannot establish noindex')
  const big = await htmlReport('<html lang="cs"><title>T</title><link rel="canonical" href="?page=2&access_token=secret&api_key=private&X-Amz-Signature=signed&preview=canary24&opaque=canary24#section"><meta name="viewport" content="width=device-width"><meta property="og:title" content="T"><h2>Úvod</h2><h1><img alt="Produkt"></h1><p>body-only</p>' + '<a href="/ok">odkaz</a>'.repeat(300))
  for (const name of ['H1','Hierarchie H1–H6','Prázdné nadpisy','Canonical','Viewport','Jazyk dokumentu','og:title']) assert.equal(big.snapshot[name][0], 'V pořádku', name)
  // #86 F1: this record has no X-Robots-Tag (as from a bridge before #74), so indexability stays unproven.
  assert.equal(big.snapshot.Robots[0], 'Neověřeno', 'Robots without header')
  assert.equal(big.snapshot.Canonical[1], 'https://preview.test/page?page=2')
  assert.equal(big.snapshot.Description[0], 'Varování')
  assert.equal(big.snapshot['Neplatné cíle'][0], 'V pořádku')
  assert.deepEqual(big.snapshot['Syntaxe JSON-LD'], ['Neověřeno','Ve snímku není žádný blok JSON-LD.'])
  for (const name of ['Terminologie','Povinný text']) {
    assert.equal(big.snapshot[name][0], 'Neověřeno')
    assert.equal(big.stale[name][0], 'Neověřeno')
    assert.match(big.snapshot[name][1], /title, description a nadpisy/)
  }
  assert.equal(big.indexed.Terminologie[0], 'Varování')
  assert.equal(big.indexed['Povinný text'][0], 'V pořádku')
  assert.equal((await htmlReport('<link rel="canonical" href="mailto:test@example.test"><h1></h1><h3>Skok</h3>')).snapshot.Canonical[0], 'Chyba')
  assert.equal((await htmlReport('<title>T</title>')).snapshot.Canonical[0], 'Varování')
  // #86 F3: a desktop-wide snapshot leaves mobile overflow to the responsive renders instead of a permanent unverified row.
  assert.equal((await check('Live Web','indexed',true,{diagnostics:{ ...evidence.diagnostics,layout:{width:1280,content:1280} }}))['Vodorovný přesah'], undefined)
  const terms = 'Akční cena měsíčně · samostatně'
  const card = { title:'Tarif A', subtitle:'', id:'tariff-a', visible:true, features:[], lines:[], priceNotes:[],
    prices:[{ current:'249 Kč', old:'499 Kč', label:terms,visible:true }] }
  const offer = { '@type':'Offer', '@id':'#offer', name:terms, price:'249', priceCurrency:'CZK' }
  // The price fixtures add DOM offers to an HTML snapshot. Supply their own scope explicitly.
  const offerDiagnostics = (total) => ({...evidence.diagnostics,invalidJson:0,coverage:{...evidence.diagnostics.coverage,
    offers:{state:'complete',processed:total,total}}})
  const pricing = (change = {}, cards = [card], complete = true, extra = []) => check('CMS Preview','unknown',complete,{
    offerCards:cards, diagnostics:offerDiagnostics(cards.length),
    structured:[JSON.stringify({ '@graph':[{ '@type':'Product', name:'Tarif A', offers:{ '@id':'#offer' } },{...offer,...change},...extra] })],
  })
  assert.equal((await pricing())['Cena · Tarif A'], 'V pořádku')
  // #138: absent bounds do not invalidate an otherwise proven price discrepancy.
  assert.equal((await pricing({price:'299'}))['Cena · Tarif A'], 'Chyba')
  assert.equal((await pricing({ price:'299', validThrough:'2099-01-02T00:00:00Z' }))['Cena · Tarif A'], 'Chyba')
  assert.equal((await pricing({ price:'249', validThrough:'2027-01-02' }))['Cena · Tarif A'], 'V pořádku')
  // #74 (real O2 cards): the struck reference price beside a promotion is the regular price of the same plan.
  assert.equal((await pricing({ price:'499', name:'Běžná cena měsíčně · samostatně' }))['Cena · Tarif A'], 'V pořádku')
  assert.equal((await pricing({ price:'459', name:'Běžná cena měsíčně · samostatně' }))['Cena · Tarif A'],'Chyba')
  for (const result of [
    await pricing({ price:'299' },[{ ...card,prices:[{current:'249 Kč',old:'',label:'Samostatně měsíčně',visible:true}] }]),
    await pricing({ priceCurrency:'EUR' }), await pricing({ name:'Akční cena ročně · samostatně' }),
    await pricing({ price:'299' },[{ ...card, prices:[{...card.prices[0],visible:false}] }]),
    await pricing({ price:'299' },[{ ...card, visible:false }]), await pricing({},[card,card]),
    await pricing({},[card],false), await pricing({},[card],true,[{ ...offer,price:'299' }]),
    await pricing({ name:'Akční cena měsíčně · v balíčku' }), await pricing({ price:'299', eligibleRegion:'CZ' }),
  ]) {
    assert.equal(result['Cena · Tarif A'], undefined, 'uncertain pairing is neither match nor mismatch')
    assert.equal(result['Nespárované ceny'], 'Neověřeno')
  }
  assert.equal((await pricing({},[card],true,[{...offer,price:'299'}]))['Opakované definice @id'],'Varování')
  await evaluate(app,await bundle('src/modules/preflight/periods.ts','preflightPeriods'))
  const period = (url, at, late = false) => evaluate(app,`(() => {
    const card = {...${JSON.stringify(card)},priceNotes:['do 31. 12. 2026']}
    const row = { card, entity:{validThrough:${late ? "'2027-01-01'" : "'2026-12-31'"}}, compared:{same:true},block:0,product:card.title }
    const report = preflightPeriods.periods([card],[row],${JSON.stringify(url)},'CMS Preview',${at})
    return [report.results.get(row).validity.state,report.next,report.findings.filter(f => f.title.startsWith('Rozpor')).length,!!report.amounts[0].compared]
  })()`)
  for (const offerEnd of ['2099-12-31','']) {
    assert.deepEqual(await evaluate(app,`(() => {
      const row = { entity:{validThrough:${JSON.stringify(offerEnd || undefined)},priceValidUntil:'2020-01-01'},block:0 }
      const result = preflightPeriods.periods([],[row],'https://www.o2.cz/','Live Web',Date.UTC(2026,11,31))
      return [result.results.get(row)?.validity.state ?? null,result.pricePeriods.get(row).validity.state,
        result.findings.some(f => f.title.startsWith('Platnost ceny') && f.status === 'Varování')]
    })()`), [offerEnd ? 'active' : null,'ended',true], 'offer and price have independent validity')
  }
  const midnight = Date.UTC(2026,11,31,23)
  assert.deepEqual(await period('https://www.o2.cz/',midnight-1),['active',midnight,0,true])
  assert.deepEqual(await period('https://www.o2.cz/',midnight),['ended',null,0,true])
  assert.deepEqual(await period('https://www.o2.cz/',midnight-1,true),['active',midnight,1,true])
  assert.deepEqual(await period('https://other.test/',midnight-1),['unknown',null,0,true])
  assert.equal((await check('Live Web','indexed',true,{robots:[],robotsHeader:'noindex'})).Robots,'Chyba')
  assert.equal((await check('CMS Preview','unknown',true,{robots:[{name:'robots',content:'index'}],robotsHeader:'noindex'})).Robots,'Varování')
  const more = await check('CMS Preview','unknown',true,{
    controls:[{kind:'role-button', action:'unknown', name:'Otevřít', visible:true}],
    images:[{alt:'Foto',url:'https://preview.test/img',failed:true}],
    headings:[{level:1,text:'Menu',global:true},{level:2,text:'Obsah'}],
    linkDetails:[{anchor:'Cíl',missingFragment:true,display:'https://preview.test/#unknown'}],
  })
  assert.equal(more['Funkce tlačítek'],'Neověřeno')
  assert.equal(more['Nenalezená kotva'],'Varování')
  assert.equal(more['Nenačtené obrázky'],'Varování')
  assert.equal(more.H1,'Chyba','global H1 cannot satisfy the main content check')
  // #94 review P3: findings name the filter or occurrence the Inspector opens.
  const items = Object.fromEntries((await evaluate(app, `preflightRules.checkPage(${JSON.stringify({ ...evidence, url:'https://preview.test/page',
    headings:[{level:1,text:'Menu',global:true},{level:2,text:'Obsah'},{level:4,text:'Skok'}],
    linkDetails:[{anchor:'Cíl',missingFragment:true,display:'https://preview.test/#unknown'}],
    diagnostics:{ ...evidence.diagnostics, images:{ missingAlt:2, emptyAlt:0 } } })}, true, 'CMS Preview', 'unknown').map(f => [f.title, f.item ?? null])`)))
  assert.deepEqual([items.H1, items['Hierarchie H1–H6'], items['Nenalezená kotva'], items['Chybějící atribut ALT']],
    ['level:1', 'heading:2', 'issue:fragment', 'filter:noAlt'])
  // #94 B1: a relative og:image is collected as present but unusable, and is never reported as missing.
  await evaluate(app, await bundle('src/core/data/identity.ts', 'axoIdentity'))
  assert.deepEqual(await evaluate(app, `axoIdentity.socialImage('og:image', '/share.png')`), { name:'og:image', content:'', exact:false, invalid:true })
  assert.deepEqual(await evaluate(app, `axoIdentity.socialImage('og:image', '')`), { name:'og:image', content:'', exact:false })
  // #94 review E: an imported or stored record keeps only the flag of an invalid og:image, never its content or exactness.
  assert.deepEqual(await evaluate(app, `axoIdentity.storableCollection({ url:'https://preview.test/page', data:{ protection:1, openGraph:[
    { name:'OG:IMAGE', content:'/share.png?token=secret-94#private', exact:true, invalid:true },
    { name:'og:image:secure_url', content:'https://preview.test/a.png?token=secret-94', exact:true, invalid:true },
    { name:'og:title', content:'Titulek' }] } }).data.openGraph`), [
    { name:'OG:IMAGE', content:'', exact:false, invalid:true }, { name:'og:image:secure_url', content:'', exact:false, invalid:true },
    { name:'og:title', content:'Titulek' }])
  const relative = await evaluate(app, `preflightRules.checkPage(${JSON.stringify({ ...evidence, url:'https://preview.test/page',
    openGraph:[{ name:'og:image', content:'', exact:false, invalid:true }] })}, true, 'Live Web', 'indexed').find(f => f.title === 'og:image')`)
  assert.deepEqual([relative.status, relative.evidence], ['Varování', 'Hodnota není absolutní webová URL.'])
  await evaluate(app,await bundle('scripts/preflight-offer-check.tsx','offerUI'))
  assert.equal(await evaluate(app,'offerUI.concealed()'),'unknown')
  await evaluate(app,'window.disposeOffers=offerUI.mount(); void 0')
  const tariff = '#offers-test [data-tariff]'
  const tariffTexts = () => evaluate(app,`[...document.querySelectorAll('${tariff}')].map(t=>t.textContent)`)
  const selectPrice = name => evaluate(app,`[...document.querySelectorAll('#offers-test button')].find(b=>b.textContent===${JSON.stringify(name)}).click()`)
  await until(async () => (await tariffTexts()).length === 4, 'one tariff per product')
  // #86: no „Vše“; the regular standalone price is the default and every offer stays reachable through the choices.
  assert.deepEqual(await evaluate(app,`[...document.querySelectorAll('#offers-test [role=group] button')].map(b=>b.textContent)`),['Běžná','Akční','Samostatně','O2 Spolu'])
  let declared = 0
  for (const [role, plan] of [['Běžná','Samostatně'],['Akční','Samostatně'],['Akční','O2 Spolu'],['Běžná','O2 Spolu']]) {
    await selectPrice(role)
    await selectPrice(plan)
    declared += (await tariffTexts()).join('').match(/Zdrojová data nabídky/g)?.length ?? 0
  }
  assert.equal(declared,14,'all 14 offers across the four choices')
  assert(await evaluate(app,`document.querySelector('#offers-test [data-common]')?.textContent.includes('Ukončená platnost u všech karet')`),'shared campaign finding stated once')
  assert(await evaluate(app,`document.querySelector('${tariff}').parentElement.style.gridTemplateColumns.startsWith('repeat(4,')`))
  await selectPrice('Akční')
  await selectPrice('O2 Spolu')
  const selected = await tariffTexts()
  assert(selected[0].includes('503 CZK') && !selected[0].includes('501 CZK'))
  assert(selected[2].includes('Vybraná varianta není na kartě ani v JSON-LD doložena'))
  await selectPrice('Samostatně')
  assert((await tariffTexts())[0].includes('501 CZK'))
  await selectPrice('Běžná')
  assert((await tariffTexts())[0].includes('500 CZK'))
  await evaluate(app,'window.disposeOffers()')
  await evaluate(app,'window.disposeOffers=offerUI.mount(true); void 0')
  await until(async () => (await tariffTexts()).length === 4,'four linked DOM and JSON-LD products')
  assert((await tariffTexts()).every(t => t.includes('Vazba')))
  assert(await evaluate(app,`!!document.querySelector('#offers-test [data-common]')`))
  assert.equal(await evaluate(app,`document.querySelectorAll('#offers-test [data-variant]').length`),4,'default Běžná + Samostatně')
  for (const [plan,role,amount] of [['Samostatně','Akční',399],['O2 Spolu','Akční',349],
    ['O2 Spolu','Běžná',549],['Samostatně','Běžná',599]]) {
    await selectPrice(plan)
    await selectPrice(role)
    const shown = await evaluate(app,`[...document.querySelectorAll('#offers-test [data-variant]')].map(v=>
      [v.dataset.variant,v.querySelector('.bg-muted')?.textContent,v.querySelector('.space-y-1 strong.text-base')?.textContent])`)
    assert.equal(shown.length,4)
    for (const [i,[key,web,data]] of shown.entries()) {
      assert.equal(key,plan+'/'+role)
      assert(web.includes((amount+i)+' Kč'))
      assert.equal(data,(amount+i)+' CZK')
    }
  }
  await evaluate(app,'window.disposeOffers()')
  // #94 review A/B: the og:image measurement of the Social content reaches the default severity view without switching.
  await evaluate(app,`window.disposeGrouping=offerUI.grouping(); void 0`)
  const measured = `document.querySelector('#grouping-test [data-grouping=severity] li[data-finding="Načtení obrázku v AXO"]')?.textContent ?? ''`
  await until(async () => (await evaluate(app,measured)).includes('načteno') && await evaluate(app,`document.querySelector('#grouping-test [data-grouping=severity] li[data-finding="Načtení obrázku v AXO"]')?.dataset.outcome === 'Varování'`),'measurement in the severity view')
  assert((await evaluate(app,measured)).includes('načteno 12 × 8 px'))
  assert(await evaluate(app,`document.querySelector('#grouping-test #profile-Social').hidden && !!document.querySelector('#grouping-test #profile-Social img')`),
    'the Social content is mounted but hidden in the severity view')
  await evaluate(app,`[...document.querySelectorAll('#grouping-test [aria-label="Seskupení nálezů"] button')].find(b=>b.textContent==='Podle oblasti').click()`)
  await until(() => evaluate(app,`!document.querySelector('#grouping-test #profile-Social').hidden`),'area view')
  assert(await evaluate(app,`document.querySelector('#grouping-test #profile-Social > div').textContent === 'Social (OG)Varování'`),'same result by area')
  await evaluate(app,'window.disposeGrouping()')
  // #94 review I8: on another web with one regular standalone offer the Inspector offers only the documented values.
  await evaluate(app,`window.disposeOffers=offerUI.view('single'); void 0`)
  await until(async () => (await tariffTexts()).length === 1,'single offer on another web')
  assert.deepEqual(await evaluate(app,`[...document.querySelectorAll('#offers-test [role=group] button')].map(b=>b.textContent)`),['Běžná','Samostatně'])
  await evaluate(app,'window.disposeOffers()')
  // #94 review P5: Preflight lists only the affected variants (here the ended promotions), without variant choices.
  await evaluate(app,`window.disposeOffers=offerUI.view('affected'); void 0`)
  await until(async () => (await tariffTexts()).length === 4,'affected offers in Preflight')
  assert.equal(await evaluate(app,`document.querySelectorAll('#offers-test [role=group] button').length`),0)
  assert.deepEqual(await evaluate(app,`[...new Set([...document.querySelectorAll('#offers-test [data-variant]')].map(v=>v.dataset.variant))]`),['Samostatně/Akční','O2 Spolu/Akční'],
    'only the ended promotions and the promotions without any term')
  assert(await evaluate(app,`document.querySelector('#offers-test [data-tariffs]').textContent.includes('Nabídky s nálezem · 4 z 4 karet')`))
  await evaluate(app,'window.disposeOffers()')
  // #94 review P3: a price finding opens its product and variant in the Inspector.
  await evaluate(app,`window.disposeOffers=offerUI.view('linked','offer:O2 Spolu/Akční/Extra Zábava + HBO Max'); void 0`)
  await until(async () => (await tariffTexts()).length === 4,'linked offer in the Inspector')
  assert.deepEqual(await evaluate(app,`[...document.querySelectorAll('#offers-test [role=group] button[aria-pressed=true]')].map(b=>b.textContent)`),['Akční','O2 Spolu'])
  assert.equal(await evaluate(app,`document.querySelector('#offers-test [data-item]')?.querySelector('h3').textContent`),'Extra Zábava + HBO Max')
  await evaluate(app,'window.disposeOffers()')
  await evaluate(app,await bundle('src/modules/preflight/prices.ts','tariffModel'))
  await evaluate(app,await bundle('src/modules/preflight/schema.ts','tariffGraph'))
  // #135: count the actual price and date findings together, just as Preflight and Dashboard do.
  await evaluate(app,await bundle('src/modules/preflight/ProfileCard.tsx','summary138'))
  const counts = await evaluate(app,`(() => {
    const data = {...${JSON.stringify(evidence)}, url:'https://www.o2.cz/',diagnostics:${JSON.stringify(offerDiagnostics(0))},structured:[],
      linkDetails:[{display:'#a',missingFragment:true},{display:'#b',missingFragment:true}],otherLinks:[]}
    return [[[],true],[undefined,true],[[],false]].map(([offerCards,complete])=>{
      const found = preflightRules.checkPage({...data,offerCards},complete,'Live Web','indexed')
      const prices = found.find(f=>f.title==='Ceny')
      const links = summary138.problems(found.filter(f=>f.title==='Nenalezená kotva'))
      return [prices.status,prices.occurrences,links.length,links[0].occurrences]
    })
  })()`)
  assert.deepEqual(counts,[['Nepoužije se',0,1,2],['Neověřeno',null,1,2],['Neověřeno',null,1,2]])
  await evaluate(app,await bundle('src/tools/seo/structuredDataAnalysis.ts','inspectorTariffs'))
  const offerFindings = (date, change, profile = 'Live Web', coverage) => evaluate(app,`(() => {
    const data = ${JSON.stringify({ ...evidence, url:'https://www.o2.cz/osobni/', diagnostics:offerDiagnostics(1),
      offerCards:[{...card,lines:date ? [date] : []}],
      structured:[JSON.stringify({'@type':'Product',name:'Tarif A',offers:{...offer,price:'299',...change}})] })}
    const report = tariffGraph.schema(data.structured)
    const complete = ${!coverage}
    Object.assign(data.diagnostics,${JSON.stringify(coverage ?? {})})
    const rows = tariffModel.priceRows(data.offerCards,report,tariffModel.priceCoverage(complete,data.diagnostics))
    const timing = preflightPeriods.periods(data.offerCards,rows,data.url,'${profile}',Date.UTC(2026,1,1))
    const product = inspectorTariffs.analyzeGraph(data.structured,data.offerCards,data.url,report,timing).products[0]
    const price = product.offers[0].checks[0]
    const cardWarnings = product.checks.filter(c=>c.label==='Platnost karty' && c.status==='warning').length
    const findings = preflightRules.checkPage(data,complete,'${profile}','indexed',undefined,undefined,report,timing)
      .concat(timing.findings).filter(f => f.section==='offers' && f.status!=='V pořádku')
    return {findings,price,cardWarnings}
  })()`).then(({findings,price,cardWarnings})=>{
    assert.equal(cardWarnings,findings.filter(f=>f.title.startsWith('Platnost karty') && f.status==='Varování').length)
    const verdict = findings.find(f=>f.subject==='offers:price')
    const expected = findings.some(f=>f.title==='Nespárované ceny') ? 'unknown' :
      !verdict ? 'match' : verdict.status==='Chyba' ? 'mismatch' : verdict.status==='Varování' ? 'warning' : 'review'
    assert.equal(price.status,expected,JSON.stringify({date,change,price,findings}))
    return findings
  })
  const march = 'do 31. 3. 2026', sameTerm = {validThrough:'2026-03-31'}
  assert.deepEqual(await offerFindings(march,{...sameTerm,price:'249'}),[])
  const conflict = await offerFindings(march,sameTerm)
  assert.deepEqual(conflict.map(f=>[f.title,f.status]),[['Cena · Tarif A','Chyba']])
  assert.deepEqual((await offerFindings(march,{priceValidUntil:'2026-03-31'})).map(f=>f.status),['Chyba'])
  const statuses = async (...args) => (await offerFindings(...args)).map(f=>f.status)
  const april = {validThrough:'2026-04-30'}
  assert.deepEqual(await statuses(march,april),['Chyba','Varování'])
  assert.deepEqual(await statuses(march,{...april,price:'249'}),['Varování'])
  assert.deepEqual(await statuses(march,{...sameTerm,validFrom:'2026-01-01'}),['Chyba'])
  assert.deepEqual(await statuses(march,{...sameTerm,priceValidUntil:'2026-04-30'}),['Chyba','Varování'])
  assert.deepEqual(await statuses(march,{...sameTerm,priceValidUntil:'2025-01-01'}),['Neověřeno','Varování','Varování'])
  for (const invalid of ['2026-02-31','',{},['2026-03-31']])
    assert.deepEqual(await statuses(march,{validThrough:invalid}),['Neověřeno','Varování'])
  assert.deepEqual(await statuses('do 31/02/2026',sameTerm),['Neověřeno','Neověřeno'])
  assert.deepEqual(await statuses(march,sameTerm,'Live Web',{offerCardsComplete:true,incomplete:['images']}),['Chyba'])
  for (const coverage of [{offerCardsComplete:false},{offerCardsComplete:true,incomplete:['structured']},{invalidJson:1}])
    assert.deepEqual(await statuses(march,sameTerm,'Live Web',coverage),['Neověřeno'])
  const future = 'od 1. 3. 2026 do 31. 3. 2026'
  assert.deepEqual(await statuses(future,{...sameTerm,validFrom:'2026-03-01'},'CMS Preview'),['Chyba'])
  for (const [date, declaration] of [['',sameTerm],[march,{}],['',{}]]) {
    const findings = await offerFindings(date,declaration)
    assert.deepEqual(findings.map(f=>f.status),['Chyba','Neověřeno'])
    assert.match(findings[1].title,/bez termínu/)
  }
  for (const [date, declaration] of [[march,{...april,validFrom:'2026-04-01'}],[future,{}]]) {
    const findings = await offerFindings(date,declaration,'CMS Preview')
    assert.equal(findings.length,date===future ? 2 : 1,JSON.stringify(findings))
    const [review] = findings
    assert.deepEqual([review.status,review.item],[date===future ? 'Varování' : 'Neověřeno','offer:Samostatně/Akční/Tarif A'])
    assert.match(review.reason,/Částky se liší/)
    for (const value of ['249 Kč','299 CZK',...date.split(/ (?=do )/),declaration.validFrom,declaration.validThrough,declaration.priceValidUntil].filter(Boolean))
      assert(review.evidence.includes(value),review.evidence)
  }
  assert.deepEqual(await statuses('do 31. 1. 2026',sameTerm),['Neověřeno','Varování'])
  const expired = await offerFindings(march,{validThrough:'2025-12-31'})
  assert.deepEqual(expired.map(f=>f.status),['Neověřeno','Varování'])
  assert.match(expired[1].evidence,/Ukončená/)
  console.log('Verified same, conflicting, missing and expired offer periods without duplicate price findings.')
  const service = { '@type':'Service', name:'Internet 500', offers:offer }
  const internet = { ...card,title:service.name }
  const model = (entities, cards = [internet]) => evaluate(app,`tariffModel.priceRows(${JSON.stringify(cards)},
    tariffGraph.schema([${JSON.stringify(JSON.stringify(entities))}]),true).map(r =>
      [r.card?.title ?? '',r.variant.role,r.variant.plan,r.price,r.compared?.same ?? null])`)
  for (const [entities,cards] of [
    [[service, { ...service,offers:{ ...offer,'@id':'#other' } }],[internet]],
    [[service],[internet,{ ...internet }]],
    [[service],[{ ...internet,title:'Internet 1000' }]],
    [[{ ...service,sku:'fiber500' }],[{ ...internet,sku:'fiber1000' }]],
    [[service],[{ ...internet,visible:false }]],
  ]) assert((await model(entities,cards)).every(([title,,,,same]) => !title && same === null))
  // #74: identity does not depend on prices. One visible card and one product of the same name link,
  // yet unknown role, another currency or another period leave the price unverified.
  for (const entities of [
    [{ ...service,offers:{ ...offer,name:'Cena' } }],
    [{ ...service,offers:{ ...offer,priceCurrency:'EUR' } }],
    [{ ...service,offers:{ ...offer,name:'Akční cena ročně · samostatně' } }],
  ]) assert((await model(entities)).every(([title,,,,same]) => title === 'Internet 500' && same === null))
  assert.deepEqual(await model([{ ...service,sku:'fiber500',offers:{ '@type':'Offer',priceSpecification:[
    { name:'Akční cena bez O₂ Spolu',price:300,priceCurrency:'CZK' },
    { name:'Cena',price:450,priceCurrency:'EUR' },
  ] } }],[{ ...internet,sku:'fiber500',title:'Jiný název' }]),[
    ['Jiný název','Akční','Samostatně','300',null],['Jiný název','','','450',null],
  ])
  const volume = { eligibleTransactionVolume:{ price:2700,priceCurrency:'CZK' } }
  assert.equal((await pricing(volume))['Cena · Tarif A'],undefined)
  const onlyBundle = 'Jen v balíčku O₂ Spolu'
  assert.deepEqual(await model([{ ...service,offers:{ ...offer,description:onlyBundle } }],
    [{ ...internet,priceNotes:[onlyBundle] }]),[['Internet 500','Akční','','249',null]])
  assert.deepEqual(await model([{ ...service,offers:{ ...offer,name:terms+' pro nové zákazníky' } }],
    [{ ...internet,prices:[{ ...internet.prices[0],label:terms+' pro stávající zákazníky' }] }]),
    [['Internet 500','Akční','Samostatně','249',null]])
  // The same DOM number cannot verify two declarations, even after inferring a missing plan.
  const unlabelled = { ...internet, prices:[{ current:'249 Kč',old:'',label:'Samostatně' }] }
  for (const pair of [['Běžná cena samostatně','Akční cena samostatně'],['Běžná cena','Běžná cena samostatně']]) {
    const offers = pair.map((name,i) => ({ ...offer,'@id':'#pair'+i,name,price:i ? 99 : 249 }))
    assert.deepEqual((await model([{ ...service,offers }],[unlabelled])).map(r=>r[4]),[null,null])
  }
  for (const [label,name] of [['prvních 6 měsíců','prvních 3 měsíců'],['se závazkem na 12 měsíců','se závazkem na 24 měsíců']]) {
    assert.equal((await model([{ ...service,offers:{ ...offer,name:terms+' '+name } }],
      [{ ...internet,prices:[{ ...internet.prices[0],label:terms+' '+label }] }]))[0][4],null)
  }
  const recurring = { ...internet,prices:['měsíčně','ročně'].map(unit => ({current:'249 Kč',old:'',label:'Samostatně '+unit})) }
  assert.deepEqual(await evaluate(app,`(() => {
    const card = ${JSON.stringify(recurring)}
    const rows = tariffModel.priceRows([card],tariffGraph.schema([${JSON.stringify(JSON.stringify(service))}]),true)
    return tariffModel.cardPrices(card,rows).map(p=>p.role)
  })()`),['Akční',''],'amount in another billing period is not evidence')
  const simultaneous = { ...offer,priceSpecification:{ name:'Běžná cena samostatně',price:499,priceCurrency:'CZK',validThrough:'2020-01-01' } }
  const combined = [{ ...service,offers:simultaneous }]
  assert.deepEqual((await model(combined)).map(r=>r[3]),['249','499'])
  assert.deepEqual(await evaluate(app,`(() => {
    const rows = tariffModel.priceRows([],tariffGraph.schema([${JSON.stringify(JSON.stringify(combined))}]),true)
    const result = preflightPeriods.periods([],rows,'https://www.o2.cz/','Live Web',Date.UTC(2026,1,1))
    return rows.map(r => result.pricePeriods.get(r)?.validity.state ?? null)
  })()`),[null,'ended'])
  const inspect = data => evaluate(app,`inspectorTariffs.analyze([${JSON.stringify(JSON.stringify({ ...service,sku:'abc',offers:data }))}],
    [${JSON.stringify({ ...internet,sku:'abc' })}],'https://www.o2.cz/').products[0].offers.map(o=>o.checks)`)
  assert.equal((await inspect({ ...offer,...volume }))[0][0].status,'unknown')
  const aggregate = await inspect({ '@type':'AggregateOffer',lowPrice:249,highPrice:499,priceCurrency:'CZK',offers:offer })
  assert.equal(aggregate.length,2)
  assert(!aggregate.flat().some(c=>c.status==='mismatch'))
  console.log('Verified four price combinations for Oneplay, mobile and internet, ambiguous identities and unknown terms.')
  console.log('Verified four tariff columns, 14 offers, terms, missing combinations and hidden price isolation.')
  console.log('Verified Preflight profiles, purpose, configured rules, served HTML and incomplete evidence.')
}

/**
 * #74: Collector and tariff model on real public O2 pages (scripts/fixtures/o2, exported by Iris on 16 Dec 2026).
 * Expected matrix: scripts/fixtures/o2/expected.json, confirmed against the visible page. Product identity is
 * independent of price agreement; open plan or role is completed only from the same card; the served HTML is refused.
 */
async function checkRealTariffs() {
  const code = await bundle('scripts/tariff-fixture-check.ts', 'axoRealTariffs')
  const expected = JSON.parse(await readFile('scripts/fixtures/o2/expected.json', 'utf8'))
  const reference = JSON.parse(await readFile('scripts/fixtures/o2/preflight-reference.json', 'utf8'))
  const o2Address = (name) => 'https://www.o2.cz/osobni/' + name.replace('-hbo-max', '/hbo-a-max')
  for (const [name, matrix] of Object.entries(expected)) {
    const page = await newPage(`${fixture}/o2-real/${name}`)
    await until(() => evaluate(page, 'document.readyState === "complete"'), `O2 fixture ${name}`)
    await evaluate(page, code)
    assert.deepEqual(await settle(page, `axoRealTariffs.run(${JSON.stringify(o2Address(name))})`), matrix, `real O2 tariffs: ${name}`)
    // Keep the #94 reference intact. #138 S2 now reports the seven matching promotional
    // prices separately from their expired JSON-LD period and missing visible term.
    const expectedProfile = structuredClone(reference[name])
    if (name === 'oneplay-hbo-max') {
      const promos = matrix.offers.filter(o => o.role === 'Akční')
      assert.equal(promos.length, 7)
      for (const checks of Object.values(expectedProfile)) {
        for (const { product } of promos) checks.push('Cena · ' + product + ' · V pořádku',
          'Akční nabídka bez termínu · ' + product + ' · JSON-LD 1 · Neověřeno')
        checks.sort()
      }
    }
    // The horizontal overflow check measures the test window (mobile widths only), so it is not part of the reference.
    assert.deepEqual(await evaluate(page, `(r => Object.fromEntries(Object.entries(r).map(([p, l]) => [p, l.filter(t => !t.startsWith('Vodorovný přesah'))])))(axoRealTariffs.report())`),
      expectedProfile, `Preflight v0.6.8 reference + #138 price rules: ${name}`)
    await evaluate(page,'axoRealTariffs.mount()')
    await until(() => evaluate(page,'document.querySelectorAll("[data-tariff]").length===8'),'four visible products in both views')
    const visible = matrix.cards.filter(c => c.visible)
    const hbo = name === 'oneplay-hbo-max'
    for (const view of ['cms','inspector']) {
      const root = '#' + view + ' [data-tariffs]'
      const inspect = expr => evaluate(page,`[...document.querySelectorAll('${root} [data-tariff]')].map(t=>${expr})`)
      assert.deepEqual(await inspect('t.querySelector("h3").textContent'),visible.map(c=>c.title))
      // #86: the default choice is the regular standalone price; undetermined variants stay visible.
      if (view === 'inspector') assert.deepEqual(await inspect('t.querySelectorAll("[data-comparison]").length'),
        visible.map(c=>matrix.offers.filter(o=>o.card===c.title && ['Běžná','?'].includes(o.role) && ['Samostatně','?'].includes(o.plan)).length))
      const features = await inspect('[...t.querySelectorAll("[data-feature]")].map(f=>[...f.cells].map(c=>c.innerText))')
      for (const [i,card] of visible.entries()) {
        assert.equal(features[i].length,card.features.length)
        // #86: the page column holds the value only; its source is in the card evidence.
        for (const [n,feature] of card.features.entries()) assert.equal(features[i][n][1],feature.split(' ')[0])
        assert.equal(features[i][0][2],String((hbo ? [69,110,106,156] : [66,107,104,154])[i]))
        assert.equal(features[i][0][3] === 'Rozdíl mezi zdroji',!hbo)
      }
      const evidence = await inspect('[...t.querySelectorAll("details")].find(d=>d.querySelector("summary").textContent==="Důkaz z karty")?.textContent ?? ""')
      const buttons = `[...document.querySelectorAll('${root} [role=group] button')]`
      if (view === 'cms') {
        // #94 P5: Preflight lists only the variants with a finding, without variant choices; the matrix is the Inspector's.
        assert.equal(await evaluate(page,`${buttons}.length`),0,'no variant choices in Preflight')
        assert.equal(await evaluate(page,`document.querySelector('${root}').dataset.affected`),String(visible.length))
        const shown = await inspect(`[...t.querySelectorAll('[data-variant]')].map(v=>[v.dataset.variant,v.innerText])`)
        for (const [i,card] of visible.entries()) {
          const expectedKeys = matrix.offers.filter(o=>o.card===card.title && o.validity==='ended').map(o=>o.plan+'/'+o.role)
          for (const key of expectedKeys) assert(shown[i].some(([k])=>k===key),'ended offer listed in Preflight: '+card.title+' '+key)
          for (const [key,text] of shown[i]) assert(/Ukončená|Shodu nelze ověřit|Rozpor v ceně|tato cena není|tato nabídka není/.test(text),
            'only affected variants in Preflight: '+card.title+' '+key)
          assert(!shown[i].some(([key])=>matrix.offers.some(o=>o.card===card.title && o.plan+'/'+o.role===key && !o.validity && o.compared.startsWith('shoda'))),
            'a matching current offer is not repeated in Preflight')
        }
        continue
      }
      // #94 I8: the Inspector offers only the variant values the card or JSON-LD documents.
      const documented = (values, at) => values.filter(v => matrix.offers.some(o => visible.some(c => c.title === o.card) && o[at === 1 ? 'role' : 'plan'] === v)
        || visible.some(c => c.prices.some(p => p.split(' · ')[at] === v)))
      const roles = documented(['Běžná','Akční'],1), plans = documented(['Samostatně','O2 Spolu'],2)
      for (const role of roles) for (const plan of plans) {
        assert.deepEqual(await evaluate(page,`${buttons}.map(b=>b.textContent)`),[...roles,...plans])
        for (const value of [role,plan]) await evaluate(page,`${buttons}.find(b=>b.textContent==='${value}').click()`)
        const cells = await inspect(`[...t.querySelectorAll('[data-variant]')].map(v=>[
          v.dataset.variant,v.querySelector('.bg-muted strong')?.textContent,
          v.querySelector('.space-y-1 strong')?.textContent,v.querySelector('[data-comparison]')?.textContent,
          v.querySelector('[data-validity]')?.textContent,v.innerText,
          [...v.querySelectorAll('s')].map(s=>[s.textContent,s.parentElement.querySelector('strong')?.textContent,
            getComputedStyle(s).textDecorationLine])])`)
        const missing = await inspect('t.innerText.includes("Vybraná varianta není na kartě ani v JSON-LD doložena")')
        for (const [i,card] of visible.entries()) {
          const offer = matrix.offers.find(o=>o.card===card.title && o.role===role && o.plan===plan)
          assert.equal(missing[i],!offer)
          // #86: a variant without documented role or plan stays visible beside the selected one.
          const exact = cells[i].filter(c => c[0] === plan+'/'+role)
          assert(cells[i].every(c => c[0] === plan+'/'+role || c[0].split('/').some(axis => !axis)), 'only the selected or an undetermined variant')
          if (!offer) { assert.deepEqual(exact,[]); continue }
          assert.equal(exact.length,1)
          const [[key,web,data,comparison,validity,text,references]] = exact
          assert.deepEqual([key,web,data,comparison],[plan+'/'+role,offer.price.replace('CZK','Kč'),offer.price,'Částky se shodují'])
          assert.equal(text.includes('Balíček v JSON-LD neuveden, určen podle'),offer.inferred==='plan')
          assert.equal(text.includes('Role určena podle shodné částky'),!hbo)
          const regular = matrix.offers.find(o=>o.card===card.title && o.role==='Běžná' && o.plan===plan)
          assert.deepEqual(references,role==='Akční' && regular ? [[regular.price.replace('CZK','Kč'),web,'line-through']] : [],
            'only a promotional price has its own struck reference')
          assert(!text.includes('přeškrtnutá'),'the original markup belongs in the evidence')
          if (hbo && role==='Běžná') assert(evidence[i].includes('přeškrtnutá · '+web),'source strike retained in DOM evidence')
          assert.equal(!!validity && validity.includes('Ukončená') && validity.includes('2026-04-30'),offer.validity==='ended')
          // #86: an offer without a time limit shows no validity line at all.
          if (!offer.validity) assert.equal(validity,null)
        }
      }
    }
  }
  // #94 re-review P3: the real validity finding of the Komfort promotion opens that product and its promotional variant.
  const hbo = await newPage(`${fixture}/o2-real/oneplay-hbo-max`)
  await until(() => evaluate(hbo, 'document.readyState === "complete"'), 'O2 fixture for the validity link')
  await evaluate(hbo, code)
  await settle(hbo, `axoRealTariffs.run(${JSON.stringify(o2Address('oneplay-hbo-max'))})`)
  assert.equal(await evaluate(hbo, `axoRealTariffs.linked('Platnost nabídky · Oneplay tarif Komfort s HBO Max')`), 'offer:Samostatně/Akční/Oneplay tarif Komfort s HBO Max')
  await until(() => evaluate(hbo, `!!document.querySelector('#linked [data-item] [data-variant]')`), 'linked validity offer')
  assert.equal(await evaluate(hbo, `document.querySelector('#linked [data-item] h3').textContent`), 'Komfort + HBO Max')
  assert.deepEqual(await evaluate(hbo, `[...document.querySelectorAll('#linked [role=group] button[aria-pressed=true]')].map(b=>b.textContent)`), ['Akční','Samostatně'])
  assert.deepEqual(await evaluate(hbo, `[...document.querySelectorAll('#linked [data-item] [data-variant]')].map(v=>[v.dataset.variant,v.querySelector('.bg-muted strong')?.textContent])`),
    [['Samostatně/Akční','199 Kč']], 'the affected promotion, not the regular 399 Kč')
  // #94 re-review P5 (Codex's case): only the Komfort card with one standalone price, 199 Kč struck from 399 Kč; card and
  // JSON-LD both end on 30 Apr 2026. At noon that day in Prague the promotion ends today and Preflight lists it; a day
  // earlier it is current and matching, so the card needs no attention.
  const single = await newPage(`${fixture}/o2-real/oneplay-hbo-max`)
  await until(() => evaluate(single, 'document.readyState === "complete"'), 'O2 fixture with one Komfort price')
  await evaluate(single, `document.querySelectorAll('.d3-tariff').forEach(c => { if (!c.textContent.includes('Komfort + HBO Max')) c.remove() })
    document.querySelector('.d3-tariff__price-comparison__box--blue')?.remove()
    document.querySelector('.d3-tariff__price-comparison').insertAdjacentHTML('afterend', '<p>Akce platí do 30. 4. 2026</p>')`)
  await evaluate(single, code)
  await settle(single, `axoRealTariffs.run(${JSON.stringify(o2Address('oneplay-hbo-max'))})`)
  for (const [at, today] of [[Date.UTC(2026, 3, 30, 10), true], [Date.UTC(2026, 3, 29, 10), false]]) {
    await evaluate(single, `window.disposeAt = axoRealTariffs.affectedAt(${at}); void 0`)
    await until(() => evaluate(single, `!!document.querySelector('#affected [data-tariffs]')`), 'Preflight offers at a fixed time')
    const komfort = await evaluate(single, `[...document.querySelectorAll('#affected [data-tariff]')].filter(t => t.querySelector('h3').textContent === 'Komfort + HBO Max')
      .flatMap(t => [...t.querySelectorAll('[data-variant]')].map(v => v.dataset.variant + ' · ' + v.innerText.includes('končí dnes')))`)
    assert.deepEqual(komfort, today ? ['Samostatně/Akční · true'] : [], today ? 'promotion ending today is listed' : 'current matching promotion is not listed')
    await evaluate(single, 'window.disposeAt()')
  }
  // #94 re-review P3 (Codex's case): on 1 May both findings of the same capture open the ended 199 Kč promotion; the
  // card's own term is shown with it, because the card shows that one current price only.
  const may = Date.UTC(2026, 4, 1, 10)
  for (const [title, item] of [['Platnost nabídky · Oneplay tarif Komfort s HBO Max', 'offer:Samostatně/Akční/Oneplay tarif Komfort s HBO Max'],
    ['Platnost karty · Komfort + HBO Max', 'offer://Komfort + HBO Max']]) {
    assert.equal(await evaluate(single, `axoRealTariffs.linked(${JSON.stringify(title)}, ${may})`), item, title + ' item')
    await until(() => evaluate(single, `!!document.querySelector('#linked [data-item] [data-variant]')`), title + ' opened')
    assert.deepEqual(await evaluate(single, `[...document.querySelectorAll('#linked [role=group] button[aria-pressed=true]')].map(b=>b.textContent)`), ['Akční','Samostatně'], title + ' variant')
    assert.deepEqual(await evaluate(single, `[...document.querySelectorAll('#linked [data-item] [data-variant]')].map(v=>[v.dataset.variant,v.querySelector('.bg-muted strong')?.textContent])`),
      [['Samostatně/Akční','199 Kč']], title + ' shows the ended promotion, not the regular 399 Kč')
    const term = await evaluate(single, `document.querySelector('#linked [data-item]').innerText`)
    assert.ok(/Ukončená/.test(term) && /30\. ?4\. ?2026|2026-04-30/.test(term), title + ' shows the ended term: ' + term)
  }
  assert.match(await evaluate(single, `document.querySelector('#linked [data-card-term]')?.textContent ?? ''`),
    /^Termín uvedený na kartě · .*30\. ?4\. ?2026.*Ukončená.* · varianta Samostatně · Akční$/, 'card term with its variant')
  // #86 (Iris, live Komfort + HBO Max): a changed promotion note on the card must not detach the struck regular price
  // from its JSON-LD offer, and must not be guessed onto it either; the promotion itself then names its reason.
  const noted = await newPage(`${fixture}/o2-real/oneplay-hbo-max`)
  await until(() => evaluate(noted, 'document.readyState === "complete"'), 'O2 fixture with a changed note')
  await evaluate(noted, `document.querySelector('.d3-tariff__price-comparison__legal').textContent = 'na první měsíc, platí do 31. 1. 2027 pro nové zákazníky'`)
  await evaluate(noted, code)
  const komfort = (await settle(noted, `axoRealTariffs.run(${JSON.stringify(o2Address('oneplay-hbo-max'))})`)).offers
    .filter(o => o.card === 'Komfort + HBO Max').map(o => [o.price, o.role, o.plan, o.compared].join(' | '))
  assert.deepEqual(komfort, ['399 CZK | Běžná | Samostatně | shoda 399 Kč (částka)', '199 CZK | Akční | ? | neověřeno'], 'changed note: regular price kept, promotion not guessed')
  // #86 (Iris, live Extra Zábava + HBO Max 349 Kč): a script or form inside the card protects that part only;
  // the public prices of the card are still compared, and nothing from the protected part is read.
  const guarded = await newPage(`${fixture}/o2-real/oneplay-hbo-max`)
  await until(() => evaluate(guarded, 'document.readyState === "complete"'), 'O2 fixture with protected card content')
  await evaluate(guarded, `[...document.querySelectorAll('.d3-tariff')].find(c => c.textContent.includes('Extra Zábava'))
    .insertAdjacentHTML('beforeend','<form><input value="secret-349"></form><script type="application/json">{"price":"1"}</script>')`)
  await evaluate(guarded, code)
  const guardedResult = await settle(guarded, `axoRealTariffs.run(${JSON.stringify(o2Address('oneplay-hbo-max'))})`)
  assert.deepEqual(guardedResult.offers.filter(o => o.card === 'Extra Zábava + HBO Max').map(o => [o.price, o.role, o.plan, o.compared].join(' | ')),
    expected['oneplay-hbo-max'].offers.filter(o => o.card === 'Extra Zábava + HBO Max').map(o => [o.price, o.role, o.plan, o.compared].join(' | ')),
    'protected part of a card does not block its public prices')
  assert(!JSON.stringify(guardedResult).includes('secret-349'), 'protected content not read')
  assert.equal(await evaluate(guarded,'axoRealTariffs.truncated()'),false,'a protected part outside prices does not make the offer evidence incomplete')
  const protectedPage = await newPage(fixture + '/o2-real/oneplay')
  await until(() => evaluate(protectedPage,'document.readyState === "complete"'),'O2 protected counters')
  await evaluate(protectedPage,`document.querySelector('#tariff-a368929').insertAdjacentHTML('beforeend',
    '<form><div class="d3-tariff__feature__item"><span class="d3-tariff__feature__item__number d3-show--number">123456</span></div></form>')`)
  await evaluate(protectedPage, code)
  const protectedCard = (await settle(protectedPage,`axoRealTariffs.run(${JSON.stringify(o2Address('oneplay'))})`)).cards.find(c => c.title === 'Komfort')
  assert.deepEqual(protectedCard.features,['69 Televizních kanálů (page)','?  (unavailable)'],'form counter withheld, public counter retained')
  // Changed copies of the real page: a different declared amount, a duplicate card name, an amount absent from the card.
  const changed = async (edit, conflict = false) => {
    const page = await newPage(`${fixture}/o2-real/oneplay`)
    await until(() => evaluate(page, 'document.readyState === "complete"'), 'O2 fixture copy')
    await evaluate(page, `(() => { ${edit} })()`)
    await evaluate(page, code)
    const result = await settle(page, `axoRealTariffs.run(${JSON.stringify(o2Address('oneplay'))})`)
    if (conflict) {
      await evaluate(page,'axoRealTariffs.mount()')
      await until(() => evaluate(page,'document.querySelectorAll("[data-tariff]").length===8'),'rendered amount conflict')
      // #86: the conflicting offer is the regular O2 Spolu price; select it in the Inspector. Preflight lists it as affected (#94 P5).
      await evaluate(page,`[...document.querySelectorAll('[data-tariffs] [role=group] button')].filter(b=>b.textContent==='O2 Spolu').forEach(b=>b.click())`)
      // #94 I8: the Inspector view (first) states the same difference as a fact; the Preflight view as a result.
      assert.deepEqual(await evaluate(page,`[...document.querySelectorAll('[data-comparison]')].filter(p=>/Rozpor|liší/.test(p.innerText))
        .map(p=>[p.innerText,p.closest('[data-variant]').querySelector('[data-declared] strong').innerText])`),
        [['Částky se liší · na stránce 349 Kč','359 CZK'],['Rozpor v ceně · na stránce 349 Kč','359 CZK']])
    }
    return result.offers.map(o => [o.product, o.price, o.role, o.plan, o.card, o.compared].join(' | '))
  }
  const json = (from, to) => `const s = [...document.querySelectorAll('script[type="application/ld+json"]')].find(s => s.textContent.includes(${JSON.stringify(from)}))
    s.textContent = s.textContent.replace(${JSON.stringify(from)}, ${JSON.stringify(to)})`
  const rows = await changed(json('"price": "349"', '"price": "359"'),true)
  assert(rows.includes('Oneplay Extra Zábava | 359 CZK | Běžná | O2 Spolu | Extra Zábava | rozpor 349 Kč (podmínky)'), 'declared amount differs from the card')
  const twins = await changed(`const card = document.querySelector('#tariff-a368929'); card.after(card.cloneNode(true))`)
  assert(twins
    .includes('Oneplay Komfort | 199 CZK | Běžná | ? |  | neověřeno'), 'two cards with one name link to neither')
  assert((await changed(json('"price": "199"', '"price": "189"')))
    .includes('Oneplay Komfort | 189 CZK | Běžná | ? | Komfort | neověřeno'), 'an amount absent from the card completes no plan')
  console.log('Verified the rendered Inspector matrix, the affected-only CMS Preview offers, missing variants, channel differences, price conflict and expiry.')
  console.log('Verified Collector and tariff model on real public O2 Oneplay and HBO Max tariffs.')
}

const collectorModule = () => bundle('src/core/collector/collector.ts', 'axoCollector')

/**
 * AXO Collector (src/core/collector): the real module in Chrome over the real database. Both sources give one
 * normalized evidence per page; repeats add no duplicates; partial and failed attempts neither replace valid
 * data nor leave it marked current, in any delivery order; Hledání keeps content after a failed fetch.
 */
/**
 * #94 I12 (Codex review P1): an image's component is its nearest reported component with a real ID. At the component
 * limit (250 reported, the 251st only detects the cut) or the element limit (12 000), an image at or after the cut gets
 * an unverified link, never a more distant parent, and both directions agree. Uses the real Collector on www.o2.cz pages.
 */
async function checkImageComponentLimits() {
  const page = (filler, tail = '') => '<!doctype html><title>I12 limits</title><main class="d3-banner" id="mod-a100">' +
    '<div class="d3-card"><img src="/-a462960" alt="Early"></div>' + filler +
    '<div class="d3-tariff" id="tariff-a999"><img src="/-a462965" alt="Gift">' +
    '<div style="width:10px;height:10px;background-image:url(/-a462966)"></div></div>' + tail + '</main>'
  const pages = { cards248: page('<div class="d3-card"></div>'.repeat(247)), cards249: page('<div class="d3-card"></div>'.repeat(248)),
    cards250: page('<div class="d3-card"></div>'.repeat(249)), spans: page('<span></span>'.repeat(12001)) }
  const session = await newTab()
  generatedPages.set(session, url => pages[url.pathname.slice(1)] ?? '<!doctype html><title>none</title>')
  await call('Fetch.enable', { patterns: [{ urlPattern: 'https://www.o2.cz/*' }] }, session)
  const collector = await bundle('extension/collect.js', 'axoCollect')
  const read = async name => {
    await call('Page.navigate', { url: 'https://www.o2.cz/' + name }, session)
    await until(() => evaluate(session, `document.title === 'I12 limits' && document.readyState === 'complete'`), 'generated page ' + name)
    return settle(session, `(async () => { ${collector}; const d = await axoCollect.collectMetadata(location.href)
      const link = alt => (i => i && [i.component ?? null, i.componentUnverified ?? null])(d.images.find(i => i.alt === alt))
      return { early: link('Early'), gift: link('Gift'), background: (i => i && [i.component ?? null, i.componentUnverified ?? null])(d.images.find(i => i.kind === 'background')),
        ids: d.components.filter(c => c.kind === 'real').map(c => c.id), count: d.components.length, marked: d.imageComponents, truncated: d.truncated } })()`)
  }
  try {
    // 1 banner + 248 cards + the tariff = 250 reported components: every link is verified.
    let r = await read('cards248')
    assert.deepEqual([r.count, r.early, r.gift, r.background, r.ids.includes('tariff-a999') || r.ids.some(id => id.endsWith('a999'))],
      [250, ['a100', null], [r.ids.find(id => id.endsWith('a999')), null], [r.ids.find(id => id.endsWith('a999')), null], true], 'within the limit: nearest component, both directions')
    // The tariff is the 251st component: it is not reported, so its image claims no link to it nor to the banner.
    for (const name of ['cards249', 'cards250', 'spans']) {
      r = await read(name)
      assert.deepEqual([r.early, r.gift, r.ids.some(id => id.endsWith('a999')), r.marked],
        [['a100', null], [null, true], false, true], name + ': after the cut the link is unverified, never the distant banner')
      if (name !== 'spans') assert.deepEqual(r.background, [null, true], name + ': CSS background after the cut is unverified')
    }
  } finally {
    generatedPages.delete(session)
    await call('Target.closeTarget', { targetId: (await call('Target.getTargets')).targetInfos.find(t => t.url.includes('www.o2.cz/spans') || t.url.includes('www.o2.cz/cards'))?.targetId }).catch(() => {})
  }
  console.log('Image-to-component links stay verified within the limits and become unverified after a cut (250/251 components, 12 000 elements, CSS background).')
}

async function checkCollector(app) {
  await checkImageComponentLimits()
  await checkRealTariffs()
  await checkPreflightRules(app)
  // The pages read live earlier in this run were recorded as rendered-DOM evidence with their assets.
  const live = await settle(app, `(async () => {
    ${await collectorModule()}
    window.axoCollector = axoCollector
    return axoCollector.readPage(${JSON.stringify(fixture + '/open')})
  })()`)
  const rendered = live.collections.find(({ method }) => method === 'rendered-dom')
  assert(rendered?.current && rendered.data.title.includes('Fixture /open'), 'live page read stored as current rendered evidence')
  assert.deepEqual(rendered.data.scope, ['metadata', 'headings', 'links', 'openGraph', 'structured', 'images', 'controls', 'offers'])
  assert.deepEqual(rendered.data.offerCards, [], 'a successful empty read survives persistence')
  assert(live.occurrences.length && live.occurrences.every(({ assetId }) => live.assets.some(({ id }) => id === assetId)))

  const run = (expression) => settle(app, `(async () => { const c = window.axoCollector; ${expression} })()`)
  const page = 'https://www.o2.cz/collector-test'
  const capture = (at, truncated, images) => ({ protection: 1, url: page, hasQuery: false, title: 'Rendered ' + at, metaTitle: '', description: 'D',
    canonical: page + '?opaque=canary24&preview=canary24', robots: [{ name: 'robots', content: 'index' }], headings: [{ level: 1, text: 'H' }], links: [page + '/next'],
    openGraph: [], structured: ['{"@type":"Product"}'], structuredMarkup: [], truncated,
    diagnostics:rendered.data.diagnostics,
    images: images.map(([name, alt]) => ({ url: 'https://www.o2.cz/' + name, alt, kind: 'image', visible: true })) })

  // Repeated unchanged collection: one evidence record, one asset, its two occurrences with their own ALT.
  const shared = [['-a100021?field=data', 'První'], ['-a100021?field=data2x', 'Druhý']]
  await run(`await c.collectRendered(${JSON.stringify(capture(100, false, shared))}, 100)
    await c.collectRendered(${JSON.stringify(capture(100, false, shared))}, 100)`)
  let state = await run(`return c.readPage(${JSON.stringify(page)})`)
  assert.equal(state.collections[0].data.contentImageUrls, 2, 'two distinct URLs despite one CMS asset')
  assert.equal(state.collections[0].data.offerCards, undefined, 'legacy record without scope proves no count')
  assert.equal(state.collections[0].data.canonical, page)
  assert.equal(state.collections.length, 1, 'a repeated collection adds no record')
  assert.deepEqual(state.assets.map(({ key, identity }) => `${key} ${identity}`), ['a100021 real'], 'one O2 asset with its real ID')
  assert.deepEqual(state.occurrences.map(({ alt, variant }) => `${alt} ${variant}`), ['První data', 'Druhý data2x'], 'occurrences keep ALT and rendition')

  // P0.3 (D1): a later partial read is the current data; the complete one stays as history with its own time.
  // A failed read keeps the newest data, marked as older.
  await run(`await c.collectRendered(${JSON.stringify(capture(200, true, [['-a100022', null]]))}, 200)`)
  state = await run(`return c.readPage(${JSON.stringify(page)})`)
  let record = state.collections[0]
  assert.deepEqual([record.data.collectedAt, record.data.reliability, record.attempt.outcome, record.current, record.lastComplete?.collectedAt],
    [200, 'partial', 'partial', true, 100], 'the newest partial read is current, the complete one kept as history')
  await run(`await c.recordFailure(${JSON.stringify(page)}, 'rendered-dom', 'Vypršel časový limit.', 300, 'page')`)
  state = await run(`return c.readPage(${JSON.stringify(page)})`)
  record = state.collections[0]
  assert.equal(state.collections.length, 1, 'a failure creates no record for a channel without evidence')
  assert.deepEqual([record.data.collectedAt, record.attempt.outcome, record.attempt.at, record.current, record.lastComplete?.collectedAt], [200, 'failed', 300, false, 100])
  await run(`await c.collectRendered(${JSON.stringify(capture(400, false, shared))}, 400)`)
  record = (await run(`return c.readPage(${JSON.stringify(page)})`)).collections[0]
  assert.deepEqual([record.data.collectedAt, record.current, record.lastComplete], [400, true, undefined], 'a newer complete read is current again')
  // A page AXO could not read at all leaves no trace.
  await run(`await c.recordFailure('https://no-access.test/page', 'rendered-dom', 'AXO nemá přístup.', 500)`)
  assert.equal((await run(`return c.readPage('https://no-access.test/page')`)).collections.length, 0)

  // The evidence rules give the same result in every delivery order.
  const orders = await run(`
    const key = { url: 'https://order.test/', method: 'rendered-dom', channel: 'page' }
    // A complete read proves its scope (P0.2); only such a read can be the complete history.
    const areas = ['title', 'metaTitle', 'description', 'canonical', 'robots', 'headings', 'structured', 'markup', 'links', 'images', 'elements',
      'backgrounds', 'components', 'offers', 'social', 'lang', 'viewport', 'controls', 'metaEvidence']
    const full = { coverage: Object.fromEntries(areas.map((area) => [area, { state: 'complete', total: 0, processed: 0 }])) }
    const data = (at, reliability) => ({ collectedAt: at, reliability, ...(reliability === 'complete' && { diagnostics: full }) })
    const attempts = [[{ at: 100, outcome: 'complete' }, data(100, 'complete')], [{ at: 200, outcome: 'partial' }, data(200, 'partial')],
      [{ at: 300, outcome: 'failed' }], [{ at: 150, outcome: 'complete' }, data(150, 'complete')], [{ at: 250, outcome: 'partial' }, data(250, 'partial')]]
    const permutations = (list) => list.length < 2 ? [list] : list.flatMap((item, index) =>
      permutations([...list.slice(0, index), ...list.slice(index + 1)]).map((rest) => [item, ...rest]))
    return permutations(attempts).map((order) => {
      const end = order.reduce((record, [attempt, value]) => c.nextRecord(record, key, attempt, value), undefined)
      return end.data.collectedAt + ' ' + end.lastComplete?.collectedAt + ' ' + end.attempt.at
    })`)
  assert.equal(orders.length, 120)
  assert.deepEqual(new Set(orders), new Set(['250 150 300']), 'newest successful data, newest complete history and newest attempt in every order')
  // A failure in the same millisecond as the stored read wins in both orders, so the data is not current.
  const tie = await run(`
    const key = { url: 'https://tie.test/', method: 'rendered-dom', channel: 'page' }
    const read = [{ at: 100, outcome: 'complete' }, { collectedAt: 100, reliability: 'complete' }], failed = [{ at: 100, outcome: 'failed', error: 'x' }]
    return [[read, failed], [failed, read]].map((order) => {
      const end = order.reduce((record, [attempt, value]) => c.nextRecord(record, key, attempt, value), undefined)
      return [end.attempt.outcome, c.isCurrent(end)]
    })`)
  assert.deepEqual(tie, [['failed', false], ['failed', false]], 'same-time failure is never current')
  await run(`await c.collectRendered(${JSON.stringify(capture(600, false, shared))}, 600)
    await c.recordFailure(${JSON.stringify(page)}, 'rendered-dom', 'Stránka se změnila.', 600)`)
  record = (await run(`return c.readPage(${JSON.stringify(page)})`)).collections[0]
  assert.deepEqual([record.data.collectedAt, record.attempt.outcome, record.current], [600, 'failed', false], 'same-time failure stored as not current')

  // Served HTML: normalized fields and components under the O2 rules; images by ALT only.
  const served = 'https://www.o2.cz/collector-served'
  const html = `<html><head><title>Served</title><meta name="description" content="Popis"><meta name="robots" content="noindex">
    <link rel="canonical" href="/collector-served?page=2&opaque=canary14&preview=canary14"><script type="application/ld+json">{"@type":"Product","token":"canary14"}</script></head>
    <body><h1>Nadpis</h1><div id="m-sample-a100030" class="d3-headline"><div class="d3-btn"></div></div><div class="d3-faq"></div>
    <a href="/a?private=1">A</a><img src="/-a100031" alt="Obrázek"></body></html>`
  // A redirect may end on an address with a token; only the page address is stored as evidence.
  const fetched = { page: { finalUrl: served + '?token=synthetic14', status: 200, contentType: 'text/html', body: html } }
  let stored = await run(`return c.collectServed(${JSON.stringify(served)}, 'custom', ${JSON.stringify(fetched)}, 100)`)
  assert.equal(stored.status, 'ok')
  state = await run(`return c.readPage(${JSON.stringify(served)})`)
  record = state.collections.find(({ method }) => method === 'served-html')
  assert.deepEqual([record.current, record.data.reliability, record.data.description, record.data.canonical, record.data.links],
    [true, 'complete', 'Popis', served + '?page=2', ['https://www.o2.cz/a']])
  assert.deepEqual(record.data.robots, [{ name: 'robots', content: 'noindex' }])
  assert.deepEqual(record.data.components.map(({ kind, id }) => `${kind} ${id}`), ['real a100030', 'derived a100030/d3-btn#0', 'unknown undefined'])
  assert.deepEqual([record.data.alts, record.data.images, state.occurrences.length], [['Obrázek'], undefined, 0], 'served images are not stored as assets')
  assert.equal(record.data.finalUrl, served)
  const indexed = (url) => readDatabase(app, 'axo', ['pages']).then(({ pages }) => pages.find((row) => row.url === url))
  assert.equal((await indexed(served)).finalUrl, served, 'the index keeps no redirect token')
  assert.deepEqual((await indexed(served)).meta.find(({ name }) => name === 'canonical').value, served + '?page=2', 'own SEO query of the canonical kept')
  // A relative canonical resolves against the page address, not the redirect with its token; secret-looking
  // parameters of the page's own canonical are dropped, its SEO parameters stay.
  for (const [path, href, expected] of [['/collector-hash', '#section', '/collector-hash'],
    ['/collector-duplicate', '?page=1&page=2', '/collector-duplicate'],
    ['/collector-invalid', '?page=synthetic17', '/collector-invalid'],
    ['/collector-seo', '/collector-seo?page=2&access_token=synthetic17', '/collector-seo?page=2']]) {
    const address = 'https://www.o2.cz' + path
    await run(`return c.collectServed(${JSON.stringify(address)}, 'custom', { page: { finalUrl: ${JSON.stringify(address + '?token=synthetic16')}, status: 200,
      contentType: 'text/html', body: ${JSON.stringify(`<link rel="canonical" href="${href}"><title>T</title>`)} } }, 100)`)
    const row = await indexed(address)
    assert.deepEqual([row.finalUrl, row.meta.find(({ name }) => name === 'canonical').value], [address, 'https://www.o2.cz' + expected], `canonical ${href}`)
    assert(!/synthetic1[67]/.test(JSON.stringify(await run(`return c.readPage(${JSON.stringify(address)})`))), 'no token in the evidence')
  }
  // An explicit `?page=2` equal to the final address's query is the page's own declaration, not a redirect leftover.
  const paged = 'https://www.o2.cz/collector-page2'
  await run(`return c.collectServed(${JSON.stringify(paged)}, 'custom', { page: { finalUrl: ${JSON.stringify(paged + '?page=2')}, status: 200,
    contentType: 'text/html', body: '<link rel="canonical" href="?page=2"><title>T</title>' } }, 100)`)
  const pagedRow = await indexed(paged)
  assert.deepEqual([pagedRow.finalUrl, pagedRow.meta.find(({ name }) => name === 'canonical').value], [paged, paged + '?page=2'], 'explicit canonical pagination')
  assert(!/canary14|synthetic14|private/.test(JSON.stringify(record)), 'no secret or query stored in the evidence')

  // A failed fetch keeps the page's content in Hledání, records the attempt and marks the evidence as not current.
  stored = await run(`return c.collectServed(${JSON.stringify(served)}, 'custom', { error: 'HTTP 503', status: 'error', httpStatus: 503 }, 200)`)
  assert.deepEqual([stored.status, stored.fetchedAt, stored.title, stored.attempt.outcome, stored.attempt.at], ['ok', 100, 'Served', 'failed', 200],
    'earlier content kept after a failed fetch, with the failed attempt')
  record = (await run(`return c.readPage(${JSON.stringify(served)})`)).collections.find(({ method }) => method === 'served-html')
  assert.deepEqual([record.data.collectedAt, record.attempt.error, record.current], [100, 'HTTP 503', false])
  // A page never read successfully is stored with its error, as before.
  stored = await run(`return c.collectServed('https://www.o2.cz/collector-missing', 'custom', { error: 'HTTP 404', status: 'error', httpStatus: 404 }, 300)`)
  assert.deepEqual([stored.status, stored.error], ['error', 'HTTP 404'])

  // Hledání stores the content the evidence takes: an older complete read leaves the newer content in the index;
  // a later partial read (an overlong anchor) is the newest content (D1), the complete one stays as history.
  const servedAt = (at, title, links = 1) => ({ page: { finalUrl: served, status: 200, contentType: 'text/html',
    body: `<title>${title}</title>` + Array.from({ length: links }, (_, i) => `<a href="/l${i}">${i === 250 ? 'l'.repeat(257) : 'l'}</a>`).join('') } })
  stored = await run(`return c.collectServed(${JSON.stringify(served)}, 'custom', ${JSON.stringify(servedAt(400, 'Nový'))}, 400)`)
  assert.equal(stored.title, 'Nový')
  stored = await run(`return c.collectServed(${JSON.stringify(served)}, 'custom', ${JSON.stringify(servedAt(350, 'Starší'))}, 350)`)
  assert.deepEqual([stored.title, stored.fetchedAt], ['Nový', 400], 'an older complete read does not replace the index')
  stored = await run(`return c.collectServed(${JSON.stringify(served)}, 'custom', ${JSON.stringify(servedAt(500, 'Částečný', 251))}, 500)`)
  record = (await run(`return c.readPage(${JSON.stringify(served)})`)).collections.find(({ method }) => method === 'served-html')
  assert.deepEqual([stored.title, stored.completeness, record.data.title, record.attempt.outcome, record.current, record.lastComplete?.title],
    ['Částečný', 'partial', 'Částečný', 'partial', true, 'Nový'], 'the index and the evidence hold the same newest content, history kept')
  // A fetch Hledání stops for lack of access or robots.txt marks stored evidence only.
  await run(`await c.collectServed(${JSON.stringify(served)}, 'custom', ${JSON.stringify(servedAt(600, 'Aktuální'))}, 600)
    await c.recordFailure(${JSON.stringify(served)}, 'served-html', 'AXO nemá přístup k webu www.o2.cz.', 700)
    await c.recordFailure('https://www.o2.cz/collector-never-read', 'served-html', 'robots.txt není dostupný.', 700)`)
  record = (await run(`return c.readPage(${JSON.stringify(served)})`)).collections.find(({ method }) => method === 'served-html')
  assert.deepEqual([record.data.title, record.attempt.outcome, record.current], ['Aktuální', 'failed', false])
  assert.equal((await run(`return c.readPage('https://www.o2.cz/collector-never-read')`)).collections.length, 0)

  // Clearing Hledání removes served evidence and keeps rendered evidence.
  await settle(app, `(async () => { ${await bundle('src/core/data/pages.ts', 'axoPages')}; await axoPages.clearPages() })()`)
  const { collections } = await readDatabase(app, 'axo', ['collections'])
  assert(!collections.some(({ method }) => method === 'served-html'))
  assert(collections.some(({ url, method }) => url === page && method === 'rendered-dom'))
  await checkSearchStops(app)
  await checkFreshness(app)
  console.log('AXO Collector: live and synthetic reads stored as one normalized evidence per page and source; repeats deduplicated with occurrence context; the newest successful read was current (also partial) with the last complete read as history, failed reads kept it marked older, in all 120 orders and at equal times; Hledání index followed the evidence; redirect token not stored; served HTML with O2 component identities; failed fetch kept search content; no trace of unreadable pages.')
}

/**
 * Hledání stopped while pages are being fetched: access removed before Data Bridge answers marks the stored
 * evidence of the page in progress as not current; a manual stop records nothing; a page never read gets no record.
 */
async function checkSearchStops(app) {
  await evaluate(app, await bundle('scripts/search-checks.tsx', 'axoSearch'))
  const read = 'https://www.o2.cz/search-read', unread = 'https://www.o2.cz/search-unread'
  const s = (expression) => settle(app, `(async () => { const s = axoSearch; ${expression} })()`)
  const seed = `await s.collectServed(${JSON.stringify(read)}, 'custom', { page: { finalUrl: ${JSON.stringify(read)}, status: 200,
    contentType: 'text/html', body: '<title>Uloženo</title>' } }, Date.now())
    await s.savePages([{ url: ${JSON.stringify(unread)}, status: 'pending', origin: 'custom' }])`
  const evidence = async (url) => (await s(`return s.readPage(${JSON.stringify(url)})`)).collections.find(({ method }) => method === 'served-html')
  const fetches = () => s(`return window.axoSearchView.posted.filter(({ type }) => type === 'AXO_SITE_FETCH').length`)
  await s(`${seed}; window.axoSearchView = s.mount()`)
  await until(() => s(`return window.axoSearchView.enabled('Obnovit vše (2)')`), 'Hledání ready')

  // Access removed while both pages wait for Data Bridge.
  await s(`window.axoSearchView.click('Obnovit vše')`)
  await until(async () => await fetches() === 2, 'both pages requested')
  await s(`window.axoSearchView.render(false)`)
  await until(() => s(`return window.axoSearchView.text().includes('AXO už nemá přístup')`), 'stopped for lost access')
  // P0.3 review 6: without access no action offers a URL; the counts return with the access.
  await until(() => s(`return window.axoSearchView.text().includes('Obnovit vše (0)')`), 'no URL offered without access')
  await until(async () => (await evidence(read))?.attempt.outcome === 'failed', 'lost access recorded')
  let record = await evidence(read)
  assert.deepEqual([record.data.title, record.current], ['Uloženo', false], 'evidence kept, not current after lost access')
  assert.equal(await evidence(unread), undefined, 'a page never read gets no record')

  // A manual stop is no failed read.
  await s(`${seed}; window.axoSearchView.render(true)`)
  await until(() => s(`return window.axoSearchView.enabled('Obnovit vše')`), 'Hledání ready again')
  await s(`window.axoSearchView.click('Obnovit vše')`)
  await until(async () => await fetches() === 4, 'pages requested again')
  await s(`window.axoSearchView.click('Zastavit')`)
  await until(() => s(`return window.axoSearchView.text().includes('Sběr zastaven po')`), 'stopped manually')
  record = await evidence(read)
  assert.deepEqual([record.attempt.outcome, record.current], ['complete', true], 'manual stop keeps the evidence current')
  assert.equal(await evidence(unread), undefined)
  await s(`window.axoSearchView.unmount(); await s.clearPages()`)

  // P0.3 review 1: the shown result and its CSV follow the stored data after a collection, without a new search.
  const page = 'https://www.o2.cz/search-refresh'
  const answer = (body, status = 200) => `const v = window.axoSearchView; const last = v.posted.filter(({ type }) => type === 'AXO_SITE_FETCH').at(-1)
    v.reply(${status} === 200 ? { type: 'AXO_SITE_RESULT', id: last.id, page: { finalUrl: ${JSON.stringify(page)}, status: 200, contentType: 'text/html', body: ${JSON.stringify(body)} } }
      : { type: 'AXO_SITE_RESULT', id: last.id, error: 'HTTP ${status}', kind: 'error', status: ${status} })`
  const sent = () => s(`return window.axoSearchView.posted.filter(({ type }) => type === 'AXO_SITE_FETCH').length`)
  await s(`await s.collectServed(${JSON.stringify(page)}, 'custom', { page: { finalUrl: ${JSON.stringify(page)}, status: 200, contentType: 'text/html',
    body: '<title>Jehla</title><main><p>needle obsah</p></main>' } }, Date.now() - 1000); window.axoSearchView = s.mount()`)
  await until(() => s(`return window.axoSearchView.enabled('Obnovit vše (1)')`), 'Hledání ready for refresh')
  await s(`window.axoSearchView.find('needle')`)
  await until(async () => JSON.stringify(await s(`return window.axoSearchView.states()`)) === '["current"]', 'one current hit')
  let before = await sent()
  await s(`window.axoSearchView.click('Obnovit vše')`)
  await until(async () => await sent() === before + 1, 'refresh requested')
  await s(answer('', 503))
  await until(async () => JSON.stringify(await s(`return window.axoSearchView.states()`)) === '["stale"]', 'hit marked older without a new search')
  assert(await s(`return window.axoSearchView.text().includes('sběr selhal')`), 'the failed attempt is shown with the hit')
  before = await sent()
  await s(`window.axoSearchView.click('Obnovit vše')`)
  await until(async () => await sent() === before + 1, 'second refresh requested')
  await s(answer('<title>Nová</title><main><p>jiný obsah</p></main>'))
  await until(async () => await s(`return window.axoSearchView.result('pages')`) === '0', 'replaced text no longer found without a new search')
  await s(`window.axoSearchView.unmount(); await s.clearPages()`)
  console.log('Hledání: access removed during fetching marked stored evidence not current; manual stop recorded nothing; unread pages left no record; without access no URL is offered; results follow a refresh without a new search.')
}

/**
 * P0.3 (#150): freshness, history and identity. The real Collector, index, search, CSV, Preflight text and transfer
 * on a real IndexedDB (scripts/freshness-check.ts); T6 (manual stop) is checkSearchStops, T14 the existing P0.1/P0.2 suites.
 */
async function checkFreshness(app) {
  await evaluate(app, await bundle('scripts/freshness-check.ts', 'axoFreshness'))
  const f = (name) => settle(app, `axoFreshness.${name}()`)
  const v = await f('variants')
  // T1: a failure of ?page=2 marks only page 2 as older data; page 3 stays current. Search, counts and CSV agree.
  assert.deepEqual(v.t1, { p2: ['Strana 2', 100, 'stale', 'complete', 'failed', 300], p3: ['Strana 3', 200, 'current', 'complete', 'complete', 200],
    channels: ['variant:?page=2', 'variant:?page=3'], current: [false, true] }, 'T1 per-variant failure')
  assert.deepEqual(v.t1search, [2, 2, 1, 0], 'T1 searched, matched, older, partial')
  assert(v.t1csv[0].endsWith('; z prohledaných starší data: 1; částečná data: 0'), 'T1 CSV header counts')
  assert(v.t1csv[2].includes(',Starší data,Úplná,') && v.t1csv[2].endsWith(',sběr selhal,HTML'), 'T1 CSV row of older data')
  assert(v.t1csv[3].includes(',Data z posledního pokusu,Úplná,'), 'T1 CSV row of current data')
  // T3: page 3 is updated with its newest (partial) content regardless of page 2.
  assert.deepEqual(v.t3, { p3: ['Strana 3 nová', 400, 'current', 'partial', 'partial', 400], found: 1, old: 0,
    p2: ['Strana 2', 100, 'stale', 'complete', 'failed', 300] }, 'T3 independent variants')
  // T4: never read successfully: unavailable, counted once.
  assert.deepEqual(v.t4, { row: [null, 500, 'none', null, 'failed', 500], status: 'error', record: 'none' }, 'T4 no history')
  // T5: robots.txt and lost access mark only the requested URL; a URL never read stays unread and gets no record.
  assert.deepEqual(v.t5, { p2: ['stale', 'blocked'], p3: ['stale', 'access'], never: ['pending', null], neverRecord: null }, 'T5 blocks')
  // T11 (D2): each action offers its URLs; the blocked one none.
  assert.deepEqual(v.t11, { pending: ['-never'], stale: ['?page=3'], failed: ['-missing'], all: ['-missing', '-never', '?page=3'] }, 'T11 actions')
  assert.deepEqual(v.t11counts, { total: 4, current: 0, stale: 2, none: 1, blocked: 0, pending: 1, partial: 1 }, 'T11 each URL once')
  // T12 (D3): no expiry by time; the attempt is a separate fact.
  assert.deepEqual(v.t12, ['current', true], 'T12 no expiry')
  assert.deepEqual(v.preflight, [true, true], 'Preflight index text of the exact variant only')
  // T2 (D1): newest successful read wins, also partial; no merge; complete history kept until a newer complete read.
  const n = await f('newestWins')
  assert.deepEqual([n.row, n.data, n.last, n.current, n.found, n.mixed], [['Částečný', 200, 'current', 'partial', 'partial', 200],
    ['Částečný', 'partial', 200], ['Úplný', 'complete', 100], true, [1, 0], false], 'T2 newest partial read is current')
  assert.deepEqual(n.afterFail, [['Částečný', 200, 'stale', 'partial', 'failed', 300], 'stale', 100], 'T2 failed refresh keeps the newest data, older')
  assert.deepEqual(n.afterComplete, [['Další', 400, 'current', 'complete', 'complete', 400], null], 'T2 newer complete read ends the history copy')
  // T10: transfer keeps attempt, completeness and history; an unprotected history snapshot is never kept.
  const t = await f('transfer')
  assert.deepEqual(t, { exported: ['partial', 'partial', 500, 400], legacyHistory: null, keptHistory: 400, attempt: 500 }, 'T10 transfer')
  // T9: every read is committed on its own: a new database connection (as after a restart) reads the same state.
  const { pages } = await readDatabase(app, 'axo', ['pages'])
  const kept = pages.find(({ url }) => url === 'https://www.o2.cz/p03-freshness')
  assert.deepEqual([kept.title, kept.fetchedAt, kept.completeness, kept.attempt.at], ['Částečný 2', 500, 'partial', 500], 'T9 committed state')
  // T7: all 24 orders of two complete reads, a partial read and a failure give one result.
  assert.deepEqual(await f('orders'), [JSON.stringify([['B', 200, 'stale', 'partial', 'failed', 300], 200, 150, 300, 'failed'])], 'T7 order independence')
  // T8: concurrent writers and a stale URL list lose nothing.
  assert.deepEqual(await f('concurrency'), { p2: ['Dvě nová', 200, 'current', 'complete', 'complete', 200], p3: ['Tři', 100, 'current', 'complete', 'complete', 100],
    added: 'pending', channels: ['variant:?page=2', 'variant:?page=3'] }, 'T8 concurrency')
  // T13 (D4): two unknown variants share one transient record without history; pagination has its own record.
  assert.deepEqual(await f('unknown'), { by: { page: ['Prostá', 'partial', 100, null], variant: ['Podvržená', 'partial', 500, null],
    'variant:?page=2': ['Stránka 2', 'partial', 400, null] },
    ids: ['?page=2', null, null, null, null, 'variant:?page=2', 'variant', 'page'] }, 'T13 unknown variants')
  // Review of #152, findings 2–7.
  const r = await f('review')
  // 2: ?page=N keeps its ALT and asset; a same-millisecond read of another variant makes the list unavailable, never zero.
  assert.deepEqual(r.occurrences, { plain: [['OneAlt'], true], page2: [['OneAlt'], true] }, 'R2 pagination occurrences')
  assert.deepEqual(r.collision, { page2: [['OneAlt'], false], page3: [['OneAlt'], false] }, 'R2 same time not provable')
  // 3: a failed read of a tab on ?page=2 is recorded for page 2 only.
  assert.deepEqual(r.tab, { page: ['partial', 100, true], 'variant:?page=2': ['failed', 300, false], 'variant:?page=3': ['partial', 200, true] }, 'R3 tab variant failure')
  // 4: P0.2 rows take a provable attempt, otherwise stay unverified older data; a P0.1 snapshot is no complete history.
  assert.deepEqual(r.legacy, { failed: ['stale', 'failed', 'complete'], current: ['current', 'complete', 'complete'], unknown: ['stale', null, null] }, 'R4 legacy rows')
  assert.deepEqual(r.legacyReport, [3, 2], 'R4 zero result limited by older data')
  assert.deepEqual(r.legacyCsv, ['Neověřeno', '', 'neověřeno (data před P0.3)', 'HTML'], 'R4 legacy CSV')
  assert.deepEqual(r.legacyOffered, ['failed', 'unknown'], 'R4 legacy rows can be refreshed')
  assert.deepEqual(r.p01, [200, true, null], 'R4 no P0.1 complete history')
  // 5: the index row follows the winning attempt in every order; equal times agree on one state.
  assert.deepEqual(r.order, { blockedThenLate: ['blocked', 300, 'blocked', 'none', false], lateThenBlocked: ['blocked', 300, 'blocked', 'none', false],
    blockedThenSuccess: ['ok', 300, 'blocked', 'stale', false] }, 'R5 order of attempts')
  assert.deepEqual(r.tie, [[true, 'current', 'current', 'complete', 'complete', 'complete'], [true, 'current', 'current', 'complete', 'complete', 'complete']], 'R5 equal times')
  // 6: a temporarily unavailable robots.txt can be retried; a real ban stays a block.
  assert.deepEqual(r.robots, { reason: ['error', 'blocked'], row: ['stale', 'error', true, true],
    counts: { total: 1, current: 0, stale: 1, none: 0, blocked: 0, pending: 0, partial: 0 } }, 'R6 temporary robots.txt')
  // 7: the Dashboard history shows older data and the newest attempt, with and without a selected page.
  assert.deepEqual(await f('dashboard'), { S: [true, 1, true], L: [true, 1, true], 'L page': [true, 1, true], 'XS page': [true, 1, true] }, 'R7 Dashboard attempt')
  await f('reset')
  console.log('P0.3: per-variant freshness, newest read with complete history, D2 actions, CSV/search/Preflight agreement, order independence, concurrency, restart, transfer and unknown variants verified; review findings 2–7 regressions passed.')
}

/**
 * Typed protocol and the native AXO page: capabilities in AXO_HELLO, strict message validation, and
 * AXO packaged inside the extension connecting to its own service worker.
 */
async function checkExtensionFoundation(app, extensionId) {
  const bridge = JSON.stringify(extensionId)
  const hello = await settle(app, `new Promise((resolve) => chrome.runtime.sendMessage(${bridge}, { type: 'AXO_HELLO' }, resolve))`)
  assert.deepEqual([hello.protocol, hello.version], [2, manifest.version])
  assert.deepEqual(hello.capabilities, ['metadata', 'tabs', 'images', 'screenshots', 'color-picker', 'site-fetch', 'page-query', 'native-app', 'site-access', 'responsive'])
  assert.equal(await settle(app, `new Promise((resolve) => chrome.runtime.sendMessage(${bridge}, { type: 'AXO_HELLO', extra: 1 }, resolve))`), undefined,
    'a hello in another shape gets no answer')

  // Malformed messages are ignored; an image request with a usable id is always answered.
  const answers = await settle(app, `new Promise((resolve) => {
    const port = chrome.runtime.connect(${bridge}, { name: 'AXO_DATA_V2' })
    const results = []
    port.onMessage.addListener((message) => {
      if (message.type !== 'AXO_IMAGE_RESULT') return
      results.push(message)
      if (results.length === 2) setTimeout(() => { port.disconnect(); resolve(results) }, 300)
    })
    port.postMessage({ type: 'AXO_IMAGE', id: 7, capture: 'none', index: -1, mode: 'bad' })
    port.postMessage({ type: 'AXO_IMAGE', id: 0, capture: 'none', index: 0, mode: 'file' })
    port.postMessage({ type: 'AXO_METADATA', id: 3, source: { kind: 'url', url: 'javascript:alert(1)' } })
    port.postMessage({ type: 'AXO_SYNC', extra: true })
    port.postMessage(['AXO_CANCEL'])
    port.postMessage({ type: 'AXO_IMAGE', id: 8, capture: 'none', index: 0, mode: 'file' })
  })`)
  assert.deepEqual(answers.map(({ id, error }) => [id, Boolean(error)]), [[7, true], [8, true]])
  assert.equal(await settle(app, `new Promise((resolve) => {
    const port = chrome.runtime.connect(${bridge}, { name: 'OTHER' })
    port.onDisconnect.addListener(() => resolve('closed'))
    setTimeout(() => resolve('open'), 2000)
  })`), 'closed', 'a port with another name is closed')

  // AXO packaged in the extension: same app, own origin, own service worker connection.
  const target = await newPage(fixture + '/nofollow?view=native')
  await until(() => evaluate(target, 'document.title.includes("Fixture /nofollow")'), 'native fixture')
  await evaluate(target, `for (const suffix of ['1', '1#page=2', '2', '3']) {
    const a = document.createElement('a')
    a.href = '/guide.PDF?sampleKey=' + suffix
    if (suffix === '2') a.textContent = 'Návod k obsluze (PDF, 12 kB)'
    document.body.append(a)
  }`)
  const native = await newPage(`chrome-extension://${extensionId}/app/index.html#/tools/seo`)
  await until(() => evaluate(native, `document.querySelector('.page-control')?.dataset.bridgeVersion === '${manifest.version}'`), 'native AXO connected')
  const nativeHello = await settle(native, `new Promise((resolve) => chrome.runtime.sendMessage({ type: 'AXO_HELLO' }, resolve))`)
  assert(nativeHello.capabilities.includes('native-app'))
  await evaluate(native, `Array.from(document.querySelectorAll('button')).find((button) => button.ariaLabel === 'Vyberte stránku').click()`)
  await until(() => evaluate(native, 'document.body.textContent.includes("Fixture /nofollow")'), 'native tab list')
  await evaluate(native, `Array.from(document.querySelectorAll('button')).find((button) => button.textContent.includes('Fixture /nofollow')).click()`)
  await until(() => evaluate(native, 'document.body.textContent.includes("Metadata /nofollow")'), 'native page metadata')
  // The native page keeps its own local data; the capture was recorded there as a query variant.
  await until(async () => (await readDatabase(native, 'axo', ['occurrences']))?.occurrences?.some(({ pageUrl, channel }) =>
    pageUrl === fixture + '/nofollow' && channel === 'variant'), 'native asset evidence')
  // The AXO Collector stores the same read as rendered-DOM evidence of the query variant, without the query.
  const nativeEvidence = (await readDatabase(native, 'axo', ['collections'])).collections
    .find(({ url, method }) => url === fixture + '/nofollow' && method === 'rendered-dom')
  assert.deepEqual([nativeEvidence?.channel, nativeEvidence?.data?.title.includes('Fixture /nofollow')], ['variant', true], 'native collector evidence')
  assert(!JSON.stringify(nativeEvidence).includes('view=native'), 'the page query is not stored')
  await evaluate(native, `document.querySelector('nav.dock a[href="#/tools/pdf"]').click()`)
  const pdf = 'document.querySelector(\'section[aria-label="PDF"]\')'
  await until(() => evaluate(native, pdf + '?.querySelectorAll("tbody tr").length === 3'), 'deduplicated PDF list')
  assert(!await evaluate(native, pdf + '.textContent.includes("sampleKey")'))
  // #101: the name and size the page states; otherwise the file name, and no invented size.
  assert.deepEqual(await evaluate(native, `Array.from(${pdf}.querySelectorAll('tbody tr'), row =>
    [row.querySelector('.pdf-name > span').textContent, row.querySelector('.pdf-col-size').textContent])`),
    [['guide', '—'], ['Návod k obsluze', '12 kB'], ['guide', '—']])
  assert(!JSON.stringify(nativeEvidence).includes('sampleKey'))
  assert.equal(pdfRequests.length, 0)
  await evaluate(native, `HTMLAnchorElement.prototype.click = function () {
    window.pdfArchive = fetch(this.href).then(r => r.arrayBuffer()).then(b => Array.from(new Uint8Array(b)))
  }
  ${pdf}.querySelector("tbody tr input").click()`)
  await until(() => evaluate(native, pdf + '.textContent.includes("Vybráno 1 z 3")'), 'individual selection')
  // The filter keeps the earlier selection and counts it outside the shown rows.
  await evaluate(native, `const search = ${pdf}.querySelector('input[type="search"]')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(search, 'navod')
    search.dispatchEvent(new Event('input', { bubbles: true }))`)
  await until(() => evaluate(native, pdf + '.textContent.includes("Vybráno 0 z 1 zobrazených · 1 mimo filtr")'), 'filtered selection')
  await evaluate(native, pdf + '.querySelector(".pdf-check-all input").click()')
  await until(() => evaluate(native, pdf + '.textContent.includes("Celkem: 12 kB + 1 bez velikosti")'), 'stated sizes summed')
  await evaluate(native, pdf + '.querySelector(".pdf-search-clear").click()')
  await evaluate(native, pdf + '.querySelector(".pdf-check-all input").click()')
  await until(() => evaluate(native, pdf + '.textContent.includes("Stáhnout vybrané (3)")'), 'all PDF selected')
  await evaluate(native, `Array.from(${pdf}.querySelectorAll('button')).find(b => b.textContent.startsWith('Stáhnout vybrané')).click()`)
  await until(() => evaluate(native, pdf + '.textContent.includes("Předáno ke stažení: 2 z 3")'), 'partial PDF success')
  assert.deepEqual(pdfRequests.splice(0), ['1', '2', '3'])
  assert.deepEqual(await evaluate(native, `Array.from(${pdf}.querySelectorAll('tbody .pdf-col-state'), cell => cell.textContent)`),
    ['Staženo', 'Staženo', 'Neplatný nebo neúplný PDF soubor'])
  const archive = unzipSync(Uint8Array.from(await settle(native, 'window.pdfArchive')))
  assert.deepEqual(Object.keys(archive), ['guide.pdf', 'Návod k obsluze.pdf'])
  assert.equal(new TextDecoder().decode(archive['Návod k obsluze.pdf']), '%PDF-1.7\n2\n%%EOF')
  // A row downloads its own document directly, without a selection.
  await evaluate(native, `${pdf}.querySelector('button[aria-label="Stáhnout: Návod k obsluze"]').click()`)
  await until(() => evaluate(native, pdf + '.textContent.includes("Předáno ke stažení: 1 z 1")'), 'direct PDF download')
  assert.deepEqual(pdfRequests.splice(0), ['2'])
  assert.equal(new TextDecoder().decode(Uint8Array.from(await settle(native, 'window.pdfArchive'))), '%PDF-1.7\n2\n%%EOF')
  // #101 review: "Stáhnout zobrazené (ZIP)" gives a ZIP even for one shown document.
  const pdfButton = (text) => `Array.from(${pdf}.querySelectorAll('button')).find(b => b.textContent.startsWith(${JSON.stringify(text)}))`
  await evaluate(native, `window.pdfArchive = null; {
    const field = ${pdf}.querySelector('input[type="search"]')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, 'navod')
    field.dispatchEvent(new Event('input', { bubbles: true })) }`)
  await until(() => evaluate(native, `${pdfButton('Stáhnout zobrazené (ZIP)')}?.disabled === false`), 'shown documents offered as ZIP')
  await evaluate(native, `${pdfButton('Stáhnout zobrazené (ZIP)')}.click()`)
  await until(() => evaluate(native, '!!window.pdfArchive'), 'ZIP of one shown document')
  assert.deepEqual(Object.keys(unzipSync(Uint8Array.from(await settle(native, 'window.pdfArchive')))), ['Návod k obsluze.pdf'])
  assert.deepEqual(pdfRequests.splice(0), ['2'])
  // A cancelled batch hands over nothing; documents already read say so instead of "Staženo".
  await evaluate(native, `window.pdfArchive = null
    ${pdf}.querySelector('.pdf-search-clear').click()
    { const realFetch = window.fetch
      window.fetch = (input, init) => String(input).includes('sampleKey=3')
        ? new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))))
        : realFetch(input, init) }`)
  await until(() => evaluate(native, `${pdfButton('Stáhnout vybrané (3)')}?.disabled === false`), 'three PDF selected again')
  await evaluate(native, `${pdfButton('Stáhnout vybrané (3)')}.click()`)
  const pdfStates = () => evaluate(native, `Array.from(${pdf}.querySelectorAll('tbody .pdf-col-state'), cell => cell.textContent)`)
  await until(async () => JSON.stringify(await pdfStates()) === JSON.stringify(['Načteno', 'Načteno', 'Stahuje se…']), 'read but not yet handed over')
  await evaluate(native, `${pdfButton('Zrušit stahování')}.click()`)
  await until(() => evaluate(native, pdf + '.textContent.includes("Stahování zrušeno")'), 'batch cancelled')
  assert.deepEqual(await pdfStates(), Array(3).fill('Zrušeno, nepředáno'))
  assert.equal(await evaluate(native, 'window.pdfArchive'), null, 'nothing handed to the browser after cancelling')
  assert.deepEqual(pdfRequests.splice(0), ['1', '2'])
  // #108 re-review 2: a query-only PDF link that prints its address. Its token is never a name, neither in the row,
  // the direct download nor the ZIP item; the request keeps it.
  await evaluate(target, `{ const a = document.createElement('a')
    a.type = 'application/pdf'; a.href = '?TEST123'; a.textContent = '?TEST123'; document.body.append(a) }`)
  await evaluate(native, `${pdf}.querySelector('button[aria-label="Obnovit seznam dokumentů"]').click()`)
  await until(() => evaluate(native, pdf + '?.querySelectorAll("tbody tr").length === 4'), 'query-only PDF listed')
  assert(!await evaluate(native, pdf + '.textContent.includes("TEST123")'), 'no token shown')
  await evaluate(native, `window.pdfArchive = null; window.pdfFileName = null
    HTMLAnchorElement.prototype.click = function () {
      window.pdfFileName = this.download
      window.pdfArchive = fetch(this.href).then(r => r.arrayBuffer()).then(b => Array.from(new Uint8Array(b)))
    }
    ${pdf}.querySelector('button[aria-label="Stáhnout: PDF bez názvu"]').click()`)
  await until(() => evaluate(native, '!!window.pdfArchive'), 'query-only PDF downloaded directly')
  assert.equal(await evaluate(native, 'window.pdfFileName'), 'nofollow.pdf')
  assert.equal(new TextDecoder().decode(Uint8Array.from(await settle(native, 'window.pdfArchive'))), '%PDF-1.7\nquery-only\n%%EOF')
  await evaluate(native, `window.pdfArchive = null; {
    const field = ${pdf}.querySelector('input[type="search"]')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, 'bez názvu')
    field.dispatchEvent(new Event('input', { bubbles: true })) }`)
  await until(() => evaluate(native, `${pdfButton('Stáhnout zobrazené (ZIP)')}?.disabled === false`), 'query-only PDF shown alone')
  await evaluate(native, `${pdfButton('Stáhnout zobrazené (ZIP)')}.click()`)
  await until(() => evaluate(native, '!!window.pdfArchive'), 'ZIP with the query-only PDF')
  const queryArchive = unzipSync(Uint8Array.from(await settle(native, 'window.pdfArchive')))
  assert.deepEqual(Object.keys(queryArchive), ['nofollow.pdf'])
  assert.equal(await evaluate(native, 'window.pdfFileName'), 'axo-pdf.zip')
  assert.deepEqual(pdfRequests.splice(0), ['query-only', 'query-only'])
  await call('Target.closeTarget', { targetId: (await call('Target.getTargetInfo', {}, native)).targetInfo.targetId })
  console.log('Typed protocol: capabilities, strict validation and closed foreign ports; native AXO page connected, read a tab and stored evidence locally.')
}

/**
 * The bookkeeping of extension/siteAccess.js across failures that a real Chrome does not produce on demand:
 * the real module runs against a simulated Chrome API. Each start of the service worker imports the module
 * again over the same stored state; a browser restart also empties storage.session.
 */
async function checkSiteAccessLifecycle() {
  const listener = () => ({ calls: [], addListener(callback) { this.calls.push(callback) }, removeListener() {} })
  let imports = 0
  function browser(state) {
    const area = (store) => ({
      get: async (keys) => Object.fromEntries([keys].flat().filter((key) => key in store).map((key) => [key, structuredClone(store[key])])),
      set: async (values) => {
        if (store === state.local && state.failWrites) throw new Error('Storage write failed.')
        Object.assign(store, structuredClone(values))
      },
    })
    const chrome = {
      runtime: { id: 'bridge', onMessage: listener(), getURL: (path) => `chrome-extension://bridge/${path}` },
      windows: { onRemoved: listener(), create: async ({ url }) => { state.opened.push(url); return { id: state.opened.length } }, remove: async () => {} },
      storage: { local: area(state.local), session: area(state.session), onChanged: listener() },
      permissions: {
        onAdded: listener(), onRemoved: listener(),
        getAll: async () => ({ origins: [...state.granted] }),
        contains: async ({ origins }) => origins.every((origin) => state.granted.has(origin)),
        remove: async ({ origins }) => {
          if (state.removal === 'reject') throw new Error('Chrome refused the removal.')
          if (state.removal === 'false') return false
          for (const origin of origins) state.granted.delete(origin)
          for (const callback of chrome.permissions.onRemoved.calls) callback({ origins })
          return true
        },
      },
    }
    return chrome
  }
  async function start(state) {
    const chrome = browser(state)
    globalThis.chrome = chrome
    const module = await import(pathToFileURL(resolve('extension/siteAccess.js')).href + `?start=${++imports}`)
    await module.accessGrants()
    // Let this start's own work settle before a test swaps the global Chrome API for the next start.
    await new Promise((resolve) => setTimeout(resolve, 20))
    return { chrome, module, message: (message) => new Promise((reply) => {
      const answered = chrome.runtime.onMessage.calls[0](message, { id: 'bridge', url: 'chrome-extension://bridge/access.html#' + message.request }, reply)
      if (answered !== true) setTimeout(() => reply(undefined), 50)
    }) }
  }
  const restart = (state, browserToo) => start(browserToo ? Object.assign(state, { session: {} }) : state)
  const fresh = () => ({ granted: new Set(), local: {}, session: {}, opened: [], removal: 'ok' })
  const requestId = (state) => state.opened.at(-1).split('#')[1]
  try {
    // A failed or refused removal at the start of a session never turns session access into persistent access:
    // the access stays unused and its removal is tried again at the next start.
    for (const removal of ['false', 'reject']) {
      const state = { ...fresh(), granted: new Set(['http://a.test/*']), local: { sessionAccess: ['http://a.test/*'] }, removal }
      let bridge = await start(state)
      assert.deepEqual(await bridge.module.accessGrants(), [], `ended session access is not listed (${removal})`)
      assert.equal(await bridge.module.hasAccess('http://a.test/page'), false)
      assert.deepEqual(state.local.endedAccess, ['http://a.test/*'])
      // Chrome still holds the permission, so the site is blocked: no read even after a click on the tab.
      const ended = await bridge.module.accessState('http://a.test/page')
      assert.equal(ended.blocked, true, `ended access is blocked (${removal})`)
      assert.equal(await bridge.module.accessLost(ended), 'http://a.test', `ended access delivers nothing (${removal})`)
      // Ended access is not reused silently: AXO asks again, and closing the page leaves it unused.
      const again = bridge.module.requestAccess(['http://a.test'])
      await until(async () => state.opened.length === 1, 'ended access asked for again')
      for (const callback of bridge.chrome.windows.onRemoved.calls) callback(1)
      assert.equal(await again, false)
      state.removal = 'ok'
      bridge = await restart(state, false)
      assert.equal(state.granted.has('http://a.test/*'), false, `removal retried (${removal})`)
      assert.deepEqual(state.local.endedAccess, [])
    }

    // The end of a session that cannot be written keeps the old session's access blocked (also for a new
    // "for this session" choice) and is tried again until it is verified.
    {
      const state = { ...fresh(), granted: new Set(['http://f.test/*']), local: { sessionAccess: ['http://f.test/*'] }, failWrites: true }
      const bridge = await start(state)
      assert.equal(await bridge.module.hasAccess('http://f.test/page'), false, 'unverified session end keeps access blocked')
      assert.deepEqual(await bridge.module.accessGrants(), [])
      assert.equal((await bridge.module.accessState('http://f.test')).blocked, true)
      const asked = bridge.module.requestAccess(['http://f.test'])
      await until(async () => state.opened.length === 1, 'access page while the session end is unverified')
      assert.equal(await bridge.message({ type: 'AXO_ACCESS_CHOICE', request: requestId(state), persistent: false }), false,
        'no session choice before the session end is verified')
      for (const callback of bridge.chrome.windows.onRemoved.calls) callback(1)
      assert.equal(await asked, false)
      state.failWrites = false
      assert.equal(await bridge.module.hasAccess('http://f.test/page'), false)
      assert.deepEqual(state.local.endedAccess, [], 'session end retried and the access removed')
      assert.equal(state.granted.has('http://f.test/*'), false)
    }

    // Access removed and granted again while an operation runs: the operation delivers nothing.
    {
      const state = { ...fresh(), granted: new Set(['http://g.test/*']) }
      const bridge = await start(state)
      const running = await bridge.module.accessState('http://g.test/page')
      assert.equal(running.granted, true)
      await bridge.chrome.permissions.remove({ origins: ['http://g.test/*'] })
      state.granted.add('http://g.test/*')
      assert.equal(await bridge.module.hasAccess('http://g.test/page'), true)
      assert.equal(await bridge.module.accessLost(running), 'http://g.test', 'removal and new grant interrupt the running operation')
      assert.equal(await bridge.module.accessLost(await bridge.module.accessState('http://g.test/page')), undefined, 'a new operation is delivered')
    }

    // A request that finishes does not drop the session choice of another one still waiting for Chrome
    // (here from before a service worker restart): the later grant still ends with the session.
    {
      const state = fresh()
      let bridge = await start(state)
      void bridge.module.requestAccess(['http://h.test'])
      await until(async () => state.opened.length === 1, 'first access page')
      assert.equal(await bridge.message({ type: 'AXO_ACCESS_CHOICE', request: requestId(state), persistent: false }), true)
      bridge = await restart(state, false)
      const other = bridge.module.requestAccess(['http://i.test'])
      await until(async () => state.opened.length === 2, 'second access page')
      await bridge.message({ type: 'AXO_ACCESS_CHOICE', request: requestId(state), persistent: false })
      await bridge.message({ type: 'AXO_ACCESS_DECIDED', request: requestId(state) })
      assert.equal(await other, false)
      assert(state.local.sessionAccess.includes('http://h.test/*'), 'the waiting request keeps its session choice')
      state.granted.add('http://h.test/*')
      assert.deepEqual(await bridge.module.accessGrants(), [{ pattern: 'http://h.test/*', persistent: false }])
      await restart(state, true)
      assert.equal(state.granted.has('http://h.test/*'), false, 'the late session grant ended with the session')
    }

    // Overlapping requests for the same host (partially overlapping batches): the newer one finishes while
    // the older dialog still waits, with and without a service worker restart in between. The shared host
    // keeps its session choice, and the older dialog's later grant ends with the session.
    for (const workerRestart of [false, true]) {
      const state = fresh()
      let bridge = await start(state)
      void bridge.module.requestAccess(['http://k.test', 'http://l.test'])
      await until(async () => state.opened.length === 1, 'older overlapping access page')
      assert.equal(await bridge.message({ type: 'AXO_ACCESS_CHOICE', request: requestId(state), persistent: false }), true)
      if (workerRestart) bridge = await restart(state, false)
      const newer = bridge.module.requestAccess(['http://k.test', 'http://m.test'])
      await until(async () => state.opened.length === 2, 'newer overlapping access page')
      await bridge.message({ type: 'AXO_ACCESS_CHOICE', request: requestId(state), persistent: false })
      await bridge.message({ type: 'AXO_ACCESS_DECIDED', request: requestId(state) })
      assert.equal(await newer, false)
      assert(state.local.sessionAccess.includes('http://k.test/*'), `the shared host keeps its session choice (restart ${workerRestart})`)
      state.granted.add('http://k.test/*')
      state.granted.add('http://l.test/*')
      assert.deepEqual(await bridge.module.accessGrants(), [
        { pattern: 'http://k.test/*', persistent: false }, { pattern: 'http://l.test/*', persistent: false }])
      bridge = await restart(state, true)
      assert.deepEqual([...state.granted], [], `the late overlapping grant ended with the session (restart ${workerRestart})`)
      assert.deepEqual(await bridge.module.accessGrants(), [])
    }

    // "For this session" is recorded before Chrome's dialog: a grant whose page closed before reporting still
    // ends with the session. The closed page resolves the request with what Chrome granted.
    let state = fresh()
    let bridge = await start(state)
    const interrupted = bridge.module.requestAccess(['http://b.test'])
    await until(async () => state.opened.length === 1, 'access page opened')
    assert.equal(await bridge.message({ type: 'AXO_ACCESS_CHOICE', request: requestId(state), persistent: false }), true)
    state.granted.add('http://b.test/*')
    for (const callback of bridge.chrome.windows.onRemoved.calls) callback(1)
    assert.equal(await interrupted, true, 'interrupted grant resolved from Chrome')
    assert.deepEqual(await bridge.module.accessGrants(), [{ pattern: 'http://b.test/*', persistent: false }])
    bridge = await restart(state, true)
    assert.equal(state.granted.has('http://b.test/*'), false, 'interrupted session grant ended with the session')

    // A page that never reports and never closes (the service worker restarts meanwhile) is covered as well.
    state = fresh()
    bridge = await start(state)
    void bridge.module.requestAccess(['http://c.test'])
    await until(async () => state.opened.length === 1, 'second access page opened')
    await bridge.message({ type: 'AXO_ACCESS_CHOICE', request: requestId(state), persistent: false })
    state.granted.add('http://c.test/*')
    await restart(state, true)
    assert.equal(state.granted.has('http://c.test/*'), false, 'unreported session grant ended with the session')

    // Persistent access survives a restart; a refused dialog grants nothing, and its session record ends
    // with the session.
    state = fresh()
    bridge = await start(state)
    const persistent = bridge.module.requestAccess(['http://d.test'])
    await until(async () => state.opened.length === 1, 'persistent access page')
    await bridge.message({ type: 'AXO_ACCESS_CHOICE', request: requestId(state), persistent: true })
    state.granted.add('http://d.test/*')
    await bridge.message({ type: 'AXO_ACCESS_DECIDED', request: requestId(state), granted: true })
    assert.equal(await persistent, true)
    const refused = bridge.module.requestAccess(['http://e.test'])
    await until(async () => state.opened.length === 2, 'refused access page')
    await bridge.message({ type: 'AXO_ACCESS_CHOICE', request: requestId(state), persistent: false })
    await bridge.message({ type: 'AXO_ACCESS_DECIDED', request: requestId(state) })
    assert.equal(await refused, false)
    assert.deepEqual(await bridge.module.accessGrants(), [{ pattern: 'http://d.test/*', persistent: true }])
    bridge = await restart(state, true)
    assert.deepEqual(await bridge.module.accessGrants(), [{ pattern: 'http://d.test/*', persistent: true }])
    assert.deepEqual([state.local.sessionAccess, state.local.endedAccess], [[], []], 'the refused session record ended with the session')

    // A denied persistent decision in a second window must not elevate an outstanding session choice.
    {
      const shared = fresh()
      const a = await start(shared)
      const origin = 'https://www.o2.cz'
      const pattern = originPattern(origin)
      assert.equal(await a.module.settingsAccess(['https://*.o2.cz'], true, false), false)
      assert.equal(await a.module.settingsAccess(['https://o2.cz/path'], true, false), false)
      assert.equal(await a.module.settingsAccess([origin], true, true), false)
      assert(await a.module.settingsAccess([origin], false, false))
      assert(await a.module.settingsAccess([origin], true, false))
      shared.granted.add(pattern)
      assert.deepEqual(await a.module.accessGrants(), [{ pattern, persistent: false }])
      const b = await restart(shared, true)
      assert.deepEqual(await b.module.accessGrants(), [])
      shared.granted.add(pattern)
      assert(await b.module.settingsAccess([origin], false, true))
      assert.deepEqual(await b.module.accessGrants(), [{ pattern, persistent: false }])
      assert(await b.module.settingsAccess([origin], true, true))
      assert.deepEqual(await (await restart(shared, true)).module.accessGrants(), [{ pattern, persistent: true }])
      globalThis.chrome = bridge.chrome
    }

    // Requests name single hosts only, at most ACCESS_BATCH of them; anything else is refused without a page.
    const opened = state.opened.length
    assert.equal(await bridge.module.requestAccess(['https://*.example.test']), false)
    assert.equal(await bridge.module.requestAccess(Array.from({ length: 21 }, (_, index) => `https://h${index}.test`)), false)
    assert.equal(state.opened.length, opened, 'no access page for a wildcard or an oversized request')
  } finally {
    delete globalThis.chrome
  }
  console.log('Site access bookkeeping: failed and refused cleanup kept blocked and retried, an unwritten session end kept blocked and retried, removal and new grant interrupted a running operation, a finishing request kept another one\'s session choice (also for an overlapping host), interrupted session grants ended with the session, persistent access kept, wildcard and oversized requests refused.')
}

// Observe the real caller port. A disconnect can also render a refusal in the UI.
async function newAccessCaller(url) {
  const app = await newTab(true)
  await call('Page.enable', {}, app)
  await call('Page.addScriptToEvaluateOnNewDocument', { source: `(() => {
    const connect = chrome.runtime.connect.bind(chrome.runtime)
    chrome.runtime.connect = (...args) => {
      const port = connect(...args)
      if (port.name !== ${JSON.stringify(PORT_NAME)}) return port
      const post = port.postMessage.bind(port)
      let request
      port.postMessage = message => {
        if (message.type === 'AXO_ACCESS_REQUEST') {
          request = { id: message.id, origins: message.origins, granted: null }
          window.axoObservedAccess = request
        }
        return post(message)
      }
      port.onMessage.addListener(message => {
        if (message.type === 'AXO_ACCESS_RESULT' && request && message.id === request.id) request.granted = message.granted
      })
      return port
    }
  })()` }, app)
  await call('Page.navigate', { url }, app)
  return app
}

async function denyAccess(app, page, extensionId) {
  const request = await evaluate(app, 'window.axoObservedAccess')
  assert.equal(request?.granted, null, 'the caller has an unanswered access request')
  const patterns = [...new Set(request.origins.map(originPattern))]
  const hosts = await evaluate(page.session, 'Array.from(document.querySelectorAll("#hosts li"), li => li.textContent + "/*")')
  assert(patterns.length > 0)
  assert.deepEqual(hosts.sort(), patterns.sort(), 'dialog belongs to the requested origins')
  const button = 'document.querySelector("button[data-choice=deny]")'
  await call('Runtime.enable', {}, page.session)
  await call('Runtime.addBinding', { name: 'axoTrustedDeny' }, page.session)
  await evaluate(page.session, `${button}.scrollIntoView({block:'center'});
    ${button}.addEventListener('click', event => { if (event.isTrusted) axoTrustedDeny('clicked') }, {capture:true, once:true})`)
  const point = await clickPoint(page.session, button)
  let clicked = false
  let detached = false
  const onClick = event => {
    if (event.sessionId === page.session && event.params.name === 'axoTrustedDeny' && event.params.payload === 'clicked') clicked = true
  }
  const onDetach = event => { if (event.params.sessionId === page.session) detached = true }
  protocolEvents.on('Runtime.bindingCalled', onClick)
  protocolEvents.on('Target.detachedFromTarget', onDetach)
  try {
    const input = { ...point, button: 'left', clickCount: 1 }
    await call('Input.dispatchMouseEvent', { ...input, type: 'mousePressed' }, page.session)
    // The target may close before Chrome acknowledges mouseReleased.
    const release = call('Input.dispatchMouseEvent', { ...input, type: 'mouseReleased' }, page.session)
    const result = until(async () => {
      if (!clicked || !detached) return false
      const answer = await evaluate(app, 'window.axoObservedAccess')
      assert.equal(answer.id, request.id)
      if (answer.granted === null) return false
      assert.equal(answer.granted, false, 'the caller received a denial')
      return true
    }, 'trusted denial, request window detached and matching caller response')
    await Promise.race([result, release.catch(error => {
      if (!/Session closed|Session with given id not found|Target closed/i.test(error.message)) {
        console.error('Unexpected error dispatching denial click:', error)
        process.exitCode = 1
        throw error
      }
    })])
    await result
    const worker = (await call('Target.getTargets')).targetInfos.find(t =>
      t.type === 'service_worker' && t.url.startsWith('chrome-extension://' + extensionId + '/'))
    assert(worker, 'worker for the extension that handled the denial')
    const { sessionId } = await call('Target.attachToTarget', { targetId: worker.targetId, flatten: true })
    try {
      const grants = await settle(sessionId, `Promise.all(${JSON.stringify(patterns)}.map(origin => chrome.permissions.contains({origins:[origin]})))`)
      assert(grants.every(granted => granted === false), 'none of the denied origins has a Chrome grant')
    } finally { await call('Target.detachFromTarget', { sessionId }) }
  } finally {
    protocolEvents.off('Runtime.bindingCalled', onClick)
    protocolEvents.off('Target.detachedFromTarget', onDetach)
  }
}

/** Opens the extension's access page for the pending request. */
async function accessPage(extensionId) {
  let page
  await until(async () => (page = (await call('Target.getTargets')).targetInfos
    .find(({ url }) => url.startsWith(`chrome-extension://${extensionId}/access.html#`))), 'access page')
  const { sessionId } = await call('Target.attachToTarget', { targetId: page.targetId, flatten: true })
  await until(() => evaluate(sessionId, `document.querySelector('button[data-choice]')?.disabled === false`), 'access request loaded')
  return { session: sessionId, targetId: page.targetId,
    choose: async (choice) => {
      await evaluate(sessionId, `document.querySelector('button[data-choice=${choice}]').scrollIntoView({ block: 'center' })`)
      await trustedClick(sessionId, `document.querySelector('button[data-choice=${choice}]')`)
    } }
}

async function accessPageOpen(extensionId) {
  return (await call('Target.getTargets')).targetInfos.some(({ url }) => url.startsWith(`chrome-extension://${extensionId}/access.html`))
}

/**
 * Web access in the headless run: the bridge copy has access only to 127.0.0.1 (bridgeWithAccess).
 * Other sites are reported as missing access, the access page records a refusal, and AXO offers the request.
 */
async function checkSiteAccessHeadless(app, extensionId) {
  assert.equal(manifest.host_permissions, undefined, 'no access to any website by default')
  assert.deepEqual(manifest.optional_host_permissions, ['http://*/*', 'https://*/*'])
  assert.deepEqual(manifest.permissions, ['tabs', 'scripting', 'activeTab', 'clipboardWrite', 'sidePanel', 'storage'])
  const other = `http://localhost:${new URL(fixture).port}`
  const subject = await newPage(fixture + '/access-fixture')
  await until(() => evaluate(subject, 'document.title === "Access fixture"'), 'access fixture')
  const { targetInfo: { targetId: subjectTarget } } = await call('Target.getTargetInfo', {}, subject)

  await evaluate(app, `(() => {
    const port = chrome.runtime.connect(${JSON.stringify(extensionId)}, { name: 'AXO_DATA_V2' })
    window.axoAccessTest = { port, messages: [] }
    port.onMessage.addListener((message) => window.axoAccessTest.messages.push(message))
  })()`)
  const post = (message) => evaluate(app, `window.axoAccessTest.port.postMessage(${JSON.stringify(message)})`)
  const reply = async (type, id) => {
    let found
    await until(async () => (found = await evaluate(app, `window.axoAccessTest.messages.find((message) =>
      message.type === ${JSON.stringify(type)} && message.id === ${JSON.stringify(id)})`)), `${type} ${id}`)
    return found
  }
  await until(() => evaluate(app, `window.axoAccessTest.messages.some(({ type }) => type === 'AXO_ACCESS')`), 'granted access listed')
  assert.deepEqual(await evaluate(app, `window.axoAccessTest.messages.find(({ type }) => type === 'AXO_ACCESS').grants`),
    [{ pattern: 'http://127.0.0.1/*', persistent: true }])

  // A page of another site is not opened at all; the result names the site to ask for.
  post({ type: 'AXO_METADATA', id: 41, source: { kind: 'url', url: other + '/open' } })
  assert.deepEqual((await reply('AXO_RESULT', 41)).result, { error: 'AXO nemá přístup k webu ' + new URL(other).host + '.', access: other })
  assert(!(await call('Target.getTargets')).targetInfos.some(({ url }) => url.startsWith(other)), 'no tab opened without access')

  // Images: the own site loads, another site without CORS reports the missing access.
  const tabId = await evaluate(app, `window.axoAccessTest.messages.findLast(({ type }) => type === 'AXO_TABS')
    .tabs.find(({ url }) => url.endsWith('/access-fixture')).id`)
  post({ type: 'AXO_METADATA', id: 42, source: { kind: 'tab', tabId } })
  const capture = (await reply('AXO_RESULT', 42)).result
  assert(!capture.pdfs && !JSON.stringify(capture).includes('sampleKey'), 'hosted preview receives no PDF request addresses')
  assert.deepEqual(capture.data.images.map(({ alt }) => alt), ['own', 'other'])
  post({ type: 'AXO_IMAGE', id: 43, capture: capture.imageCapture, index: 0, mode: 'metadata' })
  post({ type: 'AXO_IMAGE', id: 44, capture: capture.imageCapture, index: 1, mode: 'metadata' })
  assert.equal((await reply('AXO_IMAGE_RESULT', 43)).image.format, 'image/png')
  assert.equal((await reply('AXO_IMAGE_RESULT', 44)).access, other)

  // #74: CTA controls (read only, form text withheld), CTA links, concealed headings and a failed image.
  const profileSubject = await newPage(fixture + '/profile-fixture')
  await until(() => evaluate(profileSubject, 'document.readyState === "complete"'), 'profile fixture')
  let profileTab
  await until(async () => (profileTab = await evaluate(app, `window.axoAccessTest.messages.findLast(({ type }) => type === 'AXO_TABS')
    ?.tabs.find(({ url }) => url.endsWith('/profile-fixture'))?.id`)) !== undefined, 'profile fixture listed')
  post({ type: 'AXO_METADATA', id: 46, source: { kind: 'tab', tabId: profileTab } })
  const profile = (await reply('AXO_RESULT', 46)).result.data
  assert.deepEqual(profile.offerCards.map(c => [c.title,c.prices[0].current]),[['Tarif','200 Kč']])
  assert(!JSON.stringify(profile.offerCards).includes('PRIVATE'))
  assert.equal(profile.diagnostics.offers.omitted,1)
  await evaluate(profileSubject,`document.body.insertAdjacentHTML('beforeend',
    '<div id="tariff-a123" data-sku="PRIVATE" itemscope itemtype="https://schema.org/Product"><div class="d3-tariff__title" itemprop="name">Public</div><div class="d3-tariff__price-block"><strong itemprop="price">200 Kč</strong></div>' +
    '<form>PRIVATE<input type="hidden" value="PRIVATE"></form><script type="application/json">PRIVATE</script></div>')`)
  post({ type:'AXO_METADATA', id:49, source:{ kind:'tab',tabId:profileTab } })
  const mixed = (await reply('AXO_RESULT',49)).result.data
  assert.deepEqual(mixed.offerCards.map(c => [c.title,c.prices[0].current]),[['Public','200 Kč'],['Tarif','200 Kč']])
  assert(!JSON.stringify(mixed.offerCards).includes('PRIVATE'))
  assert.equal(mixed.offerCards[0].partial,true)
  assert.deepEqual(mixed.diagnostics.offers,{components:2,protected:2,omitted:1,microdata:1})
  await evaluate(profileSubject,`document.body.insertAdjacentHTML('beforeend',
    '<div class="d3-tariff" data-product-id="F500"><h3 class="d3-tariff__title">Internet</h3>' +
    '<div class="d3-tariff__price-block"><div><strong>500</strong><span>Kč měsíčně</span></div></div>' +
    '<div class="d3-tariff__feature__item"><span class="d3-tariff__feature__item__value">500</span>' +
    '<span class="d3-tariff__feature__item__label">Mb/s</span></div></div>')`)
  post({ type:'AXO_METADATA', id:794, source:{ kind:'tab',tabId:profileTab } })
  const fiber = (await reply('AXO_RESULT',794)).result.data.offerCards.find(c => c.productID === 'F500')
  assert.equal(fiber.prices[0].current,'500 Kč měsíčně')
  assert.deepEqual(fiber.features,[{ value:'500',label:'Mb/s',source:'page' }])
  assert.deepEqual(profile.controls.map(({ kind, name, nameSource, action, form, visible }) => ({ kind, name, nameSource, action, form, visible })), [
    { kind: 'button', name: 'Detail tarifu', nameSource: 'text', action: 'popup', form: undefined, visible: true },
    { kind: 'role-button', name: 'Rozbalit', nameSource: 'text', action: 'toggle', form: undefined, visible: true },
    { kind: 'submit', name: '', nameSource: 'withheld', action: 'submit', form: 'same-origin', visible: true },
  ])
  assert.deepEqual(profile.linkDetails.map(({ anchor, cta }) => [anchor, cta ?? false]), [['Objednat', true], ['Více informací', false]])
  assert.deepEqual(profile.headings.map(({ text, hidden, srOnly }) => [text, hidden ?? false, srOnly ?? false]),
    [['Profil', false, false], ['Skrytý', true, false], ['Jen pro čtečky', false, true]])
  assert.deepEqual(profile.images.filter(({ kind }) => kind === 'image').map(({ alt, failed, responsive }) => [alt, failed ?? false, responsive ?? false]),
    [['Rozbitý', true, false], ['Responzivní', false, true]])
  // #146: the real extension bridge preserves the card scope and independent IMG / CSS / link counts.
  await evaluate(profileSubject, `document.body.innerHTML = '<div class="d3-tariff"><h2 class="d3-tariff__title">Limit</h2>' +
    '<p class="d3-tariff__feature__item">Parametr</p>'.repeat(25) + '</div>' + '<img alt="A">'.repeat(251) +
    '<a href="/abc">Link</a>'.repeat(280) + '<div style="background-image:url(/image/a)"></div>'.repeat(251)`)
  post({ type:'AXO_METADATA', id:146, source:{ kind:'tab',tabId:profileTab } })
  const limited = (await reply('AXO_RESULT',146)).result.data
  assert.equal(limited.truncated, true)
  assert.equal(limited.offerCards[0].partial, true)
  assert.equal(limited.offerCards[0].coverage.features.total, 25)
  assert.deepEqual(['images','backgrounds','links'].map(area => {
    const { state, processed, total } = limited.diagnostics.coverage[area]
    return [state, processed, total]
  }), [['partial',250,251],['partial',250,251],['complete',280,280]])
  // The Responsive Service answers only for a selected open tab; malformed requests are ignored.
  post({ type: 'AXO_RESPONSIVE', id: 47, widths: [100] })
  post({ type: 'AXO_RESPONSIVE', id: 48, widths: [768] })
  assert.match((await reply('AXO_RESPONSIVE_ERROR', 48)).error, /vybranou kartu/)
  assert(!(await evaluate(app, `window.axoAccessTest.messages.some(({ id }) => id === 47)`)), 'invalid widths are not answered')
  await call('Target.closeTarget', { targetId: (await call('Target.getTargetInfo', {}, profileSubject)).targetInfo.targetId })

  // Site search needs access to www.o2.cz; nothing is fetched without it. Other addresses stay blocked.
  post({ type: 'AXO_SITE_FETCH', id: 45, url: 'https://www.o2.cz/robots.txt' })
  post({ type: 'AXO_SITE_FETCH', id: 46, url: other + '/open' })
  assert.deepEqual([(await reply('AXO_SITE_RESULT', 45)).kind, (await reply('AXO_SITE_RESULT', 45)).access], ['access', 'https://www.o2.cz'])
  assert.deepEqual([(await reply('AXO_SITE_RESULT', 46)).kind, (await reply('AXO_SITE_RESULT', 46)).access], ['blocked', undefined])

  // Requests: only bare origins are accepted; an existing grant needs no decision; the user can refuse or close.
  // A path, a wildcard host or more than ACCESS_BATCH sites are answered as not granted, without a page.
  post({ type: 'AXO_ACCESS_REQUEST', id: 47, origins: [other + '/path'] })
  post({ type: 'AXO_ACCESS_REQUEST', id: 51, origins: ['https://*.example.test'] })
  post({ type: 'AXO_ACCESS_REQUEST', id: 52, origins: Array.from({ length: 21 }, (_, index) => `https://h${index}.example.test`) })
  post({ type: 'AXO_ACCESS_REQUEST', id: 48, origins: ['https://127.0.0.1'.replace('https', 'http')] })
  assert.equal((await reply('AXO_ACCESS_RESULT', 48)).granted, true)
  for (const id of [47, 51, 52]) assert.equal((await reply('AXO_ACCESS_RESULT', id)).granted, false, `request ${id} refused`)
  assert(!(await accessPageOpen(extensionId)), 'no access page for a malformed or granted request')
  post({ type: 'AXO_ACCESS_REQUEST', id: 49, origins: [other] })
  const refusal = await accessPage(extensionId)
  assert.equal(await evaluate(refusal.session, 'document.querySelector("#hosts").textContent'), 'http://' + new URL(other).hostname)
  await denyAccess(app, refusal, extensionId)
  assert.equal((await reply('AXO_ACCESS_RESULT', 49)).granted, false)
  await until(async () => !(await accessPageOpen(extensionId)), 'access page closed after refusal')
  post({ type: 'AXO_ACCESS_REQUEST', id: 50, origins: [other] })
  await call('Target.closeTarget', { targetId: (await accessPage(extensionId)).targetId })
  assert.equal((await reply('AXO_ACCESS_RESULT', 50)).granted, false)
  post({ type: 'AXO_ACCESS_REVOKE', pattern: 'not a pattern' })
  await evaluate(app, 'window.axoAccessTest.port.disconnect()')

  // AXO offers the request where access is missing and lists the granted sites with their removal.
  await call('Page.bringToFront', {}, app)
  await until(() => evaluate(app, `document.querySelector('.page-control')?.dataset.bridgeVersion === '${manifest.version}'`), 'AXO connected in front')
  await evaluate(app, 'document.querySelector(".url-trigger").click()')
  await evaluate(app, `const input = document.querySelector('#manual-url')
    input.value = ${JSON.stringify(other + '/open')}; input.form.requestSubmit()`)
  await openTool(app, 'Page Inspector')
  await until(() => evaluate(app, `document.querySelector('header [data-site-access=${JSON.stringify(other)}] button')?.textContent.includes('Povolit přístup')`),
    'metadata offers access to the other site')
  await evaluate(app, 'document.querySelector(".url-trigger").click()')
  await until(() => evaluate(app, 'document.querySelector(".url-dialog")?.textContent.includes("Access fixture")'), 'access fixture in URL picker')
  await evaluate(app, `Array.from(document.querySelectorAll('.url-dialog button')).find(button => button.textContent.includes('Access fixture')).click()`)
  await openTool(app, 'Obrázky z webu')
  await until(() => evaluate(app, `Boolean(document.querySelector('[data-web-images] [data-access=${JSON.stringify(other)}]'))`),
    'images name the site without access')
  // Images from 21 sites: one request asks for the first 20; a refusal leaves the request available.
  const subjectToMany = await newPage(fixture + '/many-hosts')
  await until(() => evaluate(subjectToMany, 'document.title === "Many hosts"'), 'many hosts fixture')
  await call('Page.bringToFront', {}, app)
  await evaluate(app, 'document.querySelector(".url-trigger").click()')
  await until(() => evaluate(app, 'document.querySelector(".url-dialog")?.textContent.includes("Many hosts")'), 'many hosts in URL picker')
  await evaluate(app, `Array.from(document.querySelectorAll('.url-dialog button')).find(button => button.textContent.includes('Many hosts')).click()`)
  const manyButton = `document.querySelector('[data-web-images] [data-access] button')`
  await until(() => evaluate(app, `${manyButton}?.textContent === 'Povolit přístup k prvním 20…'`), 'batched access request offered')
  await evaluate(app, `${manyButton}.click()`)
  const batch = await accessPage(extensionId)
  assert.equal(await evaluate(batch.session, 'document.querySelectorAll("#hosts li").length'), 20)
  await denyAccess(app, batch, extensionId)
  await until(() => evaluate(app, `document.querySelector('[data-web-images] [data-access]').textContent.includes('Přístup nebyl povolen.') &&
    !${manyButton}.disabled`), 'refusal of a batch shown and the request available again')
  await call('Target.closeTarget', { targetId: (await call('Target.getTargetInfo', {}, subjectToMany)).targetInfo.targetId })

  await openTool(app, 'Hledání')
  await until(() => evaluate(app, `Boolean(document.querySelector('[aria-label="Hledání"] [data-access="https://www.o2.cz"]'))`), 'search asks for www.o2.cz')
  assert(await evaluate(app, `Array.from(document.querySelectorAll('[aria-label="Hledání"] button'))
    .find(button => button.textContent.trim() === 'Načíst URL ze sitemap').disabled`), 'collecting waits for access')
  await evaluate(app, `document.querySelector('header a[href="#/settings"]').click()`)
  await until(() => evaluate(app, `document.querySelector('[data-pattern="http://127.0.0.1/*"]')?.textContent.includes('Trvale')`), 'settings list the granted site')
  await call('Target.closeTarget', { targetId: subjectTarget })
  console.log('Site access: no default access; missing access reported for pages, cross-origin images and site search; refusal and closed request; paths, wildcard hosts and oversized requests refused; 21 sites asked for in batches; AXO offers access and lists grants.')
}

/**
 * O2 Domain Adapter and identity upgrade: real, derived and unknown identifiers of assets and
 * components (synthetic markup and IDs), and the conversion of a version 1 database.
 */
async function checkDomainIdentity(app) {
  await evaluate(app, await domainModule())
  const results = await settle(app, 'axoDomains.run()')
  results.push(...await settle(app, 'axoDomains.linkChecks()'))
  for (const [name, actual, expected] of results) assert.deepEqual(actual, expected, name)

  // A database written by AXO with schema version 1 (Dexie stores it as IndexedDB version 10).
  const domain = 'www.o2.cz'
  const v1 = (key) => JSON.stringify([domain, key])
  const page = 'https://www.o2.cz/sample'
  const seed = {
    assets: [
      { id: v1('https://www.o2.cz/osobni/-a100001'), domain, key: 'https://www.o2.cz/osobni/-a100001', type: 'image', url: 'https://www.o2.cz/osobni/-a100001', firstSeenAt: 100, lastSeenAt: 300, source: 'dom' },
      { id: v1('https://www.o2.cz/-a100001'), domain, key: 'https://www.o2.cz/-a100001', type: 'image', url: 'https://www.o2.cz/-a100001', firstSeenAt: 50, lastSeenAt: 200, source: 'dom' },
      { id: v1('https://www.o2.cz/static/logo.svg'), domain, key: 'https://www.o2.cz/static/logo.svg', type: 'image', url: 'https://www.o2.cz/static/logo.svg', firstSeenAt: 100, lastSeenAt: 100, source: 'dom' },
    ],
    occurrences: [
      { pageUrl: page, channel: 'page', assetId: v1('https://www.o2.cz/osobni/-a100001'), ordinal: 0, position: 4, domain, kind: 'image', alt: null, seenAt: 300, source: 'dom' },
      { pageUrl: page, channel: 'page', assetId: v1('https://www.o2.cz/-a100001'), ordinal: 0, position: 1, domain, kind: 'image', alt: null, seenAt: 300, source: 'dom' },
      { pageUrl: page, channel: 'variant', assetId: v1('https://www.o2.cz/-a100001'), ordinal: 0, position: 0, domain, kind: 'image', alt: null, seenAt: 200, source: 'dom' },
      { pageUrl: page, channel: 'page', assetId: v1('https://www.o2.cz/static/logo.svg'), ordinal: 0, position: 2, domain, kind: 'image', alt: null, seenAt: 300, source: 'dom' },
    ],
  }
  await settle(app, `new Promise((resolve, reject) => {
    const removal = indexedDB.deleteDatabase('axo')
    removal.onerror = () => reject(removal.error)
    removal.onsuccess = () => {
      const request = indexedDB.open('axo', 10)
      request.onupgradeneeded = () => {
        const db = request.result
        db.createObjectStore('pages', { keyPath: 'url' })
        db.createObjectStore('assets', { keyPath: 'id' }).createIndex('domain', 'domain')
        const occurrences = db.createObjectStore('occurrences', { keyPath: ['pageUrl', 'channel', 'assetId', 'ordinal'] })
        occurrences.createIndex('[pageUrl+channel]', ['pageUrl', 'channel'])
        occurrences.createIndex('assetId', 'assetId')
        db.createObjectStore('captures', { keyPath: 'pageUrl' })
        db.createObjectStore('meta', { keyPath: 'key' })
      }
      request.onsuccess = () => {
        const transaction = request.result.transaction(['assets', 'occurrences'], 'readwrite')
        const seed = ${JSON.stringify(seed)}
        for (const asset of seed.assets) transaction.objectStore('assets').put(asset)
        for (const entry of seed.occurrences) transaction.objectStore('occurrences').put(entry)
        transaction.oncomplete = () => { request.result.close(); resolve(true) }
        transaction.onerror = () => reject(transaction.error)
      }
      request.onerror = () => reject(request.error)
    }
  })`)
  await call('Page.reload', {}, app)
  await until(() => evaluate(app, 'Boolean(document.querySelector("header nav"))'), 'reloaded AXO after the version 1 database')
  let upgraded
  await until(async () => {
    upgraded = await settle(app, `new Promise((resolve) => {
      const request = indexedDB.open('axo')
      request.onsuccess = () => { const version = request.result.version; request.result.close(); resolve(version) }
      request.onerror = () => resolve(0)
    })`) >= 20 ? await readDatabase(app, 'axo', ['assets', 'occurrences']) : undefined
    return upgraded
  }, 'database upgraded to version 2')
  const real = JSON.stringify([domain, 'a100001'])
  assert.deepEqual(upgraded.assets.map(({ id, identity, identitySource, firstSeenAt, lastSeenAt }) =>
    `${id} ${identity} ${identitySource} ${firstSeenAt}-${lastSeenAt}`).sort(), [
    `${JSON.stringify([domain, 'https://www.o2.cz/static/logo.svg'])} derived url 100-100`,
    `${real} real o2:url-path 50-300`,
  ].sort())
  assert.deepEqual(upgraded.occurrences.map(({ channel, assetId, ordinal, position }) =>
    `${channel} ${assetId === real ? 'a100001' : 'logo'} #${ordinal} @${position}`).sort(), [
    'page a100001 #0 @1', 'page a100001 #1 @4', 'page logo #0 @2', 'variant a100001 #0 @0',
  ], 'every occurrence survives the merge, renumbered by position')
  console.log('O2 adapter classified real, derived and unknown asset and component identifiers; a version 1 database was upgraded without losing occurrences.')
}

/**
 * Live public O2 pages (opt-in, needs internet): how many images and components have real, derived or
 * unknown identifiers. Prints counts only.
 */
async function checkPublicIdentifiers() {
  const code = await domainModule()
  for (const path of ['/', '/osobni/oneplay', '/osobni/internet']) {
    const page = await newPage('https://www.o2.cz' + path)
    await until(() => evaluate(page, 'document.readyState === "complete" && document.images.length > 10'), `www.o2.cz${path}`)
    await delay(2000)
    await evaluate(page, code)
    const result = await evaluate(page, 'axoDomains.inspectIdentifiers(document)')
    assert.equal(result.adapter, 'o2')
    assert(result.images.real > 0, 'public O2 images carry real asset IDs')
    assert(result.components.real > 0, 'public O2 components carry real IDs')
    console.log(`www.o2.cz${path}: images ${JSON.stringify(result.images)}, components ${JSON.stringify(result.components)}`)
  }
}

/** Only the shared data layer: asset evidence from page captures and migration of the local index. */
async function checkDataOnly() {
  const { id } = await call('Extensions.loadUnpacked', { path: await bridgeWithAccess() })
  const existing = await newPage(fixture + '/open')
  await until(() => evaluate(existing, 'document.title.includes("Fixture /open")'), 'open fixture')
  const app = await newAccessCaller(appUrl)
  const click = (predicate) => evaluate(app, `Array.from(document.querySelectorAll('button')).find(b => ${predicate}).click()`)
  await until(() => evaluate(app, 'Boolean(document.querySelector("main .dashboard"))'), 'dashboard')
  await click('b.ariaLabel === "Vyberte stránku"')
  await until(() => evaluate(app, 'document.body.textContent.includes("Fixture /open")'), 'tab list')
  await click('b.textContent.includes("Fixture /open")')
  for (const path of ['/open', '/changed', '/manual']) {
    if (path !== '/open') await call('Page.navigate', { url: fixture + path }, existing)
    await until(async () => (await readDatabase(app, 'axo', ['occurrences']))?.occurrences?.some(({ pageUrl }) => pageUrl === fixture + path), 'stored ' + path)
  }
  await checkAssetEvidence(app)
  await checkOccurrenceWrites(app)
  await checkCollector(app)
  await checkSiteSearch(app, click)
  await checkExtensionFoundation(app, id)
  await checkDomainIdentity(app)
  await checkSiteAccessLifecycle()
  await checkSiteAccessHeadless(app, id)
}

/** Two real origins in the runner's disposable Chrome profile. Use the same archive, controls and
 * package as the operator; leave the legacy writer's database untouched for the rollback check. */
async function checkTransfer() {
  const zip = resolve(`AXO-Extension-v${manifest.version}.zip`)
  const unpacked = join(profile, 'installed')
  await mkdir(unpacked)
  execFileSync('unzip', ['-q', zip, '-d', unpacked])
  const installed = await call('Extensions.loadUnpacked', { path: unpacked })
  assert.equal(installed.id, bridgeId)
  const source = await newPage(appUrl + 'next/?transfer', true)
  const dest = await newPage(nativeUrl + '?transfer')
  const page = (url, title) => ({ url: 'https://example.test/' + url, title, status: 'ok', origin: 'custom' })
  // A redirect token stored by earlier versions in `finalUrl` never leaves or re-enters a database.
  const raw = 'https://example.test/a?token=synthetic15#part'
  const legacy = { ...page('a', 'ProbeLegacy'), sections: [{ heading: 'ProbeHeading', text: 'ProbeForm' }], finalUrl: raw, meta: [{ name: 'canonical', value: raw }] }
  // A current row keeps its explicitly declared pagination; only the secret parameter goes.
  const shared = { ...page('a', 'ProbeCore'), structured: ['Product\u0000ProbeToken'], finalUrl: 'https://example.test/a',
    meta: [{ name: 'canonical', value: 'https://example.test/a?page=2&opaque=synthetic15&preview=synthetic15#part' }] }
  const sharedClean = { url: shared.url, finalUrl: shared.url, origin: 'custom', status: 'pending', needsRefresh: true, meta: [{ name: 'canonical', value: 'https://example.test/a?page=2' }] }
  const oldOnly = page('b', 'removed in core'), coreOnly = page('c', 'removed in legacy')
  const old = [legacy, oldOnly]
  const state = { sitemaps: ['https://example.test/map.xml'], updatedAt: 12 }
  const button = (app, label) => evaluate(app, `[...document.querySelectorAll('button')].find(b => b.textContent === ${JSON.stringify(label)}).click()`)
  await until(() => evaluate(source, 'Boolean(document.querySelector("fieldset button"))'), 'Pages transfer')
  await button(source, 'Porovnat indexy')
  await until(() => evaluate(source, 'document.body.textContent.includes("Uložit export")'), 'empty source')
  await settle(source, `new Promise((resolve, reject) => {
    const req = indexedDB.open('axo-site-search', 1)
    req.onupgradeneeded = () => { req.result.createObjectStore('pages', {keyPath:'url'}); req.result.createObjectStore('state') }
    req.onsuccess = () => {
      const tx = req.result.transaction(['pages','state'], 'readwrite')
      for (const row of ${JSON.stringify(old)}) tx.objectStore('pages').add(row)
      tx.objectStore('state').put(${JSON.stringify(state)}, 'state')
      tx.oncomplete = () => { req.result.close(); resolve(true) }; tx.onabort = () => reject(tx.error)
    }
  })`)
  const summary = () => evaluate(source, 'document.querySelector("fieldset [aria-live]")?.textContent')
  await button(source, 'Porovnat indexy')
  await until(() => evaluate(source, 'document.body.textContent.includes("1 / 3")'), 'legacy pages and sitemap with empty core')
  assert.equal(await summary(), undefined)
  await button(source, 'Vše podle 0.1')
  assert.equal(await summary(), 'Stránky v exportu: 2 · Vyřazené stránky: 0')
  await button(source, 'Vše podle 0.2')
  assert.equal(await summary(), 'Stránky v exportu: 0 · Vyřazené stránky: 2')
  const evidence = {
    assets: [{ id: 'asset', domain: 'example.test', key: 'key', type: 'image' }],
    captures: [{ pageUrl: shared.url, replacedAt: 12 }],
    occurrences: [{ pageUrl: shared.url, assetId: 'asset', ordinal: 0, channel: 'page', alt: null }],
    pages: [shared, coreOnly], meta: [{ key: 'search.state', value: { updatedAt: 4 } }],
    // AXO Collector evidence exists only here: its title, attempt and components are not rebuilt from other tables.
    // Its components were stored before #30: an update address as the row's own ID (review of #39).
    collections: [{ url: shared.url, method: 'rendered-dom', channel: 'page', data: { title: 'only in DOM evidence', canonical: raw.replace('token=', 'opaque='),
      components: [{ kind: 'real', id: 'a77', type: 'd3-text', source: 'update-url', global: true }, { kind: 'real', id: 'a78', type: 'd3-btn', source: 'element-id', parentIndex: 0 }] },
      attempt: { at: 12, outcome: 'complete' } }],
  }
  await settle(source, `new Promise((resolve, reject) => {
    const req = indexedDB.open('axo')
    req.onsuccess = () => {
      const seed = ${JSON.stringify(evidence)}
      const tx = req.result.transaction(Object.keys(seed), 'readwrite')
      for (const [table, rows] of Object.entries(seed)) for (const row of rows) tx.objectStore(table).add(row)
      tx.oncomplete = () => { req.result.close(); resolve(true) }; tx.onabort = () => reject(tx.error)
    }
  })`)
  await evaluate(source, 'localStorage.setItem("axo.color-picker.history", \'["#abcdef"]\')')
  await button(source, 'Porovnat indexy')
  await until(() => evaluate(source, 'document.body.textContent.includes("1 / 4")'), 'differences')
  for (const [i, side] of ['core', 'core', 'legacy', 'legacy'].entries()) {
    assert(!await evaluate(source, '/synthetic15|Probe/.test(document.body.textContent)'), `difference ${i + 1} shown without the token`)
    await evaluate(source, `document.querySelectorAll('input[type=radio]')[${side === 'core' ? 1 : 0}].click()`)
    if (i < 3) await button(source, 'Další')
  }
  assert.equal(await summary(), 'Stránky v exportu: 1 · Vyřazené stránky: 2')
  await evaluate(source, 'localStorage.setItem("axo.dashboard.layout.v1", "[]")')
  await button(source, 'Uložit export')
  await until(() => evaluate(source, 'document.querySelector("[role=status]").textContent.includes("Zdroj se od porovnání změnil")'), 'late source write blocked')
  await evaluate(source, 'localStorage.removeItem("axo.dashboard.layout.v1")')
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: profile })
  await button(source, 'Uložit export')
  const file = join(profile, 'axo-transfer.json')
  await until(() => readFile(file).then(() => true, () => false), 'transfer file')
  const envelope = JSON.parse(await readFile(file, 'utf8'))
  assert(!(await readFile(file, 'utf8')).includes('synthetic15'), 'the export carries no redirect token')
  const damaged = join(profile, 'damaged.json')
  await writeFile(damaged, JSON.stringify({ ...envelope, sha256: 'wrong' }))
  async function upload(path, status) {
    const { root } = await call('DOM.getDocument', {}, dest)
    const { nodeId } = await call('DOM.querySelector', { nodeId: root.nodeId, selector: 'input[type=file]' }, dest)
    await call('DOM.setFileInputFiles', { nodeId, files: [path] }, dest)
    await until(() => evaluate(dest, `document.querySelector('[role=status]').textContent.includes(${JSON.stringify(status)})`), status)
  }
  await upload(damaged, 'poškozený')
  const unsafeIndex = JSON.parse(envelope.data)
  unsafeIndex.tables.pages[0].url += '?preview=fixture24'
  const unsafeData = JSON.stringify(unsafeIndex)
  const unsafeFile = join(profile, 'unsafe-key.json')
  await writeFile(unsafeFile, JSON.stringify({ ...envelope, sha256: createHash('sha256').update(unsafeData).digest('hex'), data: unsafeData }))
  await upload(unsafeFile, 'nepovolenými parametry')
  assert(!await evaluate(dest, 'document.body.textContent.includes("fixture24")'))
  // An archive from AXO 0.2 (axo-transfer-1, five tables) still imports, with empty Collector evidence.
  assert.equal(envelope.format, 'axo-transfer-3')
  assert(!/Probe/.test(envelope.data))
  const { tables: { collections: _evidence, ...v1Tables }, ...v1Rest } = JSON.parse(envelope.data)
  // An old archive may still hold the token; it is removed on import, after the checksum check.
  v1Tables.pages = v1Tables.pages.map((row) => row.url === shared.url ? { ...row, protection: 1, status: 'ok', sections: [{heading:'ProbeLegacy', text:'ProbeToken'}], finalUrl: raw } : row)
  const v1Data = JSON.stringify({ tables: v1Tables, ...v1Rest })
  const v1File = join(profile, 'axo-transfer-v1.json')
  await writeFile(v1File, JSON.stringify({ format: 'axo-transfer-1', sha256: createHash('sha256').update(v1Data).digest('hex'), data: v1Data }))
  await upload(v1File, 'Přenos ověřen')
  assert.deepEqual(await readDatabase(dest, 'axo', ['pages', 'collections']), { pages: [sharedClean], collections: [] }, 'old archive imported without the token')
  // Back to a clean target for the current archive.
  const cleanTarget = () => settle(dest, `new Promise((resolve, reject) => {
    localStorage.clear()
    const request = indexedDB.deleteDatabase('axo')
    request.onsuccess = () => resolve(true); request.onerror = request.onblocked = () => reject(new Error('target not reset'))
  })`)
  await cleanTarget()
  await call('Page.reload', {}, dest)
  await until(() => evaluate(dest, 'Boolean(document.querySelector("input[type=file]")) && !document.body.textContent.includes("Přenos ověřen")'), 'clean transfer target')
  const coverageFile = join(profile,'coverage.json')
  const coverage = await checkCoverage()
  await writeFile(coverageFile,coverage)
  await upload(coverageFile,'Přenos ověřen')
  const tables = JSON.parse(JSON.parse(coverage).data).tables
  assert.deepEqual(await readDatabase(dest,'axo',['collections','occurrences']),
    { collections:tables.collections, occurrences:tables.occurrences },'native transfer of both collection scopes and occurrences')
  await cleanTarget()
  // A checksum-valid older v2 file can also contain an unfiltered DOM canonical.
  const legacySnapshot = JSON.parse(envelope.data)
  const cleanCollections = structuredClone(legacySnapshot.tables.collections)
  assert.equal(cleanCollections[0].data.canonical, shared.url)
  Object.assign(legacySnapshot.tables.collections[0].data, { canonical: raw.replace('token=', 'preview='),
    protection: 1, title: 'ProbeLegacy', alts: ['ProbeAlt'], structured: ['{"token":"ProbeToken"}'] })
  Object.assign(legacySnapshot.tables.occurrences[0], { protection: 1, alt: 'ProbeOccurrence' })
  Object.assign(legacySnapshot.tables.pages[0], { protection: 1, status: 'ok', layout: 'ProbeMenu' })
  // The export reads the stored update address as a reference, keeping the row, its relevance and relations.
  const referenceRows = [{ kind: 'unknown', type: 'd3-text', source: 'none', reference: 'a77', global: true },
    { kind: 'real', id: 'a78', type: 'd3-btn', source: 'element-id', parentIndex: 0 }]
  assert.deepEqual(cleanCollections[0].data.components, referenceRows, 'export reads a stored update address as a reference')
  // An archive written before #30 still holds it as the row's own ID; the native import reads it the same way.
  legacySnapshot.tables.collections[0].data.components = evidence.collections[0].data.components
  const data = JSON.stringify(legacySnapshot)
  const legacyFile = join(profile, 'legacy-collection.json')
  await writeFile(legacyFile, JSON.stringify({ ...envelope, format: 'axo-transfer-2', sha256: createHash('sha256').update(data).digest('hex'), data }))
  await evaluate(dest, `Storage.prototype.setItem = () => { throw new Error('test interruption') }`)
  await upload(legacyFile, 'test interruption')
  assert(!JSON.stringify(await readDatabase(dest, 'axo', Object.keys(evidence))).includes('Probe'), 'interrupted import already protected')
  assert((await readDatabase(dest, 'axo', ['meta'])).meta.some(row => row.key === 'transfer.pending-preferences'))
  await call('Page.navigate', { url: nativeUrl }, dest)
  await until(() => evaluate(dest, 'Boolean(document.querySelector("header nav"))'), 'preferences recovered before native app mounted')

  const expected = { ...evidence, collections: cleanCollections, pages: [sharedClean], meta: [{ key: 'search.state', value: state }] }
  assert.deepEqual(await readDatabase(dest, 'axo', Object.keys(expected)), expected)
  assert.equal(await evaluate(dest, 'localStorage.getItem("axo.color-picker.history")'), '["#abcdef"]')
  await call('Page.navigate', { url: nativeUrl + '?transfer' }, dest)
  await until(() => evaluate(dest, 'Boolean(document.querySelector("input[type=file]"))'), 'returned to transfer')
  await upload(file, 'Přenos ověřen')
  // An unrelated target write must survive a retry.
  await settle(dest, `new Promise(resolve => {
    const req = indexedDB.open('axo'); req.onsuccess = () => {
      const tx = req.result.transaction('pages', 'readwrite')
      tx.objectStore('pages').add(${JSON.stringify(coreOnly)})
      tx.oncomplete = () => { req.result.close(); resolve(true) }
    }
  })`)
  await upload(file, 'jiná data')
  assert.deepEqual((await readDatabase(dest, 'axo', ['pages'])).pages, [sharedClean, coreOnly])
  await call('Target.closeTarget', { targetId: (await call('Target.getTargetInfo', {}, dest)).targetInfo.targetId })
  // Unpacked update in-place, same manifest key and directory, new version and changed app payload.
  const nextVersion = manifest.version.replace(/\d+$/, patch => String(Number(patch) + 1))
  await writeFile(join(unpacked, 'manifest.json'), JSON.stringify({ ...manifest, version: nextVersion }))
  const index = join(unpacked, 'app/index.html')
  await writeFile(index, (await readFile(index, 'utf8')).replace('<title>AXO</title>', '<title>AXO update fixture</title>'))
  assert.equal((await call('Extensions.loadUnpacked', { path: unpacked })).id, bridgeId)
  const updated = await newPage(nativeUrl)
  await until(() => evaluate(updated, `document.title === 'AXO update fixture' && document.querySelector('.page-control')?.dataset.bridgeVersion === '${nextVersion}'`), 'updated packaged app')
  assert.deepEqual(await readDatabase(updated, 'axo', Object.keys(expected)), { ...expected, pages: [sharedClean, coreOnly] })
  assert.equal(await evaluate(updated, 'localStorage.getItem("axo.color-picker.history")'), '["#abcdef"]')
  await call('Page.reload', {}, source)
  await until(() => evaluate(source, 'Boolean(document.querySelector("fieldset button"))'), 'reopened source')
  assert.deepEqual(await readDatabase(source, 'axo-site-search', ['pages', 'state']), { pages: old, state: [state] })
  assert.deepEqual(await readDatabase(source, 'axo', Object.keys(evidence)), evidence)
  assert.equal(await evaluate(source, 'localStorage.getItem("axo.color-picker.history")'), '["#abcdef"]')
  // Resume the old writer using its actual version and store key paths after the acceptance window.
  await settle(source, `new Promise((resolve, reject) => {
    const req = indexedDB.open('axo-site-search', 1)
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const tx = req.result.transaction('pages', 'readwrite')
      tx.objectStore('pages').put(${JSON.stringify(coreOnly)})
      tx.oncomplete = () => { req.result.close(); resolve(true) }; tx.onabort = () => reject(tx.error)
    }
  })`)
  assert.deepEqual((await readDatabase(source, 'axo-site-search', ['pages'])).pages, [...old, coreOnly])
  await checkCollectorPrivacy(unpacked)
  console.log('Verified Pages export, both deletion decisions, edit and sitemap choices, exact native data, preferences, retry, conflict refusal, update and rollback source.')
}

/** #114: independent tab without a Side Panel, actual packaged worker and native Inspector. */
async function checkUniversalXray(app, panelView) {
  const url = 'https://www.o2.cz/xray-fixture?independent'
  const target = await newPage('about:blank')
  xrayFixtureSession = target
  await call('Fetch.enable', {patterns:[{urlPattern:'*'}]}, target)
  await call('Page.navigate', {url}, target)
  await call('Page.bringToFront',{},target)
  await until(() => evaluate(target, "document.title === 'X-Ray fixture' && document.readyState === 'complete'"), 'independent fixture')
  await evaluate(target, `document.body.insertAdjacentHTML('beforeend',
    '<a href="/unused?token=SECRET#part"><img src="/-a4321" alt="Linked"></a>' +
    '<a class="btn" href="/unused?token=SECRET#part" data-tracking-button-id="cta-42">Duplicate</a>')`)
  await until(() => evaluate(target, "document.querySelector('[alt=Linked]').naturalWidth > 0"), 'linked asset loaded')
  const tab = await settle(app, `chrome.tabs.query({}).then(ts => ts.find(t=>t.url===${JSON.stringify(url)}))`)
  const host = '[aria-label="AXO X-Ray"][popover]'
  const inside = expr => settle(app, `chrome.scripting.executeScript({target:{tabId:${tab.id}},func:()=>{
    const host = document.querySelector('${host}')
    if (!host) return false
    const frame = chrome.dom.openOrClosedShadowRoot(host).querySelector('iframe')
    const root = chrome.dom.openOrClosedShadowRoot(frame.contentDocument.body)
    return ${expr}
  }}).then(r=>r[0].result)`)
  const launch = async (layer, address = url) => {
    const message = { type:'AXO_XRAY_LAUNCH', id:tab.id, windowId:tab.windowId, url:address, layer }
    assert(await settle(app,`chrome.runtime.sendMessage(${JSON.stringify(message)})`))
    assert(await inside("!!root.querySelector('.mode')?.getClientRects().length"),'launch requires a visible toolbar')
    await until(() => inside("!!root.querySelector('.mode').textContent"),'standalone overlay')
    assert(!await evaluate(app, `Boolean(${panelView})`), 'X-Ray never opens a panel')
  }
  const input = async (selector, over, hover = false) => {
    const point = `(el=>{const r=el.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})`
    const xy = over ? await inside(`${point}(root.querySelector('${selector}'))`) : await evaluate(target,`${point}(document.querySelector('${selector}'))`)
    for (const type of hover ? ['mouseMoved'] : ['mouseMoved','mousePressed','mouseReleased']) {
      await call('Input.dispatchMouseEvent',{type,...xy,button:type==='mouseMoved'?'none':'left',clickCount:type==='mouseMoved'?0:1},target)
    }
  }
  const tip = () => inside("root.querySelector('.tip:not([hidden])')?.textContent || ''")
  await launch('Images')
  await evaluate(target,"history.replaceState({},'',location.href);history.pushState({},'',location.href)")
  assert.equal(await inside("root.querySelector('.mode').textContent"),'Obrázky','explicit layer respected')
  await input('[alt=Second]')
  await until(async () => (await tip()).includes('Odepnout'), 'standalone image pinned')
  assert.deepEqual(await inside("Array.from(root.querySelectorAll('.fact small'), el=>el.textContent)"),
    ['ID assetu','ALT','Rozměry','Formát'], 'separate dimensions and format')
  await input('.close',true)
  await until(async () => !await evaluate(target,`!!document.querySelector('${host}')`),'restore after toolbar close')
  await launch()
  await input('[alt=Linked]',false,true)
  await until(async () => (await tip()).includes('Obrázek s odkazem'), 'universal hover')
  assert.equal(await inside("root.querySelectorAll('.box:not([hidden])').length"),1)
  await input('[alt=Linked]')
  await until(async () => (await tip()).includes('Odepnout'), 'pin without navigation')
  assert.equal(await evaluate(target,'location.href'), url)
  assert((await tip()).includes('a4321') && (await tip()).includes('https://www.o2.cz/unused?…#part') && !(await tip()).includes('SECRET'))
  assert.equal(await inside("root.querySelectorAll('.fact button:not([hidden])').length"),2)
  await input('.fact:last-child button',true)
  await until(() => inside("root.querySelector('.fact:last-child button').title === 'Zkopírováno'"), 'safe clipboard write')
  await input('footer .unpin',true)
  await until(async () => !await tip(), 'unpin')
  await input('a.btn')
  await until(async () => (await tip()).includes('cta-42') && (await tip()).includes('Odepnout'), 'CTA tracking ID')
  assert(!(await tip()).includes('CMS ID'))
  await evaluate(target, "document.querySelector('a.btn').href='/unused?token=DIFFERENT#part'")
  await until(async () => !await tip(), 'masked identity change clears pin')
  await input('a.btn')
  await until(async () => (await tip()).includes('Odepnout'), 'pin repeated destination')
  const open = async section => {
    await input('.detail',true)
    let view
    const prefix = nativeUrl + '#/inspector?tab=' + tab.id + '&detail=' + section + '&item=xray'
    await until(async () => (view = (await call('Target.getTargets')).targetInfos.find(t=>t.url.startsWith(prefix))), 'Detail opens on its own source tab')
    const {sessionId} = await call('Target.attachToTarget',{targetId:view.targetId,flatten:true})
    return { sessionId, close: () => call('Target.closeTarget',{targetId:view.targetId}) }
  }
  const link = await open('Links')
  await until(() => evaluate(link.sessionId,`!!document.querySelector('[data-item="link:2"][data-linked] button[aria-expanded=true][aria-label^="HTML důkaz"]')`), 'exact duplicate selected in Inspector')
  assert.equal(await settle(link.sessionId,'navigator.clipboard.readText()'),'https://www.o2.cz/unused?…#part')
  assert(!await evaluate(target,`!!document.querySelector('${host}')`),'switch to Inspector ends X-Ray')
  await link.close()

  await launch()
  await input('[alt=Linked]')
  await until(async () => (await tip()).includes('Odepnout'), 'repeated image pinned')
  const image = await open('Images')
  await until(() => evaluate(image.sessionId,`(() => {
    const linked = document.querySelector('[data-item="image:4"][data-linked]')
    return linked?.getClientRects().length && linked.textContent.includes('Linked') &&
      linked.closest('[data-image-detail]')?.querySelector('dl')?.textContent.includes('Linked')
  })()`), 'the exact repeated image is visible in the selected gallery detail and occurrence list')
  await image.close()

  await launch()
  await input('h2')
  await until(async () => (await tip()).includes('Odepnout'), 'heading pinned')
  // Replace it during the switch, before Inspector can request its capture.
  await evaluate(target,`document.addEventListener('visibilitychange', () => {
    const h = document.querySelector('h2')
    h.replaceWith(h.cloneNode(true))
  }, {once:true})`)
  const changed = await open('Headings')
  await until(() => evaluate(changed.sessionId,`document.body.textContent.includes('Přesný výskyt z X-Ray se nepodařilo ověřit') &&
    !!document.querySelector('[data-inspector-section="Headings"] [data-heading-index]')`),'replacement explains section-only fallback')
  assert(!await evaluate(changed.sessionId,"!!document.querySelector('[data-linked]')"))
  await changed.close()
  // The answer has layout even while clipped. Never operate nested actions or generic ARIA controls.
  await evaluate(target, `(() => {
    document.body.insertAdjacentHTML('beforeend', '<div class="d3-faq">' +
      '<div class="d3-faq__question"><span id="question">Odpověď se samostatným odkazem</span><button id="buy">Koupit</button></div>' +
      '<div class="d3-faq__answer" style="overflow:hidden;height:0"><a href="https://example.org/' +
      'abc'.repeat(240) + '?token=SECRET#part">Aktivace</a></div>' +
      '<div class="d3-faq__question" id="empty">Bez odkazu</div><div class="d3-faq__answer" hidden>Text</div>' +
      '<div class="d3-faq__question" id="multi">Více odkazů</div><div class="d3-faq__answer" hidden>' +
      '<a href="/first">První</a> | <a id="second" href="https://example.org/next">Druhý</a></div>' +
      '<div class="d3-faq__question" id="late">Pozdější obsah</div><div class="d3-faq__answer" hidden></div></div>' +
      '<button id="other" aria-expanded="false" aria-controls="panel">Akce</button><div id="panel"></div>')
    for (const q of document.querySelectorAll('#empty,#multi,#late')) {
      const panel = q.nextElementSibling
      q.onclick = () => {
        panel.hidden = !panel.hidden
        if (q.id === 'late' && !panel.firstChild) setTimeout(() => {
          panel.innerHTML = '<a href="https://example.org/later">Doplněno</a>'
        }, 120)
      }
    }
    window.actions = 0
    for (const button of document.querySelectorAll('#buy,#other')) button.onclick = () => window.actions++
    const answer = document.querySelector('.d3-faq__answer')
    document.querySelector('.d3-faq__question').onclick = () => { answer.style.height = answer.clientHeight ? '0px' : '46px' }
  })()`)
  await launch('Links')
  const external = () => inside("[...root.querySelectorAll('.box:not([hidden]) span')].some(s=>s.textContent==='Externí')")
  const counts = () => inside("[...root.querySelectorAll('.faq-count:not([hidden])')].map(b=>b.textContent).join('|')")
  await until(async () => await counts() === '1 odkaz|2 odkazy', 'only answers with confirmed links are counted')
  assert(await inside(`(() => {
    const b = root.querySelector('.faq-count').getBoundingClientRect()
    return b.width > 0 && ['question','buy'].every(id => {
      const r = document.getElementById(id).getBoundingClientRect()
      return b.right <= r.left || b.left >= r.right || b.bottom <= r.top || b.top >= r.bottom
    })
  })()`), 'count leaves question text and controls clear')
  await input('#buy')
  await input('#other')
  assert.equal(await evaluate(target,'window.actions'),0)
  assert(!await external(), 'clipped link has no badge')
  await input('#question')
  await until(async () => await external() && await counts() === '2 odkazy','expanded link replaces its count')
  await input('.d3-faq__answer a')
  await until(async () => (await tip()).includes('Odepnout'), 'expanded answer link pinned')
  assert.equal(await inside("root.querySelector('.fact span').textContent"), 'https://example.org/' + 'abc'.repeat(240) + '?…#part')
  assert(await inside("!!root.querySelector('.expand:not([hidden])')"))
  assert.equal(await evaluate(target,'location.href'), url)
  await input('footer .unpin',true)
  await input('#question')
  await until(async () => !await external() && await counts() === '1 odkaz|2 odkazy', 'collapse restores count without an external badge')
  await input('#multi')
  await until(async () => await external() && await counts() === '1 odkaz', 'other answers keep independent counts')
  await input('#second')
  await until(async () => (await tip()).includes('Odepnout') && (await tip()).includes('https://example.org/next'), 'pin second link')
  assert.equal(await evaluate(target,'location.href'), url)
  await input('footer .unpin',true)
  await input('#multi')
  await until(async () => !await external() && await counts() === '1 odkaz|2 odkazy', 'multi-link count restored')
  await input('#late')
  await until(async () => await external() && await counts() === '1 odkaz|2 odkazy', 'late insertion marked only when present')
  await input('#late')
  await until(async () => !await external() && await counts() === '1 odkaz|2 odkazy|1 odkaz', 'late link counted after collapse')
  console.log('Verified FAQ counts, safe layout, independent answers, late content and pinning without navigation.')
  await input('.close',true)
  await until(async () => !await evaluate(target,`!!document.querySelector('${host}')`),'close before O₂ FAQ')

  // #114: two independently controlled nested answers. Only the mobile instructions contain a real link.
  const mobile = '#pridat-hbo-max', web = '#x-a461299'
  const base = 'https://www.o2.cz' + faqPath
  const state = async (first, second, fragment) => {
    await until(async () => await evaluate(target,`[...document.querySelectorAll('.d3-faq__question__content')]
      .map(e=>e.getAttribute('aria-hidden')).join() === '${!first},${!second}'`) &&
      await counts() === (first ? '' : '1 odkaz') && await external() === first, 'O₂ FAQ state ' + [first,second])
    await until(async () => await evaluate(target,'location.href') === base + fragment, 'O₂ FAQ fragment ' + fragment)
    assert(await inside("root.querySelector('.bar').getClientRects().length > 0 && root.querySelector('.mode').textContent === 'Odkazy'"))
    if (!first) assert(await inside(`(() => {
      const badge = root.querySelector('.faq-count:not([hidden])').getBoundingClientRect()
      const header = document.querySelector('${mobile} .d3-faq__question__inner')
      const row = header.getBoundingClientRect()
      const text = document.createRange()
      text.selectNodeContents(header.querySelector('h3'))
      return badge.top >= row.top && badge.bottom <= row.bottom &&
        [...text.getClientRects(),header.querySelector('.d3-btn').getBoundingClientRect()].every(r =>
          r.left >= badge.right || r.right <= badge.left || r.top >= badge.bottom || r.bottom <= badge.top)
    })()`), 'count belongs to mobile question and overlaps neither text nor arrow')
  }
  for (const hash of ['', mobile]) {
    const address = base + hash
    await call('Page.navigate',{url:address},target)
    await until(() => settle(app,`chrome.tabs.get(${tab.id}).then(t=>t.status==='complete' && t.url===${JSON.stringify(address)})`), 'fresh O₂ FAQ navigation')
    if (!hash) {
      // #135: use the real controls, shared selected tab and worker, on the intercepted HBO FAQ.
      const previous = await evaluate(app,'location.hash')
      for (const route of ['inspector?tab=' + tab.id, 'xray', 'dashboard']) {
        await call('Page.bringToFront',{},app)
        await evaluate(app, `location.hash='#/${route}'`)
        const screen = route === 'dashboard' ? '[data-id=xray]' : route === 'xray' ? '[aria-label="X-Ray"]' : '[aria-label="Page Inspector"]'
        const start = `[...document.querySelectorAll('${screen} button')].find(b=>b.textContent==='Spustit X-Ray'&&!b.disabled&&b.getClientRects().length)`
        await until(() => evaluate(app,`!!(${start}) && document.querySelector('.url-trigger')?.title.includes('${faqPath}')`),route+' HBO target')
        await evaluate(app,`(${start}).click()`)
        await until(() => settle(app,`chrome.runtime.sendMessage({type:'AXO_XRAY_STATUS',id:${tab.id}}).then(Boolean)`),route+' mounted')
        assert(await inside("!!root.querySelector('.mode').getClientRects().length"),route+' toolbar')
        for (const type of ['keyDown','keyUp']) await call('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27},target)
        await until(async () => !await evaluate(target,`!!document.querySelector('${host}')`),route+' Escape')
      }
      await evaluate(app,`location.hash=${JSON.stringify(previous)}`)
    }
    await launch('Links',address)
    await state(Boolean(hash),false,hash)
    if (!hash) {
      await input(mobile+' h3')
      await state(true,false,mobile)
    }
    await input(mobile+' h3')
    await state(false,false,mobile)
    await input(mobile+' svg')
    await state(true,false,mobile)
    await input(web+' svg')
    await state(true,true,web)
    await input(mobile+' h3')
    await state(false,true,web)
    await input(mobile+' svg')
    await state(true,true,mobile)
    await delay(250) // Let history events and the debounced Collector refresh finish.
    await input(web+' strong')
    await input(mobile+' img')
    await state(true,true,mobile)
    await input(mobile+' a strong')
    await until(async () => (await tip()).includes('Odepnout') && (await tip()).includes('https://moje.o2.cz/dl/sluzby'), 'pin actual Moje O₂ link via strong')
    assert.equal(await evaluate(target,'window.answerClicks'),0,'no original link, lightbox or text click')
    await input('.fact button:not(.expand)',true)
    await until(() => inside("root.querySelector('.fact button').title === 'Zkopírováno'"), 'copy FAQ link')
    await call('Page.bringToFront',{},app)
    await until(() => evaluate(app,'document.hasFocus()'),'AXO clipboard reader focused')
    assert.equal(await settle(app,'navigator.clipboard.readText()'),'https://moje.o2.cz/dl/sluzby')
    assert(await settle(app,`chrome.runtime.sendMessage({type:'AXO_XRAY_RETURN',id:${tab.id}})`),'resume at the updated FAQ URL')
    await until(() => evaluate(target,'!document.hidden'),'return to FAQ')
    await state(true,true,mobile)
    await input('footer .unpin',true)
    await input(web+' h3')
    await state(true,false,mobile)
    await input(mobile+' h3')
    await state(false,false,mobile)
    await input(web+' h3')
    await state(false,true,web)
    await input(web+' svg')
    await state(false,false,web)
    await input(web+' h3')
    await state(false,true,web)
    // Even a valid FAQ ID is not a reason to follow an unrelated history entry.
    if (!hash) await evaluate(target, `history.pushState(null,'','${mobile}')`)
    else {
      // Correct question and ID, but a different query during the click itself.
      await evaluate(target, `document.querySelector('${mobile} .d3-faq__question__inner').onclick =
        () => history.pushState(null,'','?changed=1${mobile}')`)
      await input(mobile+' h3')
    }
    await until(async () => !await evaluate(target,`!!document.querySelector('${host}')`),'unrequested navigation ends X-Ray')
    if (!hash) {
      // Ensure the next navigation loads a new document with the fragment already present.
      await call('Page.navigate',{url:'about:blank'},target)
      await until(() => evaluate(target,"location.href === 'about:blank'"),'between FAQ entries')
    }
  }
  // Same HBO document and host permission as the three application controls, with a real shortcut and Side Panel.
  await call('Page.navigate',{url:base},target)
  await call('Page.bringToFront',{},target)
  await until(() => settle(app,`chrome.tabs.get(${tab.id}).then(t=>t.active && t.status==='complete' && t.url===${JSON.stringify(base)})`),'active HBO tab')
  execFileSync('xdotool',['key','alt+shift+x'])
  const mounted = () => settle(app,`chrome.runtime.sendMessage({type:'AXO_XRAY_STATUS',id:${tab.id}}).then(Boolean)`)
  await until(mounted,'HBO shortcut mounted')
  await input('.close',true)
  await until(async () => !await mounted(),'shortcut stopped')
  execFileSync('xdotool',['key','alt+shift+p'])
  const panelStart = `[...(${panelView}?.document.querySelectorAll('button') ?? [])].find(b=>b.textContent==='Spustit X-Ray'&&!b.disabled)`
  await until(() => evaluate(app,`!!(${panelStart})`),'HBO panel launcher')
  await evaluate(app,`(${panelStart}).click()`)
  await until(mounted,'HBO Side Panel mounted')
  assert(await inside("!!root.querySelector('.mode').getClientRects().length"))
  await input('.close',true)
  await until(async () => !await mounted(),'panel stopped')
  console.log('Verified HBO FAQ fixture from Inspector, X-Ray, Dashboard, keyboard shortcut and Side Panel.')
  console.log('Verified nested O₂ FAQ hash changes, repeated/alternate openings, Links toolbar, pin, copy, resume and unrelated navigation.')
  await settle(app,`chrome.tabs.remove(${tab.id})`)
  console.log('Verified standalone X-Ray, universal pin, masked copy, changed target and exact live Inspector occurrence.')
}

async function checkXray(app, panelView) {
  const url = 'https://www.o2.cz/xray-fixture?q=one'
  await bindShortcut('start-xray', 'Alt+Shift+X')
  const target = await newPage('about:blank')
  xrayFixtureSession = target
  await call('Fetch.enable', {patterns:[{urlPattern:'*'}]}, target)
  await call('Page.navigate', {url}, target)
  const panel = expr => evaluate(app, `${panelView}.document.${expr}`)
  const panelText = () => panel('body.textContent')
  const panelButton = label => evaluate(app, `[...${panelView}.document.querySelectorAll('button')].find(b=>b.textContent===${JSON.stringify(label)}).click()`)
  await call('Page.bringToFront', {}, target)
  // The command handler reads the active tab URL, and xdotool sends the key to the focused window.
  await until(() => settle(app, `chrome.tabs.query({active:true,currentWindow:true})
    .then(([tab]) => tab?.url === ${JSON.stringify(url)})`), 'X-Ray fixture is the active web tab')
  await until(() => {
    try { execFileSync('xdotool', ['search', '--onlyvisible', '--name', '^X-Ray fixture', 'windowfocus']); return true }
    catch { return false }
  }, 'Chrome window shows the X-Ray fixture')
  execFileSync('xdotool', ['key', 'alt+shift+p'])
  await until(async () => {
    const text = await evaluate(app, `${panelView}?.document.body?.textContent ?? ''`)
    return text.includes('/xray-fixture') && text.includes('Povolit přístup')
  }, 'fixture requires permission')
  await panel('querySelector("[data-access] button").click()')
  await (await accessPage(bridgeId)).choose('session')
  await answerChromeDialog(true)
  await until(async () => (await panelText()).includes('Spustit X-Ray'), 'X-Ray permission granted')
  await panelButton('Obnovit z karty')
  await until(() => panel(`querySelector('article details:last-child summary')?.textContent === 'Assety 3'`),
    'panel counts two image identities and one real component, excluding repeated occurrences and the page ID')
  const id = await settle(app, `chrome.tabs.query({}).then(ts => ts.find(t=>t.url===${JSON.stringify(url)}).id)`)
  const host = '[aria-label="AXO X-Ray"][popover]'
  const shown = () => evaluate(target, `Boolean(document.querySelector('${host}:popover-open'))`)
  const inOverlay = expr => settle(app, `chrome.scripting.executeScript({target:{tabId:${id}},func:()=>{
    const shell=chrome.dom.openOrClosedShadowRoot(document.querySelector('${host}'))
    const root=chrome.dom.openOrClosedShadowRoot(shell.querySelector('iframe').contentDocument.body)
    return ${expr}
  }}).then(r=>r[0].result)`)
  const names = { Universal:'Univerzální', Assets:'Assety', Components:'Komponenty', Headings:'Nadpisy', Links:'Odkazy', Images:'Obrázky' }
  const layer = async name => {
    await inOverlay(`root.querySelector('[data-layer="${name}"]').click()`)
    await until(async () => (await panelText()).includes('Vrstva · ' + names[name]), 'panel layer ' + name)
  }
  const start = async () => {
    // Removing the page overlay precedes the asynchronous port disconnect
    // and the panel render, especially after a rejected history change.
    await until(() => evaluate(app, `[...(${panelView}?.document.querySelectorAll('button') ?? [])]
      .some(b=>b.textContent==='Spustit X-Ray' && !b.disabled)`), 'X-Ray panel ready to start')
    await panelButton('Spustit X-Ray')
    try { await until(shown, 'X-Ray overlay opened') }
    catch (e) { throw new Error(e.message + ' · ' + await panelText()) }
    await until(async () => (await panelText()).includes('Vrstva · Univerzální'), 'default universal mode')
    await layer('Assets')
  }
  const clickAt = async selector => {
    const {x,y} = await evaluate(target, `(()=>{const r=document.querySelector('${selector}').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)
    for (const type of ['mouseMoved','mousePressed','mouseReleased']) await call('Input.dispatchMouseEvent',
      {type,x,y,button:type==='mouseMoved'?'none':'left',clickCount:type==='mouseMoved'?0:1},target)
  }
  const tables = ['collections','assets','occurrences','captures']
  await evaluate(target,"window.fixtureClicks=0;document.querySelector('h2').addEventListener('click',()=>window.fixtureClicks++)")
  const prior = await readDatabase(app, 'axo', tables)
  await evaluate(target, `window.pageEvents = [];
    for (const type of ['pointermove','pointerdown','pointerup','mousemove','mousedown','mouseup','click','keydown','keyup','wheel'])
      window.addEventListener(type, () => window.pageEvents.push(type), true);
    document.body.insertAdjacentHTML('beforeend','<div id="counter">3</div><div style="height:6000px"></div><img loading="lazy" src="/-a8123" alt="Lazy">')`)
  await start()
  await until(async () => (await panelText()).includes('Částečná data'), 'unloaded lazy identity is partial')
  assert.equal(await inOverlay("root.querySelectorAll('.box').length"), 4, 'pending lazy image has no invented asset; the real module ID is an asset')
  // #30: a component's own real CMS ID is an asset, never one of the image's; derived d3-card stays out of Assets.
  await clickAt('h2')
  await until(async () => { const t = await panelText(); return t.includes('a1234') && t.includes('Druh · komponenta d3-banner') && t.includes('Výskyt · 1') && !t.includes('d3-card') }, 'real component ID selectable in Assets')
  await clickAt('img[alt=Second]')
  // Numbered over the complete evidence like stored occurrences: the hidden menu holds the first use (#32).
  await until(async () => (await panelText()).includes('Výskyt · 3') && (await panelText()).includes('a4321'), 'second asset occurrence locked')
  // Give the real docked document keyboard focus before exercising Chrome's clipboard.
  const panelFocus = await evaluate(target,'({x:screenX+outerWidth-32,y:screenY+outerHeight-48})')
  execFileSync('xdotool',['mousemove',String(panelFocus.x),String(panelFocus.y),'click','1'])
  await panelButton('Kopírovat hodnotu')
  await until(async () => (await panelText()).includes('Zkopírováno.'),'panel copies selected asset identity')
  const secondWindow = await settle(app, "chrome.windows.create({url:'about:blank',focused:false}).then(w=>w.id)")
  try {
    await settle(app,`chrome.tabs.create({windowId:${secondWindow},url:'about:blank',active:true})`)
    assert(await shown() && (await panelText()).includes('Výskyt · 3'), 'unrelated window preserves selection')
  } finally { await settle(app,`chrome.windows.remove(${secondWindow})`) }
  await layer('Components')
  assert.equal(await inOverlay("root.querySelectorAll('.box').length"), 3)
  for (const expected of [['real'], ['derived', 'Odvozeno AXO, není CMS ID', 'Nejbližší CMS ID · a1234', 'Tracking ID · a5555 (analytika, není CMS ID)'], ['unknown', 'CMS ID nedostupné']]) {
    await inOverlay(`root.querySelector('[aria-label="Další výskyt"]').click()`)
    await until(async () => { const t = await panelText(); return expected.every(part => t.includes(part)) }, 'component identity ' + expected[0])
  }
  await layer('Headings')
  await clickAt('h2')
  await until(async () => (await panelText()).includes('Fixture heading'), 'heading detail')
  await until(() => inOverlay(`(() => {
    const title = document.querySelector('h2').getBoundingClientRect()
    const badge = root.querySelector('.box.active span')?.getBoundingClientRect()
    return !!badge && badge.width > 0 && (badge.right <= title.left || badge.bottom <= title.top || badge.top >= title.bottom)
  })()`), 'the H2 label leaves the selected heading readable')
  await inspectorFrame('06-xray-panel')
  const openPanelEvidence = () => panel(`querySelector('[aria-label="X-Ray"] details').open = true`)
  assert(!(await panelText()).includes('<h2>Fixture heading'), 'panel does not preload HTML')
  await openPanelEvidence()
  await until(async () => (await panelText()).includes('<h2>Fixture heading</h2>'), 'real heading evidence in X-Ray panel')
  await evaluate(target,`document.addEventListener('scroll', () => document.body.classList.toggle('sticky', scrollY > 0));
    document.querySelector('#counter').textContent = '2';window.scrollBy(0,40)`)
  await until(async () => await evaluate(target, "document.body.classList.contains('sticky')") && (await panelText()).includes('Fixture heading'), 'sticky header and countdown preserve selection')
  await until(async () => Math.abs(await inOverlay("root.querySelector('.box').getBoundingClientRect().top") -
    await evaluate(target,"document.querySelector('h2').getBoundingClientRect().top")) < 2, 'outline follows scroll')
  await setViewport(target, {width:700,height:520})
  await until(async () => Math.abs(await inOverlay("root.querySelector('.box').getBoundingClientRect().width") -
    await evaluate(target,"document.querySelector('h2').getBoundingClientRect().width")) < 2, 'outline follows resize')
  await setViewport(target)
  assert(await inOverlay("!root.querySelector('.tip').textContent.includes('Cíl')"), 'a heading has no target URL')
  await layer('Links')
  // #36: hovering a link shows its resolved target address on the page, without selecting it.
  await evaluate(target, "document.querySelector('a').setAttribute('href','/unused?access_token=secret&ref=x#part')")
  await until(async () => (await inOverlay("root.querySelectorAll('.box').length")) === 1, 'Links layer after href change')
  const anchor = await evaluate(target, `(()=>{const r=document.querySelector('a').getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)
  // The overlay refreshes shortly after the href change and drops a hover from before it; hover again until shown.
  await until(async () => {
    await call('Input.dispatchMouseEvent', {type:'mouseMoved',...anchor,button:'none'}, target)
    await delay(100)
    return await inOverlay("!root.querySelector('.tip').hidden && root.querySelector('.tip .fact span')?.textContent") === 'https://www.o2.cz/unused?…#part'
  }, 'hover shows target URL with masked parameter values')
  assert(!(await panelText()).includes('Fixture anchor'), 'hover alone selects nothing')
  await evaluate(target, "document.querySelector('a').setAttribute('href','/unused')")
  await until(async () => await inOverlay("root.querySelector('.tip').hidden"), 'refresh drops the stale hover tip')
  await delay(300)
  await clickAt('a')
  await until(async () => (await panelText()).includes('Fixture anchor') && (await panelText()).includes('nofollow'), 'link attributes')
  assert.equal(await inOverlay("root.querySelector('.tip .fact span').textContent"), 'https://www.o2.cz/unused', 'selected link keeps its target URL')
  await openPanelEvidence()
  await until(async () => (await panelText()).includes('<a href="https://www.o2.cz/unused"'), 'real link evidence in X-Ray panel')
  assert.equal(await evaluate(target,'location.href'), url, 'selection did not navigate')
  await layer('Images')
  await clickAt('img[alt=First]')
  await until(async () => (await panelText()).includes('ALT · First'), 'image detail')
  assert.deepEqual(await readDatabase(app,'axo',tables),prior,'inspection has no database writes')
  const key = async (key, code, windowsVirtualKeyCode) => {
    for (const type of ['keyDown','keyUp']) await call('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode},target)
  }
  await key('Tab','Tab',9)
  assert(await inOverlay("!!root.activeElement"),'Tab stays in the toolbar')
  await key('k','KeyK',75)
  for (let i = 0; i < 2; i++) await inOverlay(`root.querySelector('[aria-label="Další výskyt"]').click()`)
  await until(async () => await evaluate(target,"!!document.querySelector('[alt=Lazy]').naturalWidth") &&
    (await panelText()).includes('/-a8123') && !(await panelText()).includes('Částečná data'), 'first lazy load fills the selected image identity')
  await evaluate(target,"document.querySelector('[alt=Lazy]').scrollIntoView({block:'center'})")
  assert.deepEqual(await readDatabase(app,'axo',tables),prior,'lazy load did not save evidence')
  await layer('Assets')
  await clickAt('img[alt=Lazy]')
  await until(async () => (await panelText()).includes('a8123'), 'loaded lazy asset selectable')
  await evaluate(target,"document.querySelector('[alt=Lazy]').replaceWith(document.querySelector('[alt=Lazy]').cloneNode())")
  await until(async () => !(await panelText()).includes('a8123') && await shown(), 'replacement clears selection without rebinding')
  await evaluate(target,"window.scrollTo(0,0)")
  await layer('Links')
  await clickAt('a')
  await until(async () => (await panelText()).includes('Fixture anchor'), 'link selected before identity change')
  await evaluate(target,"document.querySelector('a').href='/new'")
  await until(async () => !(await panelText()).includes('Fixture anchor') && await shown(),'changed identity clears selection')
  await key('Escape','Escape',27)
  await until(async () => !await shown(),'Escape removes overlay')
  assert.deepEqual(await evaluate(target,'window.pageEvents'), [], 'page capture listeners did not receive inspection input')
  await clickAt('h2')
  assert.equal(await evaluate(target,'window.fixtureClicks'),1,'normal page click restored')
  await evaluate(target,`const dialog=document.createElement('dialog');
    dialog.innerHTML='<div style="height:100px;width:200px;overflow:auto"><h2>Modal heading</h2><p style="height:600px"></p></div>';
    document.body.append(dialog);dialog.showModal()`)
  await start()
  await layer('Headings')
  const point = await evaluate(target,`(()=>{const r=document.querySelector('dialog div').getBoundingClientRect();return {x:r.x+80,y:r.y+70}})()`)
  const scrollBefore = await evaluate(target,'scrollY')
  await call('Input.dispatchMouseEvent',{type:'mouseWheel',...point,deltaX:0,deltaY:30},target)
  await until(async () => (await evaluate(target,"document.querySelector('dialog div').scrollTop")) > 0,'wheel scrolls modal content')
  await until(async () => Math.abs(await inOverlay("root.querySelector('.box:last-child').getBoundingClientRect().top") -
    await evaluate(target,"document.querySelector('dialog h2').getBoundingClientRect().top")) < 2,'outline follows inner scroll')
  assert.equal(await evaluate(target,'scrollY'),scrollBefore,'outer page stays in place')
  assert(!await evaluate(target,"window.pageEvents.includes('wheel')"),'page did not receive wheel')
  await key('Escape','Escape',27)
  await until(async () => !await shown(),'Escape removes modal overlay')
  await evaluate(target,"document.querySelector('dialog').remove()")
  await start()
  await evaluate(target,"history.pushState(null,'','?q=two')")
  await until(async () => !await shown(),'query change ends inspection')
  await evaluate(target,`document.body.insertAdjacentHTML('beforeend', '<a href="/unused">entry</a>'.repeat(251) + '<a href="/unused">' + 'x'.repeat(257) + '</a>')`)
  await start()
  await until(async () => (await panelText()).includes('Částečná data'),'bounded snapshot marked partial')
  await evaluate(target, `document.querySelectorAll('a[href="/unused"]').forEach(link => link.remove())`)
  await call('Page.bringToFront',{},app)
  await until(() => evaluate(target,'document.hidden'), 'original web tab hidden')
  assert(await shown(), 'ordinary tab switch preserves the overlay')
  assert.equal(await settle(app,`chrome.runtime.sendMessage({type:'AXO_XRAY_STATUS', id:${id}})`),'Assets')
  await settle(app,`chrome.runtime.sendMessage({type:'AXO_XRAY_STOP', id:${id}})`)
  await until(async () => !await shown(), 'explicit stop on hidden tab')
  await call('Browser.grantPermissions', {origin:await evaluate(app,'location.origin'), permissions:['clipboardReadWrite','clipboardSanitizedWrite']})
  assert.equal(await settle(app,'navigator.clipboard.readText()'),'a4321','copied real asset ID')
  await trustedClick(app, `[...document.querySelectorAll('.dashboard button')].find(b=>b.textContent==='Otevřít X-Ray')`)
  const launch = selector => `[...document.querySelectorAll('${selector} button')].find(b=>b.textContent==='Spustit X-Ray')`
  const moduleLaunch = `[...document.querySelectorAll('main > .screen[aria-label="X-Ray"]:not([hidden]) button')].find(b=>b.textContent==='Vybrat kartu')`
  await until(() => evaluate(app, `Boolean(${moduleLaunch})`), 'Dashboard opens X-Ray without selecting a page')
  await trustedClick(app, moduleLaunch)
  await until(() => evaluate(app, `!!document.querySelector('[aria-labelledby=url-picker-title][open]')`), 'X-Ray without a target opens the header picker')
  const targetButton = `[...document.querySelectorAll('.url-dialog[open] button')].find(b=>b.textContent.includes('/xray-fixture'))`
  await until(() => evaluate(app, `Boolean(${targetButton})`),'target tab in header')
  await trustedClick(app, targetButton)
  await until(() => evaluate(app, `document.querySelector('.url-trigger')?.title.includes('/xray-fixture')`), 'X-Ray target selected')
  await evaluate(app, "location.hash='#/dashboard'")
  const widgetLaunch = launch('.dashboard [data-id="xray"]')
  await until(() => evaluate(app, `Boolean(${widgetLaunch})`), 'return to Dashboard with X-Ray target')
  await trustedClick(app, widgetLaunch)
  await until(shown,'Dashboard launches on chosen tab')
  await until(() => inOverlay("root.querySelector('.mode').textContent === 'Univerzální'"),'Dashboard uses the default mode')
  await layer('Links')
  await call('Page.bringToFront',{},app)
  const widget = `document.querySelector('.dashboard [data-id="xray"]')`
  const primary = `${widget}?.querySelector('.db-primary')`
  await until(() => evaluate(app,`${primary}?.textContent === 'Přejít na stránku' && ${widget}.textContent.includes('Aktivní · Odkazy')`), 'Dashboard recognizes live mode')
  await trustedClick(app, primary)
  await until(() => evaluate(target,'!document.hidden'), 'return to original web tab')
  assert(await inOverlay("root.querySelector('.mode').textContent === 'Odkazy'"))
  await inOverlay("root.querySelector('.close').click()")
  await until(async () => !await shown(),'toolbar off')
  await call('Page.bringToFront',{},target)
  await until(async () => (await panelText()).includes('Spustit X-Ray'),'panel follows original tab')
  execFileSync('xdotool',['key','alt+shift+x'])
  await until(shown,'X-Ray shortcut on granted tab')
  await layer('Components')
  await inOverlay(`root.querySelector('[aria-label="Další výskyt"]').click()`)
  await until(async () => (await panelText()).includes('a1234'), 'component selected before Inspector handoff')
  assert.equal(await panel(`querySelector('a[href*="/preflight?tab="]').href`), nativeUrl + '#/preflight?tab=' + id, 'Side Panel links Preflight to its exact tab')
  await panelButton('Vypnout X-Ray')
  await until(async () => !await shown(),'panel stops shortcut session')
  // Both views capture the same query after the lazy image has loaded.
  await evaluate(target, "document.querySelector('[alt=Lazy]').scrollIntoView()")
  await until(() => evaluate(target, "document.querySelector('[alt=Lazy]').naturalWidth > 0"), 'replacement lazy image loaded')
  await panelButton('Obnovit z karty')
  await until(() => panel(`querySelector('article details:last-child summary')?.textContent === 'Assety 4'`),
    'panel includes the newly loaded image identity').catch(async error => {
      throw new Error(error.message + ' · ' + await panelText())
    })
  await evaluate(target, 'window.scrollTo(0,0)')
  const inspectorUrl = nativeUrl + '#/inspector?tab=' + id
  await panel('querySelector("a[target=_blank]").click()')
  let inspectorTarget
  await until(async () => (inspectorTarget = (await call('Target.getTargets')).targetInfos.find(t=>t.url===inspectorUrl)), 'Inspector opens for the exact X-Ray tab')
  const {sessionId:inspector} = await call('Target.attachToTarget',{targetId:inspectorTarget.targetId,flatten:true})
  // Categories appear only once evidence exists (#54), so a click waits for its button.
  const inspectButton = name => until(() => evaluate(inspector,`(b => (b?.click(), Boolean(b)))([...document.querySelectorAll('[aria-label="Page Inspector"] button')].find(b=>b.textContent===${JSON.stringify(name)} || b.dataset.section===${JSON.stringify(name)}))`), 'Inspector button ' + name)
  await until(() => evaluate(inspector,`document.querySelector('[aria-label="Page Inspector"] [data-inspect]')?.disabled===false`),'Inspector ready')
  await inspectorFrame('01-start')
  await inspectButton('Analyzovat')
  await inspectorFrame('01a-read', 30)
  await until(() => evaluate(inspector,"!!document.querySelector('[data-inspector-section=Overview]')"),'analysis opens Overview')
  await inspectorFrame('02-overview')
  await until(async () => (await readDatabase(app,'axo',['collections'])).collections.some(r=>
    r.channel==='variant' && r.url==='https://www.o2.cz/xray-fixture' && r.data?.components?.[0]?.type==='page' && r.data?.components?.[2]?.parentIndex===1),'shared Collector persists the page ID and nested DOM components for query capture')
  await inspectButton('Assets')
  await until(() => evaluate(inspector, `document.querySelector('[data-assets-total] button')?.textContent === 'Vše4'`),
    'Inspector and Side Panel report the same number of assets')
  // #94 I12: usage rows keep the X-Ray ordinal and tell the image ID from the component ID.
  await evaluate(inspector, `[...document.querySelectorAll('tr[data-asset=image]')].find(r => r.textContent.includes('a4321'))?.querySelector('button[aria-expanded]').click()`)
  await until(() => evaluate(inspector, `(d => !!d && d.textContent.includes('Výskyt 3') && d.textContent.includes('ALT · Second') && d.textContent.includes('CMS ID obrázku · a4321') && !d.textContent.includes('Menu offer'))(document.querySelector('[data-assets] .link-detail'))`), 'Inspector matches the X-Ray ordinal within the asset')
  await until(() => evaluate(inspector, `(r => !!r && r.textContent.includes('a1234') && r.textContent.includes('Komponenta d3-banner'))([...document.querySelectorAll('tr[data-asset=component]')].find(r => r.textContent.includes('a1234')))
    && document.querySelector('[data-assets]').textContent.includes('ID stránky v CMS · a7001')`), 'Inspector Assets lists the real component CMS ID')
  // Derived identities are never offered as a CMS ID.
  assert(!(await evaluate(inspector, `document.querySelector('[aria-label="Page Inspector"]').innerText.includes('a1234/d3-card#0')`)), 'derived component identity is not a CMS ID')
  // #94 I12 (approved 18. 12. 2026): each occurrence keeps the CMS ID of the nearest component with a real ID that
  // contains it; the derived d3-card in between is skipped, the closed global menu has none.
  const stored = (await readDatabase(app, 'axo', ['occurrences'])).occurrences.filter(o => o.pageUrl === 'https://www.o2.cz/xray-fixture' && o.assetId.includes('"a4321"'))
  assert.deepEqual([...new Set(stored.filter(o => o.alt === 'First' || o.alt === 'Second').map(o => o.component))], ['a1234'], 'occurrences inside the banner keep its CMS ID')
  assert(stored.filter(o => o.alt === 'Menu offer').every(o => o.component === undefined), 'an image outside any component has none')
  assert(await evaluate(inspector, `document.querySelector('[data-assets] .link-detail').textContent.includes('v komponentě a1234 (d3-banner)')`), 'image use names its component')
  await evaluate(inspector, `[...document.querySelectorAll('tr[data-asset=component]')].find(r => r.textContent.includes('a1234')).querySelector('button[aria-expanded]').click()`)
  await until(() => evaluate(inspector, `(d => !!d && /Obrázky v komponentě · 2/i.test(d.textContent) && d.textContent.includes('First2×') && d.textContent.includes('Other1×'))([...document.querySelectorAll('[data-component-images]')].pop())`),
    'component lists the images it contains')
  await checkHeadingLocation(app, inspector, target, id, inspectButton)
  // Continue with the same tab/variant and its in-memory Collector response.
  await evaluate(inspector, `document.querySelector('[aria-label="Page Inspector"] a[href*=preflight]').click()`)
  const module = 'section[aria-label=Preflight]'
  const text = () => evaluate(inspector, `document.querySelector('${module}')?.textContent ?? ''`)
  const recheck = () => evaluate(inspector, `document.querySelector('${module} header button').click()`)
  await until(async () => (await text()).includes('X-Ray fixture'), 'Preflight reuses the selected tab snapshot')
  assert(!await evaluate(inspector, `!!document.querySelector('${module} a[href*=xray]')`), 'no invented live binding')
  // #94 P1/P2: the answer first, findings by severity; every finding links to its Inspector section.
  assert(await evaluate(inspector, `['Chyba','Varování','Neověřeno'].includes(document.querySelector('${module} [data-verdict-summary]')?.dataset.verdictSummary)`))
  // #94 review A/B: every area stays mounted; the severity view shows only the responsive renders.
  assert(await evaluate(inspector, `!!document.querySelector('${module} [data-grouping=severity]')`))
  assert.deepEqual(await evaluate(inspector, `[...document.querySelectorAll('${module} article')].filter(a => !a.hidden).map(a => a.id)`), ['profile-responsive'])
  assert.equal(await evaluate(inspector, `document.querySelectorAll('${module} article').length`), 8)
  assert(await evaluate(inspector, `(cards => cards.length > 0 && cards.every(f => f.querySelector('a[href*="#/inspector?"][href*="detail="]')))([...document.querySelectorAll('${module} [data-grouping=severity] li[role=row][data-finding]')])`))
  // #94 Iris 18. 12.: passed checks by area, each opening its checks.
  assert(await evaluate(inspector, `!!document.querySelector('${module} [data-passed] details[data-passed-area]')`), 'passed checks on demand, by area')
  await evaluate(inspector, `[...document.querySelectorAll('${module} [aria-label="Seskupení nálezů"] button')].find(b => b.textContent === 'Podle oblasti').click()`)
  assert.equal(await evaluate(inspector, `document.querySelectorAll('${module} article > div > h2').length`), 8)
  await evaluate(inspector, `[...document.querySelectorAll('${module} nav button')].find(b => b.textContent.startsWith('Obrázky')).click()`)
  assert.equal(await evaluate(inspector, 'document.activeElement.id'), 'profile-Images', 'summary moves keyboard focus to the card')
  // #94 review P5: Preflight lists only image occurrences with a finding; this snapshot has none.
  await until(() => evaluate(inspector, `document.querySelector('#profile-Images')?.innerText.includes('Žádný výskyt obrázku nemá nález')`), 'no affected image occurrence')
  assert.match(await evaluate(inspector, `document.querySelector('#profile-Images [data-image-occurrences]').textContent`), /^Výskyty obrázků ve snímku · \d+ · s nálezem · 0/)
  const carousel = module + ' [aria-roledescription=karusel]'
  // #94 Preflight 01: environment and expected indexing are segmented choices; the O₂ rules a switch with its fields.
  const settings = () => evaluate(inspector, `(()=>{const form=document.querySelector('${module} [data-settings]');
    return [form.dataset.profile, ...(form.dataset.profile === 'Live Web' ? [form.dataset.purpose] : []),
      ...[...form.querySelectorAll('input, textarea')].map(e=>e.type==='checkbox'?e.checked:e.value)]})()`)
  const choices = { 'Live Web': 'Živý web', 'CMS Preview': 'CMS náhled', indexed: 'Ano', private: 'Ne', unknown: 'Neurčeno' }
  const selectSetting = (index,value) => evaluate(inspector, `[...document.querySelectorAll('${module} [data-settings] [role=group]')[${index}].querySelectorAll('button')]
    .find(b => b.textContent === ${JSON.stringify(choices[value])}).click()`)
  await selectSetting(0,'Live Web')
  await selectSetting(1,'indexed')
  await evaluate(inspector, `document.querySelector('${module} input[type=checkbox]').click()`)
  await evaluate(inspector, `(()=>{const t=document.querySelector('${module} textarea');
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(t,'Fixture');
    t.dispatchEvent(new Event('input',{bubbles:true}))})()`)
  const configured = await settings()
  assert.deepEqual(configured, ['Live Web','indexed',true,'Fixture','',''])
  const originTime = await evaluate(target,'performance.timeOrigin')
  await call('Page.reload',{},target)
  await until(async () => await evaluate(target,`performance.timeOrigin !== ${originTime} && document.readyState==='complete'`) &&
    (await text()).includes('chybí snímek') && await evaluate(inspector,`document.querySelector('${module} header button').disabled===false`),'reload clears evidence only')
  assert.deepEqual(await settings(), configured, 'same-tab reload preserves profile, purpose and O2 configuration')
  await evaluate(target, `document.documentElement.lang='cs';document.head.insertAdjacentHTML('beforeend',
    '<link rel="canonical" href="?page=2&access_token=secret&api_key=private&X-Amz-Signature=signed&preview=canary24&opaque=canary24#section"><meta name="viewport" content="width=device-width"><meta property="og:title" content="Fixture"><meta property="OG:IMAGE" content="/share.png">');
    document.body.insertAdjacentHTML('beforeend','<h1>Fixture</h1><h4>Skok úrovně</h4><img src="/-a9999"><img src="/-a9999"><a href="#chybi">Kotva bez cíle</a><img src="/rozbity.png" alt="Rozbitý" style="display:none">'+'<a href="/valid">link</a>'.repeat(300)+
      '<nav aria-label="Navigace fixture"><img src="/navigace-rozbita.png" alt="Navigace" style="display:inline-block;width:24px;height:24px"><button type="button" style="width:32px;height:24px"></button></nav>')`)
  await recheck()
  await until(async () => (await text()).includes('Neplatné cíle · V pořádku') && (await text()).includes('Robots · Neověřeno'), 'complete robots on page with 300 links; DOM has no X-Robots-Tag (#86 F1)')
  // #94 Preflight 05: a finding's context and links are in its detail; the helper opens it from its row when needed.
  const finding = name => `((row, detail) => detail ?? (row?.querySelector('[data-open-detail]')?.click(), null))(document.querySelector('${module} [data-grouping=severity] li[data-finding="' + ${JSON.stringify(name)} + '"]'),
    document.querySelector('${module} [data-finding-detail="' + ${JSON.stringify(name)} + '"]'))`
  // #94 review P5: the carousel holds only the occurrences with a finding, here the two images without ALT.
  await evaluate(inspector, `[...document.querySelectorAll('${module} [aria-label="Seskupení nálezů"] button')].find(b => b.textContent === 'Podle oblasti').click()`)
  await until(() => evaluate(inspector, `document.querySelector('${carousel}')?.textContent.includes('1 / 2')`), 'image carousel of affected occurrences')
  assert(await evaluate(inspector, `[...document.querySelectorAll('#profile-Images [role=group] button')].some(b => b.textContent.endsWith('Chybí ALT · 2 výskyty'))
    && ![...document.querySelectorAll('#profile-Images [role=group] button')].some(b => /^(Vše|Skryté|Globální|CSS pozadí)/.test(b.textContent))`), 'only problem filters')
  await evaluate(inspector, `document.querySelectorAll('${carousel} button')[1].click()`)
  await until(() => evaluate(inspector, `document.querySelector('${carousel}').textContent.includes('2 / 2')`), 'second occurrence')
  await evaluate(inspector, `[...document.querySelectorAll('${module} [aria-label="Seskupení nálezů"] button')].find(b => b.textContent === 'Co řešit').click()`)
  // #94 review B2/P4, Iris 18. 12.: passed checks and checks that do not apply are counted apart; the passed count is the filter's.
  const passedCount = await evaluate(inspector, `document.querySelector('${module} [data-passed] h3').textContent`)
  assert.match(passedCount, /^Úspěšné kontroly · \d+$/)
  assert.equal(passedCount.split(' · ')[1], await evaluate(inspector, `document.querySelector('${module} [data-group=passed] b').textContent`), 'passed list and filter agree')
  assert(!(await evaluate(inspector, `[...document.querySelectorAll('${module} [data-passed-area] [data-outcome]')].some(r => r.dataset.outcome === 'Nepoužije se')`)), 'Nepoužije se is not a passed check')
  for (const name of ['Canonical','Viewport','Jazyk dokumentu','og:title','H1']) assert((await text()).includes(name+' · V pořádku'),name)
  assert(!(await text()).includes('částečná data'), '300 links no longer truncate the DOM capture')
  assert(!(await text()).includes('access_token'))
  await evaluate(target, `document.head.insertAdjacentHTML('beforeend','<meta name="robots" content="noindex">')`)
  await evaluate(target, `document.querySelector('h2').textContent='Updated Preflight heading'; document.title='Fresh Preflight title';
    document.head.insertAdjacentHTML('beforeend','<script type="application/ld+json">{invalid}</script>')`)
  await recheck()
  const outcomeOf = name => evaluate(inspector, `document.querySelector('${module} [data-grouping=severity] li[data-finding="' + ${JSON.stringify(name)} + '"]')?.dataset.outcome`)
  await until(async () => (await text()).includes('Fresh Preflight title') && await outcomeOf('Syntaxe JSON-LD') === 'Chyba', 'explicit fresh DOM check')
  assert.equal(await outcomeOf('Robots'), 'Chyba', 'repeat uses Live Web indexing expectation')
  // #94 review P3: a finding names its occurrence, can show it on the page and opens exactly that heading in the Inspector.
  await until(() => evaluate(inspector, `${finding('Hierarchie H1–H6')}?.querySelector('[data-finding-context]')?.textContent.includes('H4 · „Skok úrovně“')`), 'finding context')
  assert(await evaluate(inspector, `!!${finding('Hierarchie H1–H6')}.querySelector('[data-finding-context] button[aria-label^="Ukázat na stránce"]')`), 'Ukázat for a live occurrence')
  const linked = await evaluate(inspector, `${finding('Hierarchie H1–H6')}.querySelector('a[href*="item=heading"]').hash`)
  assert.match(linked, /detail=Headings&source=[^&]+&at=\d+&item=heading%3A\d+$/)
  await evaluate(inspector, `location.hash = ${JSON.stringify(linked)}`)
  await until(() => evaluate(inspector, `document.querySelector('[aria-label="Page Inspector"] [data-linked]')?.textContent.includes('Skok úrovně') && document.activeElement?.hasAttribute('data-linked')`),
    'Inspector opens and focuses the linked heading')
  // #94 review C: an uppercase relative og:image is present but not an absolute address, also in the Overview.
  await evaluate(inspector, `document.querySelector('[aria-label="Page Inspector"] button[data-section=Overview]').click()`)
  await until(() => evaluate(inspector, `document.querySelector('[data-overview]')?.innerText.includes('og:image není absolutní webová adresa')`), 'Overview og:image regardless of case')
  // #94 review P3: summary findings open the matching filter: images without ALT, links with a missing anchor target.
  const back = async () => {
    await evaluate(inspector, `document.querySelector('[aria-label="Page Inspector"] a[href*=preflight]').click()`)
    await until(async () => (await text()).includes('Fresh Preflight title'), 'back to Preflight after the item link')
  }
  await back()
  await until(() => evaluate(inspector, `!!${finding('Chybějící atribut ALT')}?.querySelector('a[href*="item=filter%3AnoAlt"]')`), 'image finding link')
  assert((await evaluate(inspector, `${finding('Chybějící atribut ALT')}.querySelector('[data-finding-context]').textContent`)).includes('Výskyty · 2 · unikátní obrázky · 1'))
  await evaluate(inspector, `location.hash = ${finding('Chybějící atribut ALT')}.querySelector('a[href*="item=filter%3AnoAlt"]').hash`)
  await until(() => evaluate(inspector, `document.querySelector('[data-image-filter]')?.dataset.imageFilter === 'noAlt' && !!document.querySelector('[data-web-images][data-linked]')`), 'Inspector images filtered to missing ALT')
  assert.deepEqual(await evaluate(inspector, `[...document.querySelectorAll('[data-image-summary] [data-kind=noAlt] td')].map(e=>e.textContent)`), ['1','2'])
  await back()
  await until(() => evaluate(inspector, `!!${finding('Nenalezená kotva')}?.querySelector('a[href*="item=issue%3Afragment"]')`), 'link finding link')
  assert((await evaluate(inspector, `${finding('Nenalezená kotva')}.querySelector('[data-finding-context]').textContent`)).includes('Kotva bez cíle'))
  await evaluate(inspector, `location.hash = ${finding('Nenalezená kotva')}.querySelector('a[href*="item=issue%3Afragment"]').hash`)
  await until(() => evaluate(inspector, `[...document.querySelectorAll('[aria-label="Analýza odkazů"] select')].some(s => s.value === 'fragment') && !!document.querySelector('[aria-label="Analýza odkazů"] [data-linked]')`),
    'Inspector links filtered to the missing anchor target')
  assert(await evaluate(inspector, `document.querySelector('[aria-label="Odkazy"] tbody').innerText.includes('Kotva bez cíle')`))
  await back()
  // #94 re-review P3: a hidden image that failed to load is not lost behind the default filter of visible images.
  await until(() => evaluate(inspector, `!!${finding('Nenačtené obrázky')}?.querySelector('a[href*="item=filter%3Afailed"]')`), 'failed image finding link')
  assert((await evaluate(inspector, `${finding('Nenačtené obrázky')}.querySelector('[data-finding-context]').textContent`)).includes('z toho skryté · 1'))
  await evaluate(inspector, `location.hash = ${finding('Nenačtené obrázky')}.querySelector('a[href*="item=filter%3Afailed"]').hash`)
  await until(() => evaluate(inspector, `document.querySelector('[data-image-filter]')?.dataset.imageFilter === 'failed' && [...document.querySelectorAll('[data-web-images] article[data-source]')].some(a => a.dataset.source.includes('rozbity.png'))`),
    'Inspector lists the hidden failed image')
  // #94 re-review P3 (Codex's case): the failed image in a global navigation is reachable from its finding too; ordinary
  // browsing keeps the page content only (#32).
  await until(() => evaluate(inspector, `[...document.querySelectorAll('[data-web-images] article[data-source]')].some(a => a.dataset.source.includes('navigace-rozbita.png'))
    && /globální výskyty · [1-9]/.test(document.querySelector('[data-image-scope]')?.textContent ?? '')`), 'Inspector lists the failed global image with its scope')
  await evaluate(inspector, `document.querySelector('[aria-label="Page Inspector"] button[data-section=Overview]').click()`)
  await evaluate(inspector, `document.querySelector('[aria-label="Page Inspector"] button[data-section=Images]').click()`)
  await until(() => evaluate(inspector, `!!document.querySelector('[data-image-summary]') && !document.querySelector('[data-image-scope]')
    && ![...document.querySelectorAll('[data-web-images] article[data-source]')].some(a => a.dataset.source.includes('navigace-rozbita.png'))`), 'ordinary browsing lists page content only')
  await back()
  await until(() => evaluate(inspector, `!!${finding('Nedoložené rozměry')}?.querySelector('a[href*="item=filter%3AnoSize"]')`), 'size finding link')
  await evaluate(inspector, `location.hash = ${finding('Nedoložené rozměry')}.querySelector('a[href*="item=filter%3AnoSize"]').hash`)
  await until(() => evaluate(inspector, `document.querySelector('[data-image-filter]')?.dataset.imageFilter === 'noSize' && [...document.querySelectorAll('[data-web-images] article[data-source]')].some(a => a.dataset.source.includes('navigace-rozbita.png'))`),
    'Inspector lists the global image without documented size')
  await back()
  // #94 re-review P3 (Codex's case): the visible unnamed button in the navigation opens with the global elements shown.
  await until(() => evaluate(inspector, `!!${finding('Tlačítka bez doloženého názvu')}?.querySelector('a[href*="item=control%3Aunnamed"]')`), 'unnamed button finding link')
  assert.match(await evaluate(inspector, `${finding('Tlačítka bez doloženého názvu')}.querySelector('[data-finding-context]').textContent`), /^Výskyty · \d+ · první · Tlačítko/)
  await evaluate(inspector, `location.hash = ${finding('Tlačítka bez doloženého názvu')}.querySelector('a[href*="item=control%3Aunnamed"]').hash`)
  await until(() => evaluate(inspector, `!!document.querySelector('[aria-label="Ostatní tlačítka"] [data-linked]')`), 'Inspector opens the unnamed buttons')
  assert(await evaluate(inspector, `(s => s.querySelector('[role=status]').textContent.includes('celá stránka · jen bez doloženého názvu')
    && [...s.querySelectorAll('[data-control]')].length > 0 && [...s.querySelectorAll('[data-control]')].every(c => c.textContent.includes('Bez doloženého názvu'))
    && [...s.querySelectorAll('[data-control]')].some(c => c.textContent.includes('Globální prvek')))(document.querySelector('[aria-label="Ostatní tlačítka"]'))`), 'only unnamed buttons, the global one included')
  await back()
  // #94 P2: every area's Inspector link is in the area view.
  const byArea = () => until(() => evaluate(inspector, `(b => (b?.click(), !!document.querySelector('${module} a[href*="detail=Headings"]')))([...document.querySelectorAll('${module} [aria-label="Seskupení nálezů"] button')].find(b => b.textContent === 'Podle oblasti'))`), 'Preflight by area')
  await byArea()
  await evaluate(inspector, `document.querySelector('${module} a[href*="detail=Headings"]').click()`)
  await until(() => evaluate(inspector,`document.querySelector('[aria-label="Page Inspector"] article h2')?.textContent==='Nadpisy' && document.body.textContent.includes('Updated Preflight heading')`), 'finding opens matching Inspector detail')
  await evaluate(inspector, `document.querySelector('[aria-label="Page Inspector"] a[href*=preflight]').click()`)
  await until(async () => (await text()).includes('Fresh Preflight title'), 'Preflight reopened')
  await byArea()
  await evaluate(inspector, `location.hash = document.querySelector('${module} a[href*="detail=Headings"]').hash.replace(/at=\\d+/, 'at=1')`)
  await until(() => evaluate(inspector, `document.body.innerText.includes('Původní snímek Preflightu') &&
    !document.body.innerText.includes('Updated Preflight heading')`), 'a stale deep link never silently substitutes another capture')
  await evaluate(inspector, `document.querySelector('[aria-label="Page Inspector"] a[href*=preflight]').click()`)
  await until(async () => (await text()).includes('Fresh Preflight title'), 'back from stale Inspector link')
  await selectSetting(0,'Live Web')
  await evaluate(target, "history.pushState(null,'','?q=third')")
  await until(async () => (await text()).includes('chybí snímek') && !(await text()).includes('Fresh Preflight title'), 'same-path query navigation invalidates the report')
  // Only the settings (advanced source, help) remain; no report detail survives the navigation.
  assert.equal(await evaluate(inspector, `document.querySelectorAll('${module} details:not([data-advanced]):not([data-render-help])').length`), 0)
  assert.deepEqual(await settings(), ['CMS Preview',false], 'changing query discards prior context configuration')
  // Give the query a report so its empty state cannot satisfy the fragment wait.
  await recheck()
  await until(async () => (await text()).includes('Fresh Preflight title'), 'query report present before fragment navigation')
  await evaluate(target, "history.pushState(null,'',location.pathname+'#preflight-one')")
  await until(() => evaluate(inspector, `document.querySelector('${module} [role=status]')?.textContent.includes('chybí snímek') &&
    document.querySelector('${module} header button')?.disabled === false`), 'fragment invalidates the query report and enables capture')
  await recheck()
  await until(async () => (await text()).includes('Fresh Preflight title'), 'explicit Preflight fragment capture')
  await evaluate(target, "location.hash='preflight-two'")
  await until(async () => (await text()).includes('chybí snímek') && !(await text()).includes('Fresh Preflight title'),
    'Preflight clears the previous fragment report')
  const otherTab = await settle(app, `chrome.tabs.query({}).then(ts => ts.find(t => t.id !== ${id} && t.url?.startsWith(${JSON.stringify(fixture)})).id)`)
  await evaluate(inspector, `location.hash = '#/preflight?tab=${otherTab}'`)
  // #94 Iris 18. 12.: the address is in the top bar, not repeated in the Preflight header.
  await until(async () => (await evaluate(inspector, 'document.body.textContent')).includes(fixture) && !(await text()).includes('Fresh Preflight title'), 'switching tab deep links isolates the report')
  await evaluate(inspector, `location.hash = '#/preflight?tab=${id}'`)
  await until(async () => (await evaluate(inspector, 'document.body.textContent')).includes('www.o2.cz/xray-fixture') && (await text()).includes('chybí snímek'), 'return requires a new variant capture')
  await recheck()
  await until(async () => (await text()).includes('Fresh Preflight title'), 'explicitly restored current variant')
  await checkUniversalXray(app, panelView)
  xrayFixtureSession = target
  await call('Page.bringToFront',{},target)
  await until(async () => (await panelText()).includes('Spustit X-Ray'),'panel ready before revocation')
  await start()
  await settle(app,"chrome.permissions.remove({origins:['https://www.o2.cz/*']})")
  await until(async () => !await shown() && (await panelText()).includes('Povolit přístup'),'permission removal ends inspection')
  await until(async () => !(await text()).includes('Fresh Preflight title') && await evaluate(inspector, `!!document.querySelector('header [data-site-access] button') &&
    !document.querySelector('${module} [data-access]') && !document.querySelector('${module} header button').disabled`), 'revocation hides Preflight evidence and allows a new explicit request')
  // Run an action on the O₂ tab from the Dashboard. Switch the selected tab
  // during the decision and verify that neither page is analyzed by the stale intent.
  await call('Page.bringToFront', {}, app)
  const dashboardSelect = async part => {
    await evaluate(app, "document.querySelector('.url-trigger').click()")
    const row = `[...document.querySelectorAll('.url-dialog[open] button')].find(b=>b.innerText.includes(${JSON.stringify(part)}))`
    await until(() => evaluate(app, `Boolean(${row})`), 'Dashboard target ' + part)
    await evaluate(app, `${row}.click()`)
    await until(() => evaluate(app, `document.querySelector('.url-trigger').title.includes(${JSON.stringify(part)})`), 'selection ' + part)
  }
  await dashboardSelect('/xray-fixture')
  const analyzeWidget = `document.querySelector('.dashboard [data-id="inspector"] .db-primary')`
  await until(() => evaluate(app, `!!${analyzeWidget} && !!document.querySelector('header [data-site-access="https://www.o2.cz"] button')`), 'one O₂ access action')
  assert(!await accessPageOpen(bridgeId))
  await evaluate(app, `${analyzeWidget}.click()`)
  const firstDecision = await accessPage(bridgeId)
  await dashboardSelect('127.0.0.1')
  await firstDecision.choose('session')
  await until(() => settle(app, "chrome.permissions.contains({origins:['https://www.o2.cz/*']})"), 'reinstated O₂ permission')
  await until(async () => !await accessPageOpen(bridgeId), 'permission decision closed')
  assert(await evaluate(app, "!!document.querySelector('.dashboard') && document.querySelector('.url-trigger').title.includes('127.0.0.1')"))
  await settle(app, "chrome.permissions.remove({origins:['https://www.o2.cz/*']})")
  await dashboardSelect('/xray-fixture')
  await until(() => evaluate(app, `!!document.querySelector('header [data-site-access] button')`), 'O₂ access missing')
  await evaluate(app, `${analyzeWidget}.click()`)
  await (await accessPage(bridgeId)).choose('session')
  await until(() => evaluate(app, `!!document.querySelector('[aria-label="Page Inspector"] article') &&
    !!document.querySelector('header [data-status=allowed]')`), 'Inspector widget continues on O₂')
  // #118 + #94: reuse the same tab, capture and permission across the Dashboard links.
  const dashboardStats = '[data-id=inspector] .db-stats button'
  for (const [index, section] of ['Headings', 'Links', 'Images'].entries()) {
    await evaluate(app, "location.hash='#/dashboard'")
    await until(() => evaluate(app, `!!document.querySelectorAll('${dashboardStats}')[${index}]`), 'dashboard ' + section)
    await evaluate(app, `document.querySelectorAll('${dashboardStats}')[${index}].click()`)
    await until(() => evaluate(app, `!!document.querySelector('[data-inspector-section="${section}"]')`), 'dashboard opens ' + section)
  }
  await evaluate(app, "location.hash='#/preflight'")
  await until(() => evaluate(app, "!!document.querySelector('section[aria-label=Preflight] header button')"), 'Preflight on same site')
  await evaluate(app, "document.querySelector('section[aria-label=Preflight] header button').click()")
  await until(() => evaluate(app, "!!document.querySelector('#profile-Images')"), 'shared access in Preflight')
  await evaluate(app, "document.querySelector('.settings-panel summary').click()")
  await evaluate(app, "document.querySelector('[aria-label=\"Rozsah kontroly\"] button:last-child').click()")
  await until(() => evaluate(app, "document.querySelectorAll('button.area-card').length === 8"), 'choose areas again')
  await evaluate(app, "[...document.querySelectorAll('.preflight-panel button')].find(b=>b.textContent==='Zrušit výběr').click()")
  for (const index of [1,3]) await evaluate(app, `document.querySelectorAll('button.area-card')[${index}].click()`)
  await evaluate(app, "document.querySelector('section[aria-label=Preflight] header button').click()")
  const limited = "document.querySelector('[data-scope-note]')?.textContent.includes('2 z 8')"
  await until(() => evaluate(app, limited), 'two areas only')
  const totals = await evaluate(app, "[...document.querySelectorAll('.result-filter b')].map(b=>b.textContent)")
  assert.equal(totals.length,4)
  await evaluate(app, "location.hash='#/dashboard'")
  const widgetResult = '[data-id=preflight]'
  await until(() => evaluate(app, `document.querySelector('${widgetResult}')?.textContent.includes('2/8')`), 'Dashboard reports partial scope')
  assert.deepEqual(await evaluate(app, `[...document.querySelectorAll('${widgetResult} .db-pair b')].map(b=>b.textContent)`), totals)
  await evaluate(app, `document.querySelector('${widgetResult} .db-primary').click()`)
  await until(() => evaluate(app, limited), 'Dashboard restores partial scope')
  assert.deepEqual(await evaluate(app, "[...document.querySelectorAll('button.area-card')].flatMap((b,i)=>b.ariaPressed==='true'?[i]:[])"), [1,3])
  await evaluate(app, "location.hash='#/inspector'")
  await until(() => evaluate(app, "!!document.querySelector('[aria-label=\"Page Inspector\"]')"),'return via Inspector')
  await evaluate(app, "location.hash='#/preflight'")
  await until(() => evaluate(app, limited), 'navigation preserves the same capture and partial scope')
  assert(await evaluate(app, "document.querySelector('.verdict-title').textContent.includes('Dílčí kontrola') && !document.querySelector('#profile-Responzivita')"))
  assert.deepEqual(await evaluate(app, "[...document.querySelectorAll('.result-filter b')].map(b=>b.textContent)"), totals)
  assert(!await accessPageOpen(bridgeId))
  console.log('Verified Dashboard links into Inspector and a two-area Preflight round trip with matching counts.')
  assert(!await accessPageOpen(bridgeId))
  await evaluate(app, "location.hash='#/dashboard'")
  await until(() => evaluate(app, `!!${primary}`), 'Dashboard back after O₂')
  await settle(app, "chrome.permissions.remove({origins:['https://www.o2.cz/*']})")
  console.log('Verified O₂ fixture widget consent, selection change, continuation, shared grant and revocation.')
  // Chrome may silently restore an optional host permission previously granted in
  // this profile. Exercise a genuine first request on a fresh intercepted origin.
  await call('Page.navigate',{url:'https://xray.example.org/xray-grant'},target)
  await until(() => evaluate(target, "location.hostname==='xray.example.org' && document.readyState==='complete'"), 'fresh host fixture')
  await call('Page.bringToFront',{},app)
  await trustedClick(app, "document.querySelector('.url-trigger')")
  const fresh = `[...document.querySelectorAll('.url-dialog[open] button')].find(b=>b.textContent.includes('/xray-grant'))`
  await until(() => evaluate(app,`Boolean(${fresh})`),'fresh target in header')
  await trustedClick(app, fresh)
  await until(() => evaluate(app,`document.querySelector('.url-trigger')?.title.includes('/xray-grant') &&
    ${primary}?.textContent === 'Povolit a spustit X-Ray' &&
    document.querySelectorAll('header [data-site-access] button').length === 1 &&
    !/Je třeba povolit/.test(document.querySelector('.dashboard').innerText)`), 'Dashboard offers access directly')
  assert(await evaluate(app, `document.querySelectorAll('[data-id=inspector] .db-areas li').length === 6 &&
    !document.querySelector('[data-id=inspector] .db-stats') && !document.querySelector('[data-id=inspector]').innerText.includes('xray-fixture')`),
    'switching from analyzed A to B shows only Inspector areas for B')
  await trustedClick(app, primary)
  const prompt = await accessPage(bridgeId)
  assert.equal(await evaluate(prompt.session, "document.querySelector('#hosts').textContent.trim()"), 'https://xray.example.org')
  await prompt.choose('session')
  await answerChromeDialog(false)
  await until(() => evaluate(app,`!document.hidden && ${widget}?.textContent.includes('Přístup zamítnut')`), 'denial stays on Dashboard')
    .catch(async e => { throw new Error(e.message + ' · ' + await evaluate(app,`JSON.stringify([document.hidden,${widget}?.textContent])`) +
      ' · access dialog ' + await accessPageOpen(bridgeId) + ' · overlay ' + await shown()) })
  assert(!await shown())
  await trustedClick(app, primary)
  await (await accessPage(bridgeId)).choose('session')
  await answerChromeDialog(true)
  await until(shown, 'grant continues original widget launch on same tab')
  await call('Page.bringToFront',{},app)
  await settle(app,"chrome.permissions.remove({origins:['https://xray.example.org/*']})")
  await until(async () => !await shown(), 'hidden session ends on access removal')
  console.log('Verified Dashboard X-Ray grant, refusal, return, FAQ clipping and independent image fields.')
  console.log('Verified packaged Preflight refresh, Inspector navigation, tab isolation, query navigation and revocation.')
  console.log('Verified five native X-Ray layers, exact occurrences, DOM identity, selection, cleanup and access.')
}

// The Xvfb instance belongs solely to this synthetic panel test. Capture its
// visible surface (including Chrome's docked panel) without switching tabs or
// attaching a new debugger to the user's page.
async function inspectorFrame(name, ms = 260) {
  const folder = process.env.AXO_INSPECTOR_FRAMES
  if (!folder) return
  await mkdir(folder, {recursive:true})
  const source = join(folder, '..', 'display', 'Xvfb_screen0')
  // Record the actual frames of each transition at 20 fps in the dedicated
  // review run. No screen access in the extension or on a contributor's desktop.
  const end = performance.now() + ms
  if (name !== '06-xray-panel') {
    for (let frame = 1; frame * 50 < ms; frame++) {
      await delay(Math.max(0, end - ms + frame * 50 - performance.now()))
      await cp(source, join(folder, name + '-' + frame + '.xwd'))
    }
  }
  await delay(Math.max(0, end - performance.now()))
  await cp(source, join(folder, name + '.xwd'))
}

/** #56: heading hierarchy, structural notices and localization of the exact live element of the current analysis. */
async function checkHeadingLocation(app, inspector, target, id, inspectButton) {
  const article = () => evaluate(inspector, `document.querySelector('[aria-label="Page Inspector"] article').innerText`)
  const show = () => evaluate(inspector, `document.querySelector('[aria-label="Hierarchie nadpisů"] button[aria-label^="Ukázat na stránce"]').click()`)
  const status = () => evaluate(inspector, `document.querySelector('[aria-label="Page Inspector"] [data-headings] > [role=status]')?.textContent ?? ''`)
  const outlined = () => evaluate(target, `[...document.querySelectorAll('[popover][aria-hidden=true]')].some(e => e.matches(':popover-open'))`)
  const active = () => settle(app, `chrome.tabs.get(${id}).then(t => t.active)`)
  const inView = selector => evaluate(target, `(r => r.top >= 0 && r.bottom <= innerHeight)(document.querySelector('${selector}').getBoundingClientRect())`)
  const initialRead = await evaluate(inspector, "document.querySelector('[data-captured]')?.dataset.captured")
  assert(initialRead)
  const away = async () => {
    await call('Page.bringToFront', {}, inspector)
    await until(async () => !await active(), 'Inspector is the active tab')
  }
  await inspectButton('Overview')
  await inspectButton('Metadata')
  await inspectorFrame('03-metadata')
  await inspectButton('Headings')
  await until(async () => { const t = await article(); return t.includes('Fixture heading') && t.includes('H1\n0') }, 'Inspector heading hierarchy and missing H1')
  await evaluate(target, `document.querySelector('h2').id = 'original'; window.scrollTo(0, 4000)`)
  await away()
  if (process.env.AXO_INSPECTOR_FRAMES) await evaluate(inspector,
    `document.querySelector('[aria-label="Hierarchie nadpisů"] button[aria-label^="Ukázat na stránce"]').focus()`)
  await inspectorFrame('04-headings')
  await show()
  await inspectorFrame('04a-reveal', 70)
  await until(async () => (await status()) === 'Nadpis je zvýrazněn na kartě.', 'heading located')
  assert(await active(), 'localization switches to the exact tab')
  assert(await outlined(), 'temporary outline shown')
  assert(await inView('#original'), 'heading scrolled into view')
  await inspectorFrame('05-located')
  await inspectorFrame('05a-still', 460)
  assert.equal(await evaluate(inspector, "document.querySelector('[data-captured]')?.dataset.captured"), initialRead, 'one capture through other sections and reveal')
  await until(async () => !await outlined(), 'outline removed after a few seconds')
  // A heading with the same level and text now comes first, far above: the analysed element itself is outlined.
  await evaluate(target, `document.body.insertAdjacentHTML('afterbegin', '<h2 id="twin">Fixture heading</h2><div id="spacer" style="height:3000px"></div>')`)
  await evaluate(target, 'window.scrollTo(0, 0)')
  await away()
  await show()
  await until(async () => (await status()) === 'Nadpis je zvýrazněn na kartě.', 'same text and count, analysed element located')
  assert(await inView('#original') && !await inView('#twin'), 'the analysed element, not the first equal heading, is shown')
  await evaluate(target, `document.querySelector('#twin').remove(); document.querySelector('#spacer').remove()`)
  // An identical replacement is a different element: refused, no tab switch and no outline.
  await evaluate(target, `(h => h.replaceWith(h.cloneNode(true)))(document.querySelector('#original'))`)
  await until(async () => !await outlined(), 'previous outline gone')
  await away()
  await show()
  await until(async () => (await status()).includes('není'), 'replaced heading refused')
  assert(!await active() && !await outlined(), 'no tab switch or outline for a replaced element')
  await inspectButton('Analyzovat')
  await inspectButton('Headings')
  await evaluate(target, `document.querySelector('h2').style.display = 'none'`)
  // The new analysis replaces the locator; retry until its result is shown.
  await until(async () => { await show(); await delay(300); return (await status()).includes('skrytý') }, 'hidden heading of a new analysis reported')
  await evaluate(target, `document.querySelector('h2').style.display = ''`)
  // #63: the collapsed HTML evidence is the live element's real markup, read only when opened, as text.
  const openEvidence = scope => evaluate(inspector, `(b => (b.click(), true))(document.querySelector('${scope} button[aria-label^="HTML důkaz"]'))`)
  const evidenceText = scope => evaluate(inspector, `document.querySelector('${scope} [data-html-evidence]')?.textContent ?? ''`)
  await openEvidence('[aria-label="Hierarchie nadpisů"]')
  await until(async () => /<h2 id="original"[^>]*>Fixture heading<\/h2>/.test(await evidenceText('[aria-label="Hierarchie nadpisů"]')), 'heading HTML evidence from the live element')
  assert.equal(await evaluate(inspector, `document.querySelector('[aria-label="Hierarchie nadpisů"] [data-html-evidence] pre b, [aria-label="Hierarchie nadpisů"] [data-html-evidence] pre h2')`), null, 'evidence is text, never rendered')
  // #53/#36: one link of the analysis: safe presented target, evidence and localization of that exact element.
  await evaluate(target, `(a => (a.setAttribute('href', '/unused?session=secret#m-a1'), a.textContent = 'Fixture anchor'))(document.querySelector('a'))`)
  await evaluate(target, `document.body.insertAdjacentHTML('beforeend', '<div id="many-links"><a href="/osobni/oneplay">Eligible fixture</a>' +
    '<a href="https://other.example.test/path">Many</a>'.repeat(300) + '<a href="/last">Beyond limit</a></div>')`)
  await inspectButton('Analyzovat')
  await inspectButton('Links')
  const row = `[...document.querySelectorAll('[aria-label="Page Inspector"] article tbody tr')].find(tr => tr.textContent.includes('Fixture anchor'))`
  await until(async () => (await evaluate(inspector, `${row}?.innerText ?? ''`)).includes('https://www.o2.cz/unused?…#m-a1'), 'Link Inspector shows the presented target with plain fragment')
  // Even an eligible live O2 target has no individual or batch check in the local Inspector.
  await evaluate(inspector, `[...document.querySelectorAll('article tbody button')].find(b => b.getAttribute('aria-label') === 'HTML důkaz Eligible fixture').click()`)
  const local = await evaluate(inspector, `(section => ({
    summaries: section.querySelectorAll('[aria-label="Počty odkazů · filtr"] button[aria-pressed]').length,
    filters: [...section.querySelector('select[aria-label="Vlastnosti"]').options].map(option => option.value),
    text: section.textContent, progress: !!section.querySelector('progress'), detail: !!section.querySelector('.link-detail [data-html-evidence]')
  }))(document.querySelector('[aria-label="Analýza odkazů"]'))`)
  // #94 I6: all links, internal, external, CTA and unique targets; properties and local findings in one filter.
  assert.equal(local.summaries, 5)
  assert.deepEqual(local.filters, ['all', 'any', 'anchor', 'notext', 'nofollow', 'empty', 'placeholder', 'name', 'fragment', 'http'])
  assert(local.detail, 'the row detail with its HTML evidence is open')
  assert.doesNotMatch(local.text, /Ověřit|Ověřování|Neověřeno|Přesměrování|Nefunkční cíl|Stav a nálezy|Anonymní HEAD|Zastavit/)
  assert.equal(local.progress, false)
  await evaluate(inspector, `(() => {
    const field = document.querySelector('article input[type=search]')
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(field, 'Beyond limit')
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  await until(() => evaluate(inspector, `document.querySelector('article tbody')?.textContent.includes('/last')`), 'search beyond 250 DOM occurrences')
  await evaluate(inspector, `document.querySelector('[aria-label="Analýza odkazů"] button[aria-label="Zrušit filtry"]').click()`)
  await evaluate(target, `document.querySelector('#many-links').remove()`)
  await until(() => evaluate(inspector, `!!${row}`), 'the edited link listed again')
  await evaluate(inspector, `${row}.querySelector('button[aria-label^="HTML důkaz"]').click()`)
  const detail = `${row}.nextElementSibling`
  await until(async () => (await evaluate(inspector, `${detail}.querySelector('[data-html-evidence]')?.textContent ?? ''`)).includes('<a href="https://www.o2.cz/unused?…#m-a1" rel="nofollow"'), 'link HTML evidence masks parameter values')
  assert(!(await evaluate(inspector, `document.body.innerText`)).includes('secret'), 'no parameter value on screen')
  const showLink = () => evaluate(inspector, `${row}.querySelector('button[aria-label^="Ukázat na stránce"]').click()`)
  const linkStatus = () => evaluate(inspector, `[...document.querySelectorAll('[aria-label="Page Inspector"] article [role=status]')].map(s => s.textContent).join(' ')`)
  await away()
  await showLink()
  await until(async () => (await linkStatus()).includes('Odkaz je zvýrazněn na kartě.'), 'link located')
  assert(await active(), 'link localization switches to the exact tab')
  await until(async () => !await outlined(), 'link outline removed')
  await away()
  await evaluate(target, `document.querySelector('a').setAttribute('href', '/unused?session=secret#m-a2')`)
  await showLink()
  await until(async () => (await linkStatus()).includes('Odkaz se od analýzy změnil'), 'changed fragment refused')
  assert(!await active() && !await outlined(), 'no localization for changed fragment')
  await evaluate(target, `document.querySelector('a').setAttribute('href', '/unused?session=secret#m-a1')`)
  await evaluate(target, `document.querySelector('a').textContent = 'Changed anchor'`)
  await away()
  await showLink()
  await until(async () => (await linkStatus()).includes('Odkaz se od analýzy změnil'), 'changed link refused')
  assert(!await active() && !await outlined(), 'no tab switch or outline for a changed link')
  await evaluate(target, `(a => (a.setAttribute('href', '/new'), a.textContent = 'Fixture anchor'))(document.querySelector('a'))`)
  await call('Page.bringToFront', {}, target)
}

/** #32: the panel lists the page content of the current URL; the stored evidence keeps every element. */
async function checkPanelRelevance(app, subject, has, inPanel) {
  const capturedAt = async path => (await readDatabase(app, 'axo', ['collections'])).collections
    .find(r => r.url === fixture + path && r.method === 'rendered-dom')?.data?.collectedAt ?? 0
  const capture = async (path, label) => {
    const before = await capturedAt(path)
    await inPanel('querySelector("main button").click()')
    try {
      await until(async () => await capturedAt(path) > before && await has(label) && await has('Aktuální analýza karty'), 'relevance capture ' + path)
    } catch (error) { throw new Error(error.message + ' · ' + await inPanel('body.innerText')) }
  }
  const verify = async (path, content, global, counts) => {
    const text = await inPanel('body.textContent')
    assert.deepEqual([content.filter(value => !text.includes(value)), global.filter(value => text.includes(value))], [[], []],
      `panel shows page content only on ${path}: ${text}`)
    const { occurrences, collections } = await readDatabase(app, 'axo', ['occurrences', 'collections'])
    const stored = occurrences.filter(({ pageUrl }) => pageUrl === fixture + path)
    const record = collections.find(r => r.url === fixture + path && r.method === 'rendered-dom').data
    assert.deepEqual([stored.length, stored.filter(({ global }) => global).map(({ alt }) => alt).sort(), record.images,
      record.contentImages, record.links.length, record.headings.length], counts, 'complete evidence with marked global rows on ' + path)
  }
  await call('Page.navigate', { url: fixture + '/relevance' }, subject)
  await until(async () => await has(fixture + '/relevance') && await has('zatím není dostupná evidence'), 'panel follows relevance fixture')
  await capture('/relevance', 'Relevance heading')
  const links = ['/home', '/order', '/intro-gallery-link', '/parent', '/content-link', '/gallery-link', '/contact'].map(path => fixture + path)
  const content = ['Product intro', 'Intro gallery heading', 'Relevance heading', 'Section heading', 'Gallery heading', 'Footer heading',
    ...links, 'Site logo', 'Intro image', 'Intro gallery image', 'Hero image', 'Slide one', 'Slide two', 'Accordion image',
    'Tab image', 'Lazy image', 'Gallery image', 'Footer logo', 'Obrázky 11', 'Odkazy 7']
  const global = ['Menu heading', fixture + '/menu-offer', fixture + '/drawer-link', 'Menu phone offer', 'Header promo',
    'Drawer image', 'Footer hidden']
  // Menu controls in the header (to a navigation, with aria-haspopup) link nothing.
  const counts = [15, ['Drawer image', 'Footer hidden', 'Header promo', 'Menu phone offer'], 15, 11, 9, 7]
  await verify('/relevance', content, global, counts)
  // Galleries opened from main and from the product intro in the header are the same page content open or closed.
  for (const gallery of ['#gallery', '#intro-gallery']) {
    await evaluate(subject, `document.querySelector('${gallery}').showPopover()`)
    await capture('/relevance', 'Relevance heading')
    assert(await evaluate(subject, `document.querySelector('${gallery}').matches(':popover-open')`), gallery + ' stayed open')
    await verify('/relevance', content, global, counts)
  }

  await call('Page.navigate', { url: fixture + '/relevance-plain' }, subject)
  await until(async () => await has(fixture + '/relevance-plain') && await has('zatím není dostupná evidence'), 'panel follows page without main')
  await capture('/relevance-plain', 'Plain heading')
  await verify('/relevance-plain', ['Plain heading', 'Plain image', 'Plain tab image', fixture + '/brand', 'Obrázky 2', 'Odkazy 1'],
    ['Plain menu image', 'Plain nav image', fixture + '/plain-menu', fixture + '/plain-nav'],
    [4, ['Plain menu image', 'Plain nav image'], 4, 2, 3, 1])
}

async function checkSidePanel() {
  const unpacked = join(profile, 'installed-panel')
  await mkdir(unpacked)
  execFileSync('unzip', ['-q', resolve(`AXO-Extension-v${manifest.version}.zip`), '-d', unpacked])
  assert.equal((await call('Extensions.loadUnpacked', { path: unpacked })).id, bridgeId)
  await bindShortcut('open-side-panel', 'Alt+Shift+P')
  const app = await newPage(nativeUrl)
  await until(() => evaluate(app, 'Boolean(document.querySelector("header nav"))'), 'installed app ready')
  const subject = await newPage(fixture + '/open')
  await until(() => evaluate(subject, 'document.title === "Fixture /open"'), 'panel subject ready')
  await call('Page.bringToFront', {}, subject)
  await until(() => {
    try { execFileSync('xdotool', ['search', '--onlyvisible', '--name', 'Fixture /open', 'windowfocus']); return true }
    catch { return false }
  }, 'Chrome window shows the panel subject')
  execFileSync('xdotool', ['key', 'alt+shift+p'])
  // The docked panel is an extension view, not necessarily a discoverable CDP page target.
  const panelView = "chrome.extension.getViews().find(view => view.location.pathname === '/app/panel.html' && !view.document.hidden)"
  try {
    await until(() => evaluate(app, `Boolean(${panelView})`), 'native Side Panel opened via shortcut')
  } catch (error) {
    throw new Error(`${error.message}; commands ${JSON.stringify(await settle(app, 'chrome.commands.getAll()'))}; contexts ${JSON.stringify(await settle(app, 'chrome.runtime.getContexts({}).then(list => list.map(c => c.contextType))'))}`)
  }
  const inPanel = expression => evaluate(app, `${panelView}.document.${expression}`)
  const has = text => evaluate(app, `${panelView}?.document.body?.textContent.includes(${JSON.stringify(text)})`)
  try {
    await until(() => has('Povolit přístup'), 'panel requests site permission')
  } catch (error) { throw new Error(error.message + ' · ' + await inPanel('body.innerText')) }
  await inPanel('querySelector("[data-access] button").click()')
  await (await accessPage(bridgeId)).choose('session')
  await answerChromeDialog(true)
  await until(() => has('zatím není dostupná evidence'), 'empty panel after grant')
  await inPanel('querySelector("main button").click()')
  try {
    await until(() => has('Rendered heading /open'), 'refresh persisted and displayed DOM evidence')
  } catch (error) {
    const { collections } = await readDatabase(app, 'axo', ['collections'])
    throw new Error(`${error.message}; panel: ${await inPanel('body.innerText')}; stored: ${JSON.stringify(collections.map(r => [r.url, r.data?.title, r.attempt.outcome]))}`)
  }
  assert(await evaluate(app, `Boolean(document.querySelector('a[href="#/inspector"]'))`))
  const attempt = async () => (await readDatabase(app, 'axo', ['collections'])).collections
    .find(r => r.url === fixture + '/open' && r.method === 'rendered-dom' && r.channel === 'page').attempt.at
  const panelAt = await attempt()
  await inPanel('querySelector("a[target=_blank]").click()')
  let inspectorTarget
  await until(async () => (inspectorTarget = (await call('Target.getTargets')).targetInfos
    .find(t => t.url.startsWith(nativeUrl + '#/inspector?tab='))), 'panel opens detail for its tab')
  const { sessionId: inspector } = await call('Target.attachToTarget', { targetId: inspectorTarget.targetId, flatten: true })
  const inspectorText = () => evaluate(inspector, `document.querySelector('section[aria-label="Page Inspector"]')?.textContent`)
  const inspectorClick = label => until(() => evaluate(inspector, `(b => (b?.click(), Boolean(b)))(Array.from(document.querySelectorAll('section[aria-label="Page Inspector"] button'))
    .find(b => b.textContent === ${JSON.stringify(label)} || b.dataset.section === ${JSON.stringify(label)}))`), 'Inspector button ' + label)
  await until(() => evaluate(inspector, `!!document.querySelector('.astra-visit') && !document.querySelector('[data-captured]')`), 'normal entry starts at history, never opens a saved result')
  assert.equal(await attempt(), panelAt, 'no automatic read on entry')
  await evaluate(inspector, "window.beforeRestart=true")
  await call('Page.reload', {}, inspector)
  await until(() => evaluate(inspector, "!window.beforeRestart && !!document.querySelector('.astra-visit') && !document.querySelector('[data-captured]')"),
    'reopening Inspector keeps history but starts without a result')
  assert.equal(await attempt(), panelAt, 'no automatic read on restart')
  // IndexedDB may finish before Chrome sends the tab list on a cold reopen.
  await until(() => evaluate(inspector, `!!document.querySelector('.astra-segment button:last-child:enabled') &&
    document.querySelector('.url-trigger')?.title.includes('/open')`), 'restored tab is selectable after reload').catch(async error => {
      throw new Error(error.message + ' · ' + await evaluate(inspector, `location.hash + ' ' + document.querySelector('.url-trigger')?.title + ' ' + document.querySelector('main')?.innerText.slice(0,320)`))
    })
  await evaluate(inspector, `document.querySelector('.astra-segment button:last-child').click()`)
  await until(() => evaluate(inspector,`document.querySelector('.astra-segment button:last-child')?.ariaPressed === 'true' && !!document.querySelector('.astra-visit')`), 'filter history to this page')
  await evaluate(inspector,`document.querySelector('.astra-visit').click()`)
  await until(async () => (await inspectorText())?.includes('Poslední uložený sběr'), 'Inspector opens shared evidence explicitly')
  await inspectorClick('Structured Data')
  assert((await inspectorText()).includes('Produktové karty v uloženém sběru · 0'))
  assert(!(await inspectorText()).includes('Uložená evidence neobsahuje obsah produktových karet.'))
  assert(!(await inspectorText()).includes('AXO Data Bridge 0.4.8'))

  const changeRoute = path => evaluate(inspector, `location.hash = ${JSON.stringify(path)}`)
  for (const [path, section] of [['/tools/images/web', 'Obrázky'], ['/tools/seo/metadata', 'Metadata']]) {
    await changeRoute(path)
    await until(() => evaluate(inspector, `document.querySelector('section[aria-label="Page Inspector"] article h2')?.textContent === '${section}'`),
      'selected Inspector subject available in ' + section)
    assert((await inspectorText()).includes('Analyzovat'))
  }
  assert.equal(await attempt(), panelAt, 'opening original tools keeps the subject without collecting')
  await inspectorClick('Analyzovat')
  await until(async () => (await inspectorText()).includes('Metadata /open'), 'Metadata reuses the selected tab')
  await until(async () => (await attempt()) > panelAt, 'tool capture committed')
  const toolAt = await attempt()
  await changeRoute('/inspector')
  await until(async () => (await inspectorText())?.includes('Aktuální analýza'), 'Inspector reuses the tool capture')
  await inspectorClick('Analyzovat')
  await until(async () => (await inspectorText()).includes('Aktuální analýza'), 'explicit Inspector capture')
  await until(async () => (await attempt()) > toolAt, 'Inspector capture committed')
  const inspectorAt = await attempt()
  await evaluate(inspector,`document.querySelector('.url-trigger').click()`)
  await until(() => evaluate(inspector,`!!document.querySelector('.picker-current')`), 'selected tab in picker')
  await evaluate(inspector,`document.querySelector('.picker-current').closest('[role=option]').click()`)
  await until(() => evaluate(inspector,`!!document.querySelector('[data-current=live]') && !document.querySelector('.picker-current')`),'reselecting the same tab retains its live result')
  for (const [section, evidence] of [['Metadata', 'Metadata /open'], ['Metadata', 'min. 120max. 160'], ['Metadata', 'Preferovaná adresa stránky pro vyhledávače'], ['Headings', 'Rendered heading /open'],
    ['Structured Data', 'WebPage'], ['Social', 'Social title /open'], ['Social', 'og:description'], ['Social', 'Orientační náhled'], ['Links', 'Internal fixture'],
    ['Images', 'Unikátní obrázky'], ['Assets', 'Asset je jeden soubor']]) {
    await inspectorClick(section)
    try {
      await until(async () => (await inspectorText()).includes(evidence), 'Inspector section ' + section)
    } catch (error) {
      throw new Error(error.message + ' · ' + await inspectorText())
    }
  }
  assert.equal(await attempt(), inspectorAt, 'section navigation reuses the explicit capture')
  const manual = async url => {
    await evaluate(inspector, `document.querySelector('.url-trigger').click()`)
    // #132: the picker renders after the click.
    await until(() => evaluate(inspector, `!!document.querySelector('#manual-url')`), 'URL picker open')
    await evaluate(inspector, `document.querySelector('#manual-url').value = ${JSON.stringify(url)};
      document.querySelector('.url-dialog form').requestSubmit()`)
    await until(async () => (await inspectorText()).includes('Kompletní analýza stránky') &&
      !(await inspectorText()).includes('Strukturovaná data'), 'manual URL isolates query evidence; categories wait for evidence')
  }
  await manual(fixture + '/open#inspector-first')
  await inspectorClick('Analyzovat')
  await until(async () => (await inspectorText()).includes('Aktuální analýza'), 'explicit Inspector fragment capture')
  await manual(fixture + '/open#inspector-second')
  await manual(fixture + '/open?variant=first')
  await inspectorClick('Analyzovat')
  await until(async () => (await inspectorText()).includes('Aktuální analýza'), 'explicit query capture')
  await manual(fixture + '/open?variant=second')
  assert(!(await inspectorText()).includes('Fixture /open'))
  assert(await evaluate(inspector, "document.querySelector('.astra-segment button:last-child')?.ariaPressed === 'true' && !document.querySelector('.astra-visit')"),
    'do not substitute the plain page for this variant in history')
  assert.equal(await attempt(), inspectorAt, 'variant capture leaves page evidence intact')
  await call('Page.bringToFront', {}, subject)
  await until(() => has('Rendered heading /open'), 'panel returns to the subject')
  // The plain page already has stored evidence. Every exact fragment needs its own explicit capture.
  const hashView = async (session, hash, marker) => {
    await evaluate(session, `document.images[0].alt = ${JSON.stringify(marker)};
      location.hash = ${JSON.stringify(hash)}`)
    await until(() => has('zatím není dostupná evidence'), 'fragment has no attributable snapshot: ' + marker)
    assert.equal(await has('Obrázky '), false, 'no previous image list before an explicit capture')
  }
  await hashView(subject, 'one-private28', 'first image')
  await inPanel('querySelector("main button").click()')
  await until(() => has('first image'), 'first fragment capture')
  await hashView(subject, 'two-private28', 'second image')
  await inPanel('querySelector("main button").click()')
  await until(() => has('second image'), 'second fragment capture')
  assert.equal(await has('first image'), false)
  const twin = await newPage(fixture + '/open#two-private28')
  await call('Page.bringToFront', {}, twin)
  assert.equal(await settle(app, `chrome.tabs.query({active:true,currentWindow:true}).then(async ([tab]) =>
    (await chrome.sidePanel.getOptions({tabId:tab.id})).path ?? '')`), '', 'new tab has no configured panel')
  await until(() => evaluate(app, `!${panelView}`), 'panel hidden on an unrelated tab')
  await call('Page.bringToFront', {}, subject)
  await until(() => evaluate(app, `Boolean(${panelView})`), 'panel restored on return without the shortcut')
  await call('Page.bringToFront', {}, twin)
  execFileSync('xdotool', ['key', 'alt+shift+p'])
  await until(() => has('zatím není dostupná evidence'), 'same URL in a second tab requires its own capture')
  await evaluate(twin, "document.images[0].alt = 'late twin image'")
  // Hold a real response at its active-tab check. Release it after the second tab has navigated away.
  await evaluate(app, `(() => {
    const view = ${panelView}, tabs = view.chrome.tabs, query = tabs.query.bind(tabs)
    tabs.query = async info => {
      const result = await query(info)
      if (info.active && info.windowId !== undefined) {
        tabs.query = query
        await new Promise(resolve => { view.releaseHeldCheck = resolve })
      }
      return result
    }
  })()`)
  await inPanel('querySelector("main button").click()')
  await until(() => evaluate(app, `Boolean(${panelView}.releaseHeldCheck)`), 'real capture awaiting validation')
  await evaluate(twin, "location.hash = ''")
  await until(() => has('historie stránky'), 'return to plain path shows stored history')
  await evaluate(app, `${panelView}.releaseHeldCheck()`)
  await call('Page.bringToFront', {}, subject)
  await until(() => has('zatím není dostupná evidence'), 'return to first tab invalidates its previous context')
  const persisted = await readDatabase(app, 'axo', ['collections','assets','occurrences'])
  assert(!/private28|late twin image/.test(JSON.stringify(persisted)), 'late capture discarded and raw fragments never stored')
  await evaluate(subject, "location.hash = ''")
  await until(() => has('historie stránky'), 'plain page history restored without a variant')
  assert.equal(await has('second image'), false)
  const addLinks = session => evaluate(session, `document.body.insertAdjacentHTML('beforeend', '<a href="/item">Item</a>'.repeat(251) + '<a href="/item">' + 'x'.repeat(257) + '</a>')`)
  await addLinks(subject)
  await inPanel('querySelector("main button").click()')
  // P0.3 (D1): the partial refresh is the newest data; the complete one is named as history with its own time.
  await until(() => has('Poslední úplný sběr'), 'partial refresh keeps the complete read as history')
  assert(await has('částečná data'))
  assert(await has('Obrázky 5'))
  const other = await newPage(fixture + '/changed')
  await call('Page.bringToFront', {}, other)
  assert.equal(await settle(app, `chrome.tabs.query({active:true,currentWindow:true}).then(async ([tab]) =>
    (await chrome.sidePanel.getOptions({tabId:tab.id})).path ?? '')`), '', 'new tab has no configured panel')
  execFileSync('xdotool', ['key', 'alt+shift+p'])
  await until(() => has(fixture + '/changed'), 'explicit panel for second tab')
  assert.equal(await has('Rendered heading /open'), false)
  await addLinks(other)
  await until(() => has('Obnovit z karty'), 'second tab ready')
  await inPanel('querySelector("main button").click()')
  await until(() => has('částečná data'), 'new partial evidence')
  await call('Page.bringToFront', {}, subject)
  await until(() => has('Rendered heading /open'), 'stored evidence on return')
  await call('Page.navigate', { url: fixture + '/manual' }, subject)
  await until(() => has(fixture + '/manual'), 'panel follows navigation')
  assert.equal(await has('Rendered heading /open'), false)
  await checkPanelRelevance(app, subject, has, inPanel)
  await settle(app, "chrome.permissions.remove({ origins: ['http://127.0.0.1/*'] })")
  await until(() => has('Povolit přístup'), 'panel observed permission removal')
  assert.equal(await has('Obnovit z karty'), false)
  await until(() => evaluate(inspector, `!!document.querySelector('header [data-site-access] button') &&
    !document.querySelector('[aria-label="Page Inspector"] article')`), 'Inspector hides evidence after permission removal')
  assert(await evaluate(inspector, `!document.querySelector('[aria-label="Page Inspector"] [data-inspect]').disabled`))
  await checkXray(app, panelView)
  console.log('Verified packaged Chrome Side Panel, shortcut, permission grant/removal, refresh, tab switch and navigation.')
}

// Keep a hard cap even when a Chrome protocol request never returns to its 20s polling loop.
async function checkPhase(name, seconds, checks) {
  lastCheckpoint = 'starting ' + name
  let cutoff
  const deadline = new Promise((_, reject) => {
    cutoff = setTimeout(() => reject(new Error(
      `Native Chrome check exceeded its ${seconds}s deadline in ${name} (last checkpoint: ${lastCheckpoint})`
    )), seconds * 1000)
  })
  try {
    await Promise.race([checks(), waitingForBrowser, deadline])
  } finally {
    clearTimeout(cutoff)
  }
}

/** #118: exercise the same controls on isolated data only, at the end of the suite. */
async function checkSettings(url) {
  const app = await newPage(url + '#/settings', url === appUrl)
  const wait = (expr, name) => until(() => evaluate(app, expr), name)
  const click = selector => evaluate(app, `document.querySelector(${JSON.stringify(selector)}).click()`)
  const settings = () => wait("!!document.querySelector('.settings-grid .st-actions button:not(:disabled) + button:not(:disabled)')", 'settings and usage')
  await settings()
  await setViewport(app, { width: 1366, height: 768 })
  assert.deepEqual(await evaluate(app, "Array.from(document.querySelectorAll('.settings-grid h2'), h=>h.innerText)"),
    ['Povolení','Obecné','Data a úložiště','O aplikaci'])
  assert(await evaluate(app, `!document.querySelector('.header-actions [aria-label^=Profil]') &&
    document.querySelector('.settings-grid').getBoundingClientRect().bottom <= document.querySelector('.app-footer').getBoundingClientRect().top`))
  const dialog = 'dialog.settings-dialog[open]'
  const close = async () => {
    await click(dialog + ' footer button')
    await wait(`!document.querySelector('${dialog}')`, 'settings dialog closed')
  }
  await click('.st-stack .st-menu-button')
  await wait("!!document.querySelector('.st-menu:popover-open')", 'custom home menu')
  await click('.st-menu:popover-open button:nth-child(2)')
  await wait("localStorage.getItem('axo.startup') === JSON.stringify('/inspector')", 'saved default screen')
  await evaluate(app, "history.replaceState(null, '', location.pathname)")
  await call('Page.reload', {}, app)
  await wait(`!!document.querySelector('main > section[aria-label="Page Inspector"]')`, 'startup opens saved screen')
  await click('header a[href="#/settings"]')
  await settings()
  await click('.st-stack .panel:last-child .ui-button')
  await wait(`document.querySelector('${dialog} h2')?.textContent === 'Klávesové zkratky'`, 'shortcuts')
  if (url === nativeUrl) await wait(`document.querySelectorAll('${dialog} .st-row').length >= 3`, 'Chrome commands')
  await close()
  await click('.st-stack .st-actions button')
  await wait(`document.querySelector('${dialog} h2')?.textContent === 'Přenos dat AXO'`, 'transfer dialog')
  if (url === nativeUrl) assert(await evaluate(app, "!!document.querySelector('#settings-file')"))
  await close()
  if (url === nativeUrl) {
    await evaluate(app, "location.hash='#/dashboard'")
    await wait("!!document.querySelector('.dashboard')", 'Dashboard for settings')
    await click('.url-trigger')
    await evaluate(app, `(() => {
      const field = document.querySelector('#manual-url')
      const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
      set.call(field, 'https://www.o2.cz/osobni/oneplay/hbo-a-max?private=hidden#test')
      field.dispatchEvent(new Event('input', { bubbles: true }))
    })()`)
    await wait("document.querySelector('.picker-row .picker-sub')?.textContent === 'www.o2.cz/osobni/oneplay/hbo-a-max'", 'masked manual URL suggestion')
    await evaluate(app, `(() => {
      document.querySelector('#manual-url').form.requestSubmit()
    })()`)
    await wait("!!document.querySelector('.db-inspector-target')", 'Inspector empty selection')
    assert(await evaluate(app, `(() => {
      const box = document.querySelector('.dashboard [data-id=inspector] .db-content')
      return box.scrollHeight <= box.clientHeight && box.scrollWidth <= box.clientWidth &&
        // #132: the widget's single primary action asks for access in the same click; no second prompt.
        box.querySelector('.db-primary')?.innerText === 'Povolit a spustit analýzu' &&
        !/private|hidden|#test|Povolit/.test(box.innerText.replace('Povolit a spustit analýzu', '')) && box.querySelectorAll('.db-areas li').length === 6 &&
        box.querySelector('.db-inspector-target').innerText === 'www.o2.cz/osobni/oneplay/hbo-a-max'
    })()`), '1366x768 Inspector overview, no variant, duplicate prompt or overflow')
    assert.equal(await evaluate(app, "document.querySelector('.url-trigger').title"), 'https://www.o2.cz/osobni/oneplay/hbo-a-max')
    assert(await evaluate(app, `[...document.querySelectorAll('.app-header, .dashboard [data-id=preflight]')]
      .every(el => !/private=hidden|#test/.test(el.outerHTML))`), 'no query or fragment in text, tooltip or accessible name')
    assert(!await accessPageOpen(bridgeId))
  }
  await imageTool(app, 'Úpravy')
  await evaluate(app, `(() => {
    const dt = new DataTransfer()
    dt.items.add(new File([Uint8Array.from(atob('${fixturePng.toString('base64')}'), ch=>ch.charCodeAt(0))], 'preserve.png', {type:'image/png'}))
    document.querySelector('[data-editor] .widget').dispatchEvent(new DragEvent('drop',{dataTransfer:dt,bubbles:true}))
  })()`)
  const file = "document.querySelector('[data-editor] select')?.title === 'preserve.png'"
  await wait(file, 'file present')
  const insert = () => settle(app, `new Promise((resolve,reject) => {
    const open = indexedDB.open('axo')
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction(['captures','meta'],'readwrite')
      tx.objectStore('captures').put({pageUrl:'https://test.example/',replacedAt:1})
      tx.objectStore('meta').put({key:'settings-test-keep', value:true})
      tx.oncomplete = () => { db.close(); resolve(true) }
      tx.onabort = () => reject(tx.error)
    }
  })`)
  const grants = () => url === nativeUrl ? settle(app, 'chrome.permissions.getAll()') : null
  const before = await grants()
  const hasCache = async () => (await readDatabase(app, 'axo', ['captures'])).captures.some(c => c.pageUrl === 'https://test.example/')
  await insert()
  await click('header a[href="#/settings"]')
  await settings()
  const clear = async () => {
    await click('.st-stack .st-actions button:nth-child(2)')
    await wait(`!!document.querySelector('${dialog} [data-total]')`, 'clear choices')
    assert.deepEqual(await evaluate(app, `Array.from(document.querySelectorAll('${dialog} input'), i=>i.checked)`), [true,false,false])
  }
  const toggle = i => click(dialog + ' .st-choice:nth-child(' + i + ') input')
  const total = () => evaluate(app, `Number(document.querySelector('${dialog} [data-total]').dataset.total)`)
  const confirm = async () => {
    await click(dialog + ' footer button:last-child')
    await wait(`!document.querySelector('${dialog}')`, 'clear confirmed')
  }
  await clear()
  const cache = await total()
  assert(cache > 0)
  await toggle(2)
  assert.equal(await total(), cache + fixturePng.length)
  await close()
  assert(await hasCache())
  await clear()
  await confirm()
  assert(!await hasCache())
  assert(await evaluate(app, file + " && !!localStorage.getItem('axo.startup')"))
  await insert()
  await clear()
  await toggle(1)
  assert.equal(await total(), 0)
  assert(await evaluate(app, `document.querySelector('${dialog} footer button:last-child').disabled`))
  await toggle(3)
  await confirm()
  assert(await hasCache())
  assert(await evaluate(app, file + " && !localStorage.getItem('axo.startup')"))
  await clear()
  await toggle(1)
  await toggle(2)
  await confirm()
  assert(await hasCache())
  assert(!await evaluate(app, file))
  assert((await readDatabase(app, 'axo', ['meta'])).meta.some(m=>m.key==='settings-test-keep'))
  assert.deepEqual(await grants(), before)
  console.log('Verified Settings home after restart, shortcuts, transfer, cancellation, exact totals and isolated cache/files/layout deletion.')
}

async function checkCollectorPrivacy(path) {
  const native = Boolean(path)
  const code = await bundle('scripts/collector-privacy-check.ts', 'privacy')
  const open = async () => {
    const app = native ? await newPage(nativeUrl + '?transfer') : await newPage(appUrl + 'next/?transfer', true)
    await until(() => evaluate(app, '!!document.querySelector("fieldset")'), 'transfer ready')
    await evaluate(app, code)
    return app
  }
  const app = await open()
  const subject = await newPage(fixture + '/open')
  await until(() => evaluate(subject, 'document.readyState === "complete"'), 'synthetic DOM')
  const rendered = await settle(subject, `(async () => { ${code}; return privacy.rendered() })()`)
  const live = await settle(app, `privacy.storeRendered(${JSON.stringify(rendered.data)})`)
  const result = await settle(app, 'privacy.inspect()')
  const db = await readDatabase(app, 'axo', ['pages', 'collections', 'occurrences', 'assets', 'captures', 'meta'])
  const probes = value => [...new Set(JSON.stringify(value).match(/Probe[A-Za-z]+/g) ?? [])]
  const found = Object.fromEntries(Object.entries({ ...db, rendered, live, ...result }).map(([k,v]) => [k,probes(v)]).filter(([,v]) => v.length))
  assert.deepEqual(found, {}, 'protected values in the data flow')
  assert.equal(result.privateReport.occurrences, 0)
  assert.equal(result.privateRows.length, 0)
  for (const word of ['PublicSEO','PublicArticle','PublicEnd','PublicMenu','PublicHeading','PublicSection','PublicAlt','PublicProduct','349']) {
    assert(result.csv.includes(word), 'missing from search CSV: ' + word)
    assert(result.file.includes(word), 'missing from transfer: ' + word)
  }
  for (const data of [rendered.data, result.history.collections[0].data]) {
    assert.equal(data.description, 'PublicDescription')
    assert.equal(data.diagnostics.invalidJson, 1)
    assert.equal(data.structured.length, 1)
    const product = JSON.parse(data.structured[0])
    const prose = 'Proč O₂? (nebo ne?) Opravdu?! Volejte (zdarma?) 800 02 02 02 Ceny?Ne Kód a#b'
    const proof = await evaluate(app, `privacy.pairing(${JSON.stringify(data.structured)})`)
    assert.deepEqual([product.image, product.potentialAction.target, product.seller['@id'], proof, data.headings[2].text,
      data.linkDetails[1].anchor, result.page.alts.includes(prose), result.page.sections.some(s => s.text.includes(prose))],
    ['https://www.o2.cz/osobni/-a377167?field=data&_linka=a1388137', 'https://www.o2.cz/vyhledavani?query={search_term_string}',
      'https://www.o2.cz/#organization', '@id', prose, prose, true, true])
    assert.equal(product.name, 'PublicProduct #1')
    assert.equal(product.description, 'PublicInfo (https://www.o2.cz/path)')
    assert.match(product.brand['@id'], /^_:axo\d+$/)
    assert.equal(product.brand['@id'], product.manufacturer['@id'])
    assert.notEqual(product.brand['@id'], product.offers[0]['@id'])
    assert.equal(product.manufacturer.name, 'PublicBrand')
    assert.equal(product.offers[0].price, 349)
    assert.equal(product.offers[0].url, 'https://www.o2.cz/public?page=3')
    assert.equal(data.headings[0].textUnavailable, true)
    assert.equal(data.headings[1].text, 'PublicHeading')
    assert.equal(data.linkDetails[0].anchor, 'PublicLink')
  }
  assert.equal(rendered.data.controls[0].nameSource, 'withheld')
  assert(live.occurrences.some(row => row.alt === 'PublicAlt'), 'public ALT retained on a live asset')
  const legacy = await settle(app, 'privacy.legacy()')
  assert.deepEqual(probes(legacy), [], 'unverified cache, preview, export, error and partial rebuild')
  assert.equal(legacy.page.status, 'pending')
  assert.equal(legacy.before.collections[0].data, undefined)
  const older = JSON.parse(JSON.parse(legacy.file).data).tables.collections.find(c => c.url.endsWith('/privacy-legacy'))
  assert.equal(older.data.canonical, 'https://www.o2.cz/privacy-legacy?page=4')
  assert.equal(legacy.report.searched, 0)
  assert.equal(legacy.rebuilt.sections[0].text, 'Rebuilt')
  assert.equal(legacy.rebuilt.structured.length, 19)
  assert.equal(legacy.after.collections[0].data.reliability, 'partial')
  assert(legacy.after.collections[0].data.diagnostics.incomplete.includes('structured'))
  const mixed = await settle(app, 'privacy.mixedKeys()')
  assert.deepEqual(probes(mixed), [])
  assert.deepEqual(mixed.report, result.report)
  assert.equal(mixed.omitted, 3)
  assert.equal(mixed.plan.omitted, 3)
  for (const list of [mixed.pages, JSON.parse(JSON.parse(mixed.file).data).tables.pages]) {
    const restored = list.filter(p => p.url.startsWith('https://www.o2.cz/osobni/q'))
    assert.deepEqual(restored.map(p => p.url), ['https://www.o2.cz/osobni/q', 'https://www.o2.cz/osobni/q?'])
    assert(restored.every(p => p.status === 'pending' && p.needsRefresh))
  }
  if (native) assert.equal((await call('Extensions.loadUnpacked', { path })).id, bridgeId)
  const restarted = await open()
  const reopened = await settle(restarted, 'privacy.afterRestart()')
  assert.deepEqual(reopened.report, result.report)
  assert.deepEqual(probes(reopened), [], 'history and export remain protected on restart')
  assert.equal(reopened.history.occurrences[0].alt, null)
  console.log('Verified Collector protection in IndexedDB, DOM, served HTML, search, CSV, transfer and reopening.')
}

async function checkCoverage() {
  const subject = await newPage(fixture + '/open')
  await until(() => evaluate(subject, 'document.readyState === "complete"'), 'coverage fixture')
  const code = await bundle('scripts/collector-coverage-check.ts', 'coverageCheck')
  await evaluate(subject,code)
  const file = await settle(subject,'coverageCheck.run()')
  const rows = JSON.parse(JSON.parse(file).data).tables.collections
  assert.equal(rows.find(r => r.url.endsWith('/mixed') && r.method === 'rendered-dom').data.offerCards[0].coverage.features.total,25)
  assert.equal(rows.find(r => r.url.endsWith('/mixed') && r.method === 'served-html').data.diagnostics.coverage.backgrounds.state,'unavailable')
  await call('Page.reload', {}, subject)
  await until(() => evaluate(subject, 'document.readyState === "complete" && typeof coverageCheck === "undefined"'), 'coverage reload')
  await evaluate(subject,code)
  assert.equal(await settle(subject,'coverageCheck.reopened()'), true)
  await call('Target.closeTarget', { targetId:(await call('Target.getTargetInfo', {}, subject)).targetInfo.targetId })
  console.log('Verified D2–D4 boundaries, per-card scope, mixed DOM/HTML, Inspector, Dashboard, legacy data, occurrences and transfer.')
  return file
}

function focusedChecks() {
  if (process.env.AXO_COVERAGE_ONLY) return checkCoverage
  if (process.env.AXO_PRIVACY_ONLY) return checkCollectorPrivacy
  if (process.env.AXO_SETTINGS_ONLY) return async () => {
    await checkSiteAccessLifecycle()
    await checkSettings(appUrl)
    await checkLayout()
  }
  if (process.env.AXO_RC_STAGE) return async () => {
    // #135: keep the intercepted tab open across the existing unpacked-extension reload.
    const stage = process.env.AXO_RC_STAGE
    const url = 'https://www.o2.cz' + faqPath
    if (stage === 'candidate') {
      xrayFixtureSession = await newPage('about:blank')
      await call('Fetch.enable', {patterns:[{urlPattern:'*'}]}, xrayFixtureSession)
      await call('Page.navigate',{url},xrayFixtureSession)
      await until(() => evaluate(xrayFixtureSession,`location.href===${JSON.stringify(url)} && document.readyState==='complete'`),'HBO before reload')
      await evaluate(xrayFixtureSession,'window.axoBeforeReload=true')
    }
    await checkReleaseProfile({ root: process.env.AXO_RC_ROOT, stage,
      nativeUrl, bridgeId, version: manifest.version, trustedClick, newTab, newPage, call, evaluate, settle, until, allowSite, readDatabase })
    if (stage !== 'candidate') return
    const app = await newPage(nativeUrl)
    await until(() => evaluate(app,'!!document.querySelector("header nav")'),'candidate ready')
    const tab = await settle(app,`chrome.tabs.query({}).then(ts=>ts.find(t=>t.url===${JSON.stringify(url)}))`)
    const launch = () => settle(app,`chrome.runtime.sendMessage({type:'AXO_XRAY_LAUNCH',id:${tab.id},windowId:${tab.windowId},url:${JSON.stringify(url)}})`)
    assert.equal(await launch(),false,'reload cannot grant new access')
    await call('Page.bringToFront',{},app)
    await allowSite(app,url,'session')
    for (let i=0;i<2;i++) {
      assert(await launch(),'launch after reload and repeat')
      assert(await evaluate(xrayFixtureSession,`window.axoBeforeReload && !!document.querySelector('[aria-label="AXO X-Ray"]:popover-open')`))
      await settle(app,`chrome.runtime.sendMessage({type:'AXO_XRAY_STOP',id:${tab.id}})`)
      await until(() => evaluate(xrayFixtureSession,`!document.querySelector('[aria-label="AXO X-Ray"]')`),'X-Ray stopped after update')
    }
    console.log('Verified X-Ray on the same intercepted HBO document across extension reload, denial, grant and repeated launch.')
  }
  if (process.env.AXO_COLOR_SAFE_ONLY) return checkMacColorHistory
  if (process.env.AXO_PREFLIGHT_ONLY) return async () => {
    await checkRealTariffs()
    return checkPreflightRules(await newPage('about:blank'))
  }
  if (process.env.AXO_PANEL_ONLY) return checkSidePanel
  if (process.env.AXO_CORE_ONLY) return async () => {
    await checkTransfer()
    await checkConverter(nativeUrl)
    await checkEditor(nativeUrl)
    await checkQr({ appUrl: nativeUrl, profile, newPage, evaluate, call, until, trustedClick, openTool })
    await checkSettings(nativeUrl)
  }
  if (process.env.AXO_LEGACY_BRIDGE) return checkLegacyVisibility
  if (process.env.AXO_PUBLIC_IMAGES) return checkPublicImages
  if (process.env.AXO_PUBLIC_IDS) return checkPublicIdentifiers
  if (process.env.AXO_SCREENSHOT_ONLY) return async () => {
    await checkScreenshots()
    await checkMacColorHistory()
    await checkScreenshotRaces()
    await checkColorPicker()
    await checkSiteAccess()
    return checkColorPickerOnTab()
  }
  if (process.env.AXO_EDITOR_ONLY) return checkEditor
  if (process.env.AXO_DATA_ONLY) return checkDataOnly
  if (process.env.AXO_QR_ONLY) return () => checkQr({ appUrl, profile, newPage, evaluate, call, until, trustedClick, openTool })
  if (process.env.AXO_CONVERTER_ONLY) return checkConverter
}

try {
  const focused = focusedChecks()
  if (focused) {
    // #94 I11: only the standalone screenshot suite also renders pages still settling at three widths (one image
    // answered after 6 s, one never, and a stop during the walk); it gets 180 s. Every other focused suite keeps 120 s.
    await checkPhase('focused suite', process.env.AXO_SCREENSHOT_ONLY ? 180 : 120, focused)
  } else {
    // QR decoding varies with runner speed. Budget the tools separately so the full
    // Data Bridge flow always gets its own deadline, in the same Chrome session.
    await checkPhase('tools', 60, async () => {
      await checkConverter()
      await checkHeaderClock()
      await checkRoutes()
      await checkLayout()
      await checkQr({ appUrl, profile, newPage, evaluate, call, until, trustedClick, openTool })
      await checkEditor()
    })
    await checkPhase('Data Bridge', 120, run)
  }
} catch (error) {
  if (process.env.GITHUB_ACTIONS) {
    console.error(`::error::${String(error).replace(/[\r\n]+/g, ' ')}`)
  }
  throw error
} finally {
  if (process.env.AXO_RC_STAGE && browser.exitCode === null && !browser.signalCode) void call('Browser.close').catch(() => {})
  else browser.kill('SIGTERM')
  await closed
  await new Promise((done) => server.close(done))
  await rm(profile, { recursive: true, force: true, maxRetries: 3 })
}
