import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

/** One real Chrome process per stage. The shell driver owns the synthetic profile and cold backup. */
export async function checkReleaseProfile({ root, stage, nativeUrl, bridgeId, version, trustedClick, newTab, newPage, call, evaluate, settle, until, allowSite, readDatabase }) {
  // Install once. Loading the directory via Extensions.loadUnpacked again is another install,
  // not the user's chrome://extensions reload of an already registered extension.
  const manager = await newPage('chrome://extensions')
  const registered = () => settle(manager, `chrome.developerPrivate.getExtensionsInfo().then(list =>
    list.filter(item => item.id === '${bridgeId}').map(({ id, version, state }) => ({ id, version, state })))`)
  await until(() => evaluate(manager, 'Boolean(chrome.developerPrivate)'), 'extension manager')
  if (stage === 'baseline') {
    await settle(manager, 'chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true })')
    const load = 'document.querySelector("extensions-manager")?.shadowRoot?.querySelector("extensions-toolbar")?.shadowRoot?.querySelector("#loadUnpacked")'
    await until(() => evaluate(manager, `Boolean(${load}?.getBoundingClientRect().width)`), 'Load unpacked button')
    const click = trustedClick(manager, load)
    const picker = () => {
      try {
        return execFileSync('xdotool', ['search', '--onlyvisible', '--name', '([Dd]irectory|[Ff]older)'],
          { encoding: 'utf8' }).trim().split('\n').at(-1)
      } catch { return undefined }
    }
    await until(picker, 'native extension directory picker')
    execFileSync('xdotool', ['windowfocus', picker()])
    // GTK opens on Recent. Its slash shortcut switches to Browse and starts an absolute pathname.
    await delay(500)
    execFileSync('xdotool', ['key', '--clearmodifiers', 'slash'])
    await delay(350)
    execFileSync('xdotool', ['type', '--clearmodifiers', join(root, 'install').slice(1)])
    await delay(800)
    // Return accepts GTK's filename completion. Click the chooser's Open action to submit the folder.
    const window = picker()
    const geometry = execFileSync('xdotool', ['getwindowgeometry', '--shell', window], { encoding: 'utf8' })
    const width = Number(geometry.match(/^WIDTH=(\d+)/m)[1])
    const height = Number(geometry.match(/^HEIGHT=(\d+)/m)[1])
    execFileSync('xdotool', ['mousemove', '--window', window, String(width - 45), String(height - 20), 'click', '1'])
    await click
    await until(async () => (await registered()).length > 0, 'persistent unpacked install')
  } else {
    const [existing] = await registered()
    assert.equal(existing?.id, bridgeId, 'existing registration before reload')
    console.log(`Existing registration before ${stage}: v${existing.version}, ${existing.state}`)
    await settle(manager, `chrome.developerPrivate.reload('${bridgeId}', { failQuietly: true })`)
  }
  const app = await newTab()
  try {
    const navigation = await call('Page.navigate', { url: nativeUrl }, app)
    if (navigation.errorText) throw new Error(`Native app navigation failed: ${navigation.errorText}`)
    await until(() => evaluate(app, 'Boolean(document.querySelector("header nav"))'), 'installed native app')
  } catch (error) {
    // Limit diagnostics to the test frame and known boot errors. Preserve the original failure.
    console.error(`Native app startup failed during ${stage}: ${error.message}`)
    const [frame, registration, documentState] = await Promise.allSettled([
      call('Page.getFrameTree', {}, app).then(({ frameTree }) => frameTree.frame.url.split(/[?#]/)[0]),
      registered(),
      evaluate(app, `(() => {
        const message = document.querySelector('#root > p')?.textContent ?? ''
        return { readyState: document.readyState, nav: !!document.querySelector('header nav'),
          bootError: message.startsWith('Otevření dat selhalo.') ? 'database open failed' :
            message.startsWith('Index obsahuje adresu s nepovolenými parametry.') ? 'unsafe index' : null }
      })()`),
    ])
    const value = observation => observation.status === 'fulfilled' ? observation.value : 'unavailable'
    console.error('Native app startup', { stage, frame: value(frame), registration: value(registration), document: value(documentState) })
    throw error
  }
  const baseline = stage === 'baseline'
  const candidate = stage === 'candidate'
  const installed = await evaluate(app, 'chrome.runtime.getManifest().version')
  assert.equal(installed, candidate ? version : '0.6.0')
  const stores = ['pages', 'assets', 'occurrences', 'captures', 'meta']
  const preference = 'axo.color-picker.history'
  const history = JSON.stringify([{ id: 'release-fixture', hex: '#abc123', at: 1 }])
  const url = 'https://example.test/rc'
  const permission = origin => settle(app, `chrome.permissions.contains({ origins: [${JSON.stringify(origin)}] })`)
  if (baseline) {
    const rows = {
      pages: { url, title: 'Release fixture', origin: 'custom', status: 'ok', meta: [{ name: 'canonical', value: url + '?page=2&opaque=fixture24' }] },
      assets: { id: 'release-image', key: 'release-image', domain: 'example.test', identity: 'derived', identitySource: 'url', type: 'image', url: url + '.png', source: 'dom', firstSeenAt: 1, lastSeenAt: 1 },
      captures: { pageUrl: url, replacedAt: 1 },
      occurrences: { pageUrl: url, assetId: 'release-image', ordinal: 0, channel: 'page', kind: 'image', position: 0, domain: 'example.test', alt: 'RC', source: 'dom', seenAt: 1 },
      meta: { key: 'search.state', value: { sitemaps: [], updatedAt: 1 } },
    }
    await settle(app, `new Promise((resolve, reject) => {
      const req = indexedDB.open('axo')
      req.onerror = () => reject(req.error)
      req.onsuccess = () => {
        const db = req.result, rows = ${JSON.stringify(rows)}
        const tx = db.transaction(Object.keys(rows), 'readwrite')
        for (const [table,row] of Object.entries(rows)) tx.objectStore(table).put(row)
        tx.oncomplete = () => { db.close(); resolve(true) }
        tx.onabort = () => reject(tx.error)
      }
    })`)
    await evaluate(app, `localStorage.setItem('${preference}', '${history}')`)
    await allowSite(app, 'http://localhost', 'persistent')
    await allowSite(app, 'http://127.0.0.1', 'session')
    assert(await permission('http://127.0.0.1/*'))
    await writeFile(join(root, 'expected.json'), JSON.stringify(await readDatabase(app, 'axo', stores)))
  }
  assert(await permission('http://localhost/*'), 'persistent grant')
  if (!baseline) await until(async () => !(await permission('http://127.0.0.1/*')), 'session grant expired')
  const expected = JSON.parse(await readFile(join(root, 'expected.json'), 'utf8'))
  if (candidate) expected.pages.find(p => p.url === url).meta[0].value = url + '?page=2'
  assert.deepEqual(await readDatabase(app, 'axo', stores), expected)
  assert.equal(await evaluate(app, `localStorage.getItem('${preference}')`), history)
  console.log(`Verified ${stage} v${installed}, extension ID ${bridgeId}, five stores, preference and native grants.`)
}
