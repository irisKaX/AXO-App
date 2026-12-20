import assert from 'node:assert/strict'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import jsQR from 'jsqr'

export async function checkQr({ appUrl, profile, newPage, evaluate, call, until, trustedClick, openTool }) {
  const app = await newPage(appUrl, true)
  const button = (label) => `[...document.querySelectorAll('button')]
    .find(button => button.getClientRects().length && button.textContent.trim() === ${JSON.stringify(label)})`
  const click = (label) => evaluate(app, `${button(label)}.click()`)
  async function chooseStyle(label) {
    await click('Styly')
    if (!await evaluate(app, `Boolean(${button(label)})`)) {
      await evaluate(app, `document.querySelector('.qr-bar .qr-pages button:not(:disabled)').click()`)
    }
    await click(label)
  }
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
      // Some QR versions require an alignment pattern in the exact center.
      const blue = pixels.filter((value, i) => {
        const x = (i >> 2) % width, y = Math.floor((i >> 2) / width)
        return i % 4 === 2 && value > 200 && pixels[i - 1] < 130 && pixels[i - 2] < 70 &&
          Math.abs(x - width / 2) < width / 8 && Math.abs(y - height / 2) < height / 4
      })
      assert(blue.length > 50, 'blue O₂ paths are visible against dark gray QR modules')
    }
    return alpha
  }

  await until(() => evaluate(app, 'Boolean(document.querySelector("main .dashboard"))'), 'QR app loaded')
  await openTool(app, 'QR')
  assert.equal(await evaluate(app, 'location.hash'), '#/tools/qr')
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

  assert.equal(await source(), undefined)
  assert.equal(await evaluate(app, `${button('Stáhnout PNG')}.disabled`), true)
  assert.equal(await evaluate(app, `!!document.querySelector('[aria-label="QR generátor"] input[type=file]')`), false)
  const layout = async () => assert(await evaluate(app, `(() => {
    const qr = document.querySelector('[aria-label="QR generátor"]')
    // #103: the title sits in the screen's title band; template B holds two equally tall panels.
    const [left, right] = [...qr.querySelectorAll(':scope > .screen-body > .layout-split > .panel')].map(card => card.getBoundingClientRect())
    const title = qr.querySelector(':scope > .screen-header h1')
    const gutter = parseFloat(getComputedStyle(document.querySelector('main')).paddingLeft)
    const dock = document.querySelector('nav.dock').getBoundingClientRect()
    return title.textContent === 'QR Generátor' && title.getBoundingClientRect().left === left.left &&
      Math.abs(left.left - gutter) < 1 && Math.abs(document.documentElement.clientWidth - right.right - gutter) < 1 &&
      left.top === right.top && left.bottom === right.bottom && right.bottom <= dock.top
  })()`), 'QR title and equal panels follow AXO gutters and stay above the dock')
  for (const [width, height] of [[1865, 1000], [1366, 768]]) {
    await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, app)
    await layout()
  }
  await evaluate(app, `document.querySelector('[aria-label="Další styl"]').click()`)
  assert.equal(await evaluate(app, `${button('O₂ Signature')}.getAttribute('aria-pressed')`), 'true')
  await click('Obnovit')
  const fixtures = [
    { type: 'URL', field: 'URL', value: 'example.com/qr?ok=1', expected: 'https://example.com/qr?ok=1' },
    { type: 'Text', field: 'Text', value: 'Příliš žluťoučký kůň\n🦊', expected: 'Příliš žluťoučký kůň\n🦊' },
    { type: 'Telefon', field: 'Telefonní číslo', value: '+420 123 456 789', expected: 'tel:+420123456789' },
    { type: 'SMS', field: 'Telefonní číslo', value: '+420 987 654 321', message: 'Ahoj & #?',
      expected: 'sms:+420987654321?body=Ahoj%20%26%20%23%3F' },
    { type: 'E-mail', field: 'E-mailová adresa', value: 'axo+qr@example.com', subject: 'QR & test', message: 'Příloha?',
      expected: 'mailto:axo%2Bqr@example.com?subject=QR%20%26%20test&body=P%C5%99%C3%ADloha%3F' },
  ]
  const styles = ['Klasický černý', 'Jemně zaoblený', 'Kruhové body', 'Tekutý propojený',
    'Geometrický', 'Minimální pixel', 'Organický', 'O₂ Signature']
  for (const fixture of fixtures) {
    await click(fixture.type)
    assert.equal(await selectedTab(), fixture.type)
    assert.equal(await evaluate(app, `${field(fixture.field)}.value`), '')
    assert(await evaluate(app, `${field(fixture.field)}.placeholder`))
    await setField(fixture.field, fixture.value)
    await layout()
    if (fixture.subject) await setField('Předmět', fixture.subject)
    if (fixture.message) await setField('Zpráva', fixture.message)
    const sources = new Set()
    for (const style of styles) {
      await chooseStyle(style)
      assert.equal(await evaluate(app, `${button(style)}.getAttribute('aria-pressed')`), 'true')
      const svg = decodeURIComponent((await source()).split(',')[1])
      if (style === 'O₂ Signature') {
        assert(svg.includes('clip0_73_1730') && svg.includes('viewBox="0 0 200 197"'))
        await click('Logo')
        await click('Bílé na modré')
        assert(decodeURIComponent(await source()).includes('clip0_73_1752'))
        await decode(fixture.expected)
        await click('Modré na bílé')
      }
      sources.add(svg)
      await decode(fixture.expected)
    }
    assert.equal(sources.size, styles.length)
  }
  await click('Barvy')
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
  await evaluate(app, 'document.querySelector(".url-dialog form").requestSubmit()')
  assert.equal(await evaluate(app, 'location.hash'), '#/tools/qr')
  await click('Použít URL z lišty')
  const expected = 'https://example.org/from-header'
  await decode(expected)

  await chooseStyle('O₂ Aurora')
  await click('Vzory')
  await click('Sloupky')
  await click('Rohy')
  await evaluate(app, `document.querySelector('[aria-label="Rámeček"] button').click()`)
  await click('Barvy')
  await evaluate(app, `document.querySelector('[aria-label="Rozbalit galerii"]').click()`)
  assert.equal(await evaluate(app, `document.querySelectorAll('dialog[open] .qr-choice img').length`), 16)
  await click('Spektrum')
  const colored = decodeURIComponent(await source())
  assert(colored.includes('clip0_73_1730') && colored.includes('#1137C4') && colored.includes('#CA1D37'))
  await decode(expected)
  await click('Ověřit čitelnost')
  await until(() => evaluate(app, `Boolean(${button('Obsah ověřen')})`), 'real scan of the selected QR export')
  await chooseStyle('Klasický černý')
  assert(!await evaluate(app, `Boolean(${button('Obsah ověřen')})`))
  await click('Barvy')
  await setField('Barva kódu', '#eeeeee')
  assert((await evaluate(app, 'document.querySelector("main").textContent')).includes('Nízký kontrast'))
  await setField('Barva kódu', '#13273a')
  await setField('Barva pozadí', '#fafafa')
  await evaluate(app, `document.querySelector('[aria-controls="qr-advanced"]').click()`)
  await setField('Okraj (moduly)', '0')
  assert((await evaluate(app, 'document.querySelector("main").textContent')).includes('zvětšen na 4 moduly'))
  const minimum = await source()
  await setField('Okraj (moduly)', '12')
  assert.notEqual(await source(), minimum)
  await evaluate(app, `${field('Oříznout na ochranný okraj')}.click()`)
  assert.equal(await source(), minimum)
  await evaluate(app, `${field('Průhledné pozadí')}.click()`)
  await setField('Šířka', '640')
  assert.equal(await evaluate(app, `${field('Výška')}.value`), '640')
  await evaluate(app, `document.querySelector('[aria-label="Propojit rozměry 1 : 1"]').click()`)
  await setField('Výška', '480')
  assert.equal(await decode(expected, undefined, [640, 480]), 0)

  const downloads = join(profile, 'qr-downloads')
  await mkdir(downloads)
  await call('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: downloads })
  for (const [index, style] of [...styles, 'Bílé na modré'].entries()) {
    if (style === 'Bílé na modré') {
      await click('Logo')
      await click(style)
    } else await chooseStyle(style)
    const name = 'qr-ověření-' + index
    await setField('Název souboru', name)
    const svg = decodeURIComponent((await source()).split(',')[1])
    if (index >= 7) {
      assert(svg.includes(index === 7 ? 'fill="#FFFFFF"/><g transform' : 'fill="#0050FF"/><g transform'))
      assert(svg.includes(index === 7 ? 'clip0_73_1730' : 'clip0_73_1752'))
    }
    for (const [format, label] of [['png', 'PNG'], ['svg', 'SVG'], ['webp', 'WebP']]) {
      await click(label)
      assert.equal(await evaluate(app, `${field('Název souboru')}.closest('label').querySelector('span.font-mono').textContent`), '.' + format)
      await click('Stáhnout ' + label)
      let file
      await until(async () => {
        file = await readFile(join(downloads, name + '.' + format)).catch(() => undefined)
        return file?.length > 0
      }, 'QR ' + label + ' downloaded')
      if (format === 'svg') assert.equal(file.toString(), svg)
      if (format === 'png') assert.equal(file.subarray(1, 4).toString(), 'PNG')
      if (format === 'webp') assert.equal(file.subarray(8, 12).toString(), 'WEBP')
      const mime = format === 'svg' ? 'image/svg+xml' : 'image/' + format
      assert.equal(await decode(expected, JSON.stringify(`data:${mime};base64,${file.toString('base64')}`), [640, 480]), 0)
    }
  }

  await call('Page.bringToFront', {}, app)
  await call('Browser.grantPermissions', { origin: await evaluate(app, 'location.origin'), permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] })
  await evaluate(app, `${button('Kopírovat')}.scrollIntoView()`)
  await trustedClick(app, button('Kopírovat'))
  await until(() => evaluate(app, `document.querySelector('[aria-label="QR generátor"] [role=status]')?.textContent.includes("zkopírován")`),
    'real QR clipboard write')
  const clipboard = `URL.createObjectURL(await (await navigator.clipboard.read())[0].getType('image/png'))`
  assert.equal(await decode(expected, clipboard, [640, 480]), 0)

  assert.equal(await evaluate(app, `Boolean(${button('Otevřít v konvertoru')})`), false)
  await click('AXO Editor')
  await until(() => evaluate(app, `(() => {
    const editor = document.querySelector('[data-editor]:not([hidden])')
    return editor?.querySelector('select')?.selectedOptions[0]?.textContent === 'qr-ověření-8.png' &&
      editor.querySelector('.ed-dimensions')?.textContent === '640 × 480 px'
  })()`), 'QR delivered to editor')
  assert.equal(await decode(expected, `document.querySelector('canvas[aria-label="Náhled upravovaného obrázku"]').toDataURL()`, [640, 480]), 0)
  await openTool(app, 'QR')
  await click('Obnovit')
  assert.equal(await evaluate(app, `${field('Šířka')}.value`), '1024')
  assert.equal(await evaluate(app, `${button('Klasický černý')}.getAttribute('aria-pressed')`), 'true')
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
  console.log('Decoded original 45 QR previews, custom palette and 27 downloads. Verified type tabs, retained fields, clipboard PNG and editor transfer.')
}
