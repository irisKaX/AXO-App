import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import jsQR from 'jsqr'

export async function checkQr({ appUrl, profile, newPage, evaluate, call, until, trustedClick, openTool }) {
  const app = await newPage(appUrl, true)
  const button = (label) => `[...document.querySelectorAll('button')]
    .find(button => button.getClientRects().length && button.textContent.trim() === ${JSON.stringify(label)})`
  const click = (label) => evaluate(app, `${button(label)}.click()`)
  const field = (label) => `[...document.querySelectorAll('[aria-label="QR generátor"] label')]
    .find(label => label.textContent.trim().startsWith(${JSON.stringify(label)}))?.control`
  const set = (expression, value) => evaluate(app, `(() => {
    const field = ${expression}
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value').set.call(field, ${JSON.stringify(value)})
    field.dispatchEvent(new Event('input', { bubbles: true }))
  })()`)
  const setField = (label, value) => set(field(label), value)
  const image = 'img[alt="Vygenerovaný QR kód"]'
  const source = () => evaluate(app, `document.querySelector('${image}')?.src`)
  async function decode(expected, expression = `document.querySelector('${image}').src`, dimensions, expectBlueLogo = false) {
    const { result, exceptionDetails } = await call('Runtime.evaluate', {
      expression: `(async () => {
        const image = new Image()
        image.src = ${expression}
        await image.decode()
        const canvas = document.createElement('canvas')
        const scale = Math.min(1, 540 / Math.max(image.naturalWidth, image.naturalHeight))
        canvas.width = Math.round(image.naturalWidth * scale)
        canvas.height = Math.round(image.naturalHeight * scale)
        const context = canvas.getContext('2d')
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        const alpha = context.getImageData(0, 0, 1, 1).data[3]
        context.globalCompositeOperation = 'destination-over'
        context.fillStyle = '#fff'
        context.fillRect(0, 0, canvas.width, canvas.height)
        const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
        let bytes = ''
        for (let i = 0; i < data.length; i += 8192) bytes += String.fromCharCode(...data.subarray(i, i + 8192))
        return { width: canvas.width, height: canvas.height, data: btoa(bytes), alpha,
          natural: [image.naturalWidth, image.naturalHeight] }
      })()`,
      awaitPromise: true, returnByValue: true,
    }, app)
    assert(!exceptionDetails, exceptionDetails?.exception?.description)
    const { width, height, data, natural, alpha } = result.value
    if (dimensions) assert.deepEqual(natural, dimensions)
    const pixels = new Uint8ClampedArray(Buffer.from(data, 'base64'))
    assert.equal(jsQR(pixels, width, height)?.data, expected)
    if (expectBlueLogo) {
      const center = Math.floor(height / 2) * width + Math.floor(width / 2)
      const row = pixels.subarray((center - 30) * 4, (center + 30) * 4)
      assert(row.some((value, index) => index % 4 === 2 && value > 200 && row[index - 1] < 130 && row[index - 2] < 70),
        'O2 blue pixels rendered in the center while the QR modules are dark gray')
    }
    return alpha
  }

  await until(() => evaluate(app, 'Boolean(document.querySelector("main > .dashboard"))'), 'QR app loaded')
  await openTool(app, 'QR')
  assert.equal(await evaluate(app, `document.querySelector('main nav a[href="#/tools/qr"]').getAttribute('aria-current')`), 'page')
  const selectedTab = () => evaluate(app, 'document.querySelector(\'[aria-labelledby="qr-type-label"] [aria-selected="true"]\')?.textContent.trim()')
  assert.equal(await selectedTab(), 'URL')
  await evaluate(app, 'document.getElementById("qr-type-tab-0").focus()')
  for (const [key, expected] of [['ArrowRight', 'Text'], ['End', 'E-mail'], ['ArrowRight', 'URL'], ['Home', 'URL']]) {
    await call('Input.dispatchKeyEvent', { type: 'keyDown', key }, app)
    await call('Input.dispatchKeyEvent', { type: 'keyUp', key }, app)
    assert.equal(await selectedTab(), expected)
    assert.equal(await evaluate(app, 'document.activeElement.textContent.trim()'), expected)
  }
  assert.equal(await evaluate(app, `${button('Použít URL z lišty')}.disabled`), true)

  const fixtures = [
    { type: 'URL', field: 'URL', value: 'example.com/qr?ok=1', expected: 'https://example.com/qr?ok=1' },
    { type: 'Text', field: 'Text', value: 'Příliš žluťoučký kůň\n🦊', expected: 'Příliš žluťoučký kůň\n🦊' },
    { type: 'Telefon', field: 'Telefonní číslo', value: '+420 123 456 789', expected: 'tel:+420123456789' },
    { type: 'SMS', field: 'Telefonní číslo', value: '+420 987 654 321', message: 'Ahoj & #?',
      expected: 'sms:+420987654321?body=Ahoj%20%26%20%23%3F' },
    { type: 'E-mail', field: 'E-mailová adresa', value: 'axo+qr@example.com', subject: 'QR & test', message: 'Příloha?',
      expected: 'mailto:axo%2Bqr@example.com?subject=QR%20%26%20test&body=P%C5%99%C3%ADloha%3F' },
  ]
  const styles = ['Klasický', 'Zaoblený', 'Tečkovaný', 'Elegantní', 'O2 Brand']
  for (const fixture of fixtures) {
    await click(fixture.type)
    assert.equal(await selectedTab(), fixture.type)
    await setField(fixture.field, fixture.value)
    if (fixture.subject) await setField('Předmět', fixture.subject)
    if (fixture.message) await setField('Zpráva', fixture.message)
    const sources = new Set()
    for (const style of styles) {
      await click(style)
      assert.equal(await evaluate(app, `${button(style)}.getAttribute('aria-pressed')`), 'true')
      const svg = decodeURIComponent((await source()).split(',')[1])
      if (style === 'O2 Brand') assert(svg.includes('href="data:image/svg+xml;base64,'))
      sources.add(svg)
      await decode(fixture.expected)
    }
    assert.equal(sources.size, styles.length)
  }
  await setField('Barva kódu', '#171717')
  await decode(fixtures.at(-1).expected, undefined, undefined, true)

  for (const fixture of fixtures) {
    await click(fixture.type)
    assert.equal(await evaluate(app, `${field(fixture.field)}.value`), fixture.value)
    if (fixture.message) assert.equal(await evaluate(app, `${field('Zpráva')}.value`), fixture.message)
    if (fixture.subject) assert.equal(await evaluate(app, `${field('Předmět')}.value`), fixture.subject)
  }

  await click('URL')
  await evaluate(app, 'document.querySelector(".url-trigger").click()')
  await set('document.querySelector("#manual-url")', 'https://example.org/from-header')
  await click('Use URL')
  assert.equal(await evaluate(app, `document.querySelector('main nav a[href="#/tools/qr"]').getAttribute('aria-current')`), 'page')
  await click('Použít URL z lišty')
  const expected = 'https://example.org/from-header'
  await decode(expected)

  await click('Klasický')
  await setField('Barva kódu', '#eeeeee')
  assert((await evaluate(app, 'document.querySelector("main").textContent')).includes('Nízký kontrast'))
  await setField('Barva kódu', '#13273a')
  await setField('Barva pozadí', '#fafafa')
  await setField('Okraj (moduly)', '0')
  assert((await evaluate(app, 'document.querySelector("main").textContent')).includes('zvětšen na 4 moduly'))
  const minimum = await source()
  await setField('Okraj (moduly)', '12')
  assert.notEqual(await source(), minimum)
  await evaluate(app, `${field('Oříznout na ochranný okraj')}.click()`)
  assert.equal(await source(), minimum)
  await evaluate(app, `${field('Průhledné pozadí')}.click()`)
  await setField('Šířka', '640')
  await setField('Výška', '480')
  await setField('Název souboru', 'qr-ověření')
  await evaluate(app, `(() => {
    const field = ${field('Vlastní logo')}
    const files = new DataTransfer()
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="15" fill="red"/></svg>'
    files.items.add(new File([svg], 'logo.svg', { type: 'image/svg+xml' }))
    field.files = files.files
    field.dispatchEvent(new Event('change', { bubbles: true }))
  })()`)
  await until(async () => decodeURIComponent((await source()).split(',')[1]).includes('href="data:image/png;base64,'), 'custom logo rendered')
  await setField('Velikost loga', '32')
  assert((await evaluate(app, 'document.querySelector("main").textContent')).includes('omezena na 20 %'))
  assert.equal(await decode(expected, undefined, [640, 480]), 0)

  const downloads = join(profile, 'qr-downloads')
  await mkdir(downloads)
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads })
  for (const [format, mime] of [['png', 'image/png'], ['svg', 'image/svg+xml'], ['webp', 'image/webp']]) {
    await click(`Stáhnout ${format.toUpperCase()}`)
    let file
    await until(async () => {
      file = await readFile(join(downloads, `qr-ověření.${format}`)).catch(() => undefined)
      return file?.length > 0
    }, `QR ${format} downloaded`)
    if (format === 'svg') assert.equal(file.toString(), decodeURIComponent((await source()).split(',')[1]))
    if (format === 'png') assert.equal(file.subarray(1, 4).toString(), 'PNG')
    if (format === 'webp') assert.equal(file.subarray(8, 12).toString(), 'WEBP')
    assert.equal(await decode(expected, JSON.stringify(`data:${mime};base64,${file.toString('base64')}`), [640, 480]), 0)
    console.log(`Verified downloaded qr-ověření.${format}, ${file.length} bytes, decoded 640 × 480.`)
  }

  await call('Page.bringToFront', {}, app)
  await call('Browser.grantPermissions', { origin: await evaluate(app, 'location.origin'), permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] })
  await evaluate(app, `${button('Kopírovat obrázek')}.scrollIntoView()`)
  await trustedClick(app, button('Kopírovat obrázek'))
  await until(() => evaluate(app, `document.querySelector('[aria-label="QR generátor"] [role=status]')?.textContent.includes("zkopírován")`),
    'real QR clipboard write')
  const clipboard = `URL.createObjectURL(await (await navigator.clipboard.read())[0].getType('image/png'))`
  assert.equal(await decode(expected, clipboard, [640, 480]), 0)

  assert.equal(await evaluate(app, `Boolean(${button('Otevřít v konvertoru')})`), false)
  await click('Otevřít v editoru')
  await until(() => evaluate(app, 'document.querySelector("[role=tabpanel]:not([hidden])")?.textContent.includes("qr-ověření.png · 640 × 480 px")'), 'QR delivered to editor')
  await openTool(app, 'QR')
  await click('Obnovit výchozí nastavení')
  assert.equal(await evaluate(app, `${field('Šířka')}.value`), '1024')
  assert.equal(await evaluate(app, `${button('Klasický')}.getAttribute('aria-pressed')`), 'true')
  await decode(expected, undefined, [1024, 1024])
  await call('Emulation.setDeviceMetricsOverride', {
    width: 360, height: 800, deviceScaleFactor: 1, mobile: false,
  }, app)
  assert.equal(await evaluate(app, `document.querySelector('main > section:not([hidden])')?.getAttribute('aria-label')`), 'QR generátor')
  const [pageWidth, viewportWidth] = await evaluate(app, '[document.documentElement.scrollWidth, innerWidth]')
  assert(pageWidth <= viewportWidth, `QR layout overflowed the mobile viewport (${pageWidth}px > ${viewportWidth}px)`)
  const tabs = await evaluate(app, `[...document.querySelectorAll('[aria-labelledby="qr-type-label"] [role=tab]')].map(tab => {
    const { top, width } = tab.getBoundingClientRect()
    return { top, width, label: tab.textContent.trim(), icon: Boolean(tab.querySelector('svg')) }
  })`)
  assert.deepEqual(tabs.map(({ label }) => label), fixtures.map(({ type }) => type))
  assert(tabs.every(({ top, width, icon }) => top === tabs[0].top && Math.abs(width - tabs[0].width) < 1 && icon))
  console.log('Decoded all 25 QR combinations and exports. Verified type tabs, retained fields, clipboard PNG and editor transfer.')
}
