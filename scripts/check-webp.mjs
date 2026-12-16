import assert from 'node:assert/strict'

// Called by the existing Chrome harness on both the preview and packaged app.
export async function checkWebpBatch({ app, click, toggle, evaluate, settle, until, setViewport }) {
  const read = expression => evaluate(app, expression)
  const wait = (expression, label) => until(() => read(expression), label)
  await click('Odstranit vše')
  await toggle('Bezztrátová komprese')
  await toggle('Zachovat průhlednost')
  for (const n of [75,82,92,100]) {
    await click(n + ' %', '[data-webp]')
    assert.equal(await read('document.querySelector("#webp-quality").valueAsNumber'), n)
  }
  await read(`(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 16
    canvas.height = 10
    const bytes = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
    const encode = type => bytes(canvas.toDataURL(type).split(',')[1])
    const png = encode('image/png'), jpeg = encode('image/jpeg'), webp = encode('image/webp')
    // TIFF with Orientation=6 and Artist=AXO. Chrome rotates 16×10 into 10×16.
    const tiff = Uint8Array.of(73,73,42,0,8,0,0,0,2,0,
      18,1,3,0,1,0,0,0,6,0,0,0,59,1,2,0,4,0,0,0,65,88,79,0,0,0,0,0)
    const exif = Uint8Array.of(255,225,0,tiff.length+8,69,120,105,102,0,0,...tiff)
    const ico = Uint8Array.of(0,0,1,0,1,0,16,10,0,0,1,0,32,0,png.length&255,png.length>>8,0,0,22,0,0,0)
    const bmp = Uint8Array.of(66,77,58,0,0,0,0,0,0,0,54,0,0,0,40,0,0,0,1,0,0,0,1,0,0,0,
      1,0,24,0,...new Uint8Array(24),0,0,255,0)
    const transfer = new DataTransfer()
    const add = (name, type, ...parts) => transfer.items.add(new File(parts,name,{type}))
    add('photo.jpg','image/jpeg',jpeg.slice(0,2),exif,jpeg.slice(2))
    add('icon.ico','image/x-icon',ico,png)
    add('frame.gif','image/gif',bytes('R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw=='))
    add('pixel.bmp','image/bmp',bmp)
    add('red.avif','image/avif',bytes('AAAAIGZ0eXBhdmlmAAAAAGF2aWZtaWYxbWlhZk1BMUIAAAD5bWV0YQAAAAAAAAAvaGRscgAAAAAAAAAAcGljdAAAAAAAAAAAAAAAAFBpY3R1cmVIYW5kbGVyAAAAAA5waXRtAAAAAAABAAAAHmlsb2MAAAAARAAAAQABAAAAAQAAASEAAAAdAAAAKGlpbmYAAAAAAAEAAAAaaW5mZQIAAAAAAQAAYXYwMUNvbG9yAAAAAGppcHJwAAAAS2lwY28AAAAUaXNwZQAAAAAAAAAQAAAAEAAAABBwaXhpAAAAAAMICAgAAAAMYXYxQ4EADAAAAAATY29scm5jbHgAAgACAAIAAAAAF2lwbWEAAAAAAAAAAQABBAECgwQAAAAlbWRhdAoGGAz/2wCAMhMYAAAAUAAAAACpjmy2qrHGtoVA'))
    add('end.png','image/png',png,Uint8Array.of(0,0,0,tiff.length,101,88,73,102,...tiff,0,0,0,0))
    add('end.webp','image/webp',webp,Uint8Array.of(69,88,73,70,tiff.length,0,0,0,...tiff))
    const exact = new Blob([png,new Uint8Array(40_000_000-png.length)])
    add('limit.png','image/png',exact)
    add('over.png','image/png',exact,'x')
    document.querySelector('[data-webp] input[type=file]').parentElement.dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:transfer}))
  })()`)
  await wait('document.querySelectorAll("article").length === 9 && !document.querySelector("#webp-quality").matches(":disabled")', 'format inspection')
  const states = '[...document.querySelectorAll("[data-webp] article [role=status]")].map(e=>e.textContent)'
  assert.deepEqual(await read(states), [...Array(8).fill('Připraveno'),'Chyba'])
  assert.match(await read('document.querySelector("article:last-child [role=alert]").textContent'),/40 MB/)
  await click('Odstranit','article:last-child')
  await click('Odstranit','article:last-child')

  const first = 'document.querySelector("[data-webp] article img")'
  const result = () => settle(app,`(async () => {
    const blob = await (await fetch(${first}.src)).blob()
    const bitmap = await createImageBitmap(blob)
    const data = await blob.arrayBuffer()
    const text = new TextDecoder().decode(data)
    return [bitmap.width,bitmap.height,text.includes('EXIF'),text.includes('AXO')]
  })()`)
  await click('Převést','article')
  await wait('document.querySelector("article input") && '+first+'.alt === "photo.jpg" && '+first+'.naturalWidth === 10', 'individual conversion')
  assert.deepEqual(await result(),[10,16,false,false])
  await toggle('Zachovat metadata')
  // Hold just the second real encode, and cancel it after the first result commits.
  await read(`(() => {
    let count = 0
    const original = HTMLCanvasElement.prototype.toBlob
    HTMLCanvasElement.prototype.toBlob = function(cb,...args) {
      if (++count !== 2) return original.call(this,cb,...args)
      HTMLCanvasElement.prototype.toBlob = original
      original.call(this,blob => { window.finishWebp = () => cb(blob) },...args)
    }
  })()`)
  await click('Převést vše')
  await wait('!!window.finishWebp && document.querySelector("[data-webp] progress")?.value === 1', 'true batch progress')
  assert(await read('document.querySelector("#webp-quality").matches(":disabled")'))
  assert.deepEqual((await read(states)).slice(0,3),['Převedeno','Převádí se…','Čeká'])
  await click('Zrušit převod')
  await read('window.finishWebp()')
  await wait('!document.querySelector("[data-webp] progress")', 'batch cancelled')
  assert.equal(await read('document.querySelectorAll("article input").length'),1)
  assert.deepEqual(await result(),[10,16,true,true])
  await click('Převést vše')
  await wait('document.querySelectorAll("article input").length === 7 && !document.querySelector("[data-webp] progress")', 'seven converted results')
  assert.equal(await read('[...document.querySelectorAll("article")].filter(card=>card.textContent.includes("Výstup obsahuje EXIF")).length'),1)
  assert(await read('[...document.querySelectorAll("article")].some(card=>card.textContent.includes("Nárůst"))'))
  await setViewport(app,{width:1440,height:900})
  assert(await read(`(() => {
    const grid=document.querySelector('[data-webp-grid]')
    const cards=[...grid.querySelectorAll('article')]
    return grid.scrollHeight > grid.clientHeight && grid.scrollWidth === grid.clientWidth &&
      cards.every(c=>c.clientHeight >= c.scrollHeight && c.clientWidth >= c.scrollWidth && c.offsetHeight === cards[0].offsetHeight)
  })()`))
  await setViewport(app)
  await click('Otevřít původní obrázek v AXO Editoru','article')
  await wait('document.querySelector("[role=tabpanel]:not([hidden]) canvas")?.width === 10','original to Editor')
  await click('Výsledek do konvertoru')
  await wait('document.querySelectorAll("[data-webp] article").length === 8','return from Editor')
  assert.equal(await read('document.querySelectorAll("[data-webp] article input").length'),7)
  await click('Odstranit vše')
  console.log('Verified WebP formats, 40 MB boundary, EXIF opt-in and container boundaries, real progress, cancellation, grid and original Editor round trip.')
}
