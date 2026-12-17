// Native check. Use the same port, PNG assembler and Basic UI as Preflight.
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { defaultWidths, renderWidths, type ResponsiveRender } from '../src/core/bridge/responsive'
import { Responsive, renderFindings } from '../src/modules/preflight/Responsive'

export function mount(frames: ResponsiveRender[]) {
  const box = document.body.appendChild(document.createElement('div'))
  box.id = 'scroll-test'
  const root = createRoot(box)
  root.render(createElement(Responsive, {state: { frames, busy: false }}))
  return () => { root.unmount(); box.remove() }
}

export async function inspect(port: chrome.runtime.Port) {

  const frames = await renderWidths(port, defaultWidths, new AbortController().signal, () => {})
  const pixels = []
  for (const frame of frames) {
    const bitmap = await createImageBitmap(frame.file)
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')!
    ctx.drawImage(bitmap, 0, bitmap.height - 1, 1, 1, 0, 0, 1, 1)
    pixels.push({ requested: frame.requested, width: frame.viewportWidth, fits: frame.layout.content <= frame.layout.width,
      height: frame.pageHeight, pngHeight: bitmap.height, zoom: frame.zoom ?? 1, bottom: [...ctx.getImageData(0,0,1,1).data] })
    bitmap.close()
  }
  return { pixels, unmount: mount(frames) }
}

/** #86 F4: a failure after the first width keeps that width's result; later widths are not started, not unverified. */
export function partial() {
  const frame = { requested:1440, viewportWidth:1440, viewportHeight:900, layout:{ width:1440, content:1440 }, capturedAt:1, pageHeight:900, file:new Blob() }
  const results = (state: Parameters<typeof renderFindings>[0]) => renderFindings(state).map(f => [f.status, f.basis ?? null, f.evidence])
  return { failed: results({ frames:[frame], busy:false, failed:768, message:'Rozložení se změnilo.' }),
    stopped: results({ frames:[frame], busy:false, message:'Snímání zastaveno' }), idle: results({ frames:[], busy:false }),
    // #86: one width failed on its own, the next one was captured; a zoomed width states the factor.
    isolated: results({ frames:[frame,{ ...frame, requested:390, viewportWidth:390, layout:{ width:390, content:390 } }], busy:false,
      failures:[{ requested:768, message:'Stránka je v této šířce příliš dlouhá.' }] }),
    zoomed: renderFindings({ frames:[{ ...frame, zoom:0.8 }], busy:false })[0].reason }
}

/**
 * #94 I11: renders all three widths of the dynamic fixture and samples the composed PNG every 10 CSS px down the
 * whole page at x = 5, so repeated banners, faded content or missing parts show wherever they are.
 */
export async function bands(port: chrome.runtime.Port) {
  const statuses: string[] = []
  const frames = await renderWidths(port, defaultWidths, new AbortController().signal, message => statuses.push(message))
  const result = []
  for (const frame of frames) {
    const bitmap = await createImageBitmap(frame.file)
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(bitmap, 0, 0)
    const ratio = bitmap.height / frame.pageHeight
    const samples = []
    for (let y = 0; y < frame.pageHeight; y += 10) {
      samples.push([y, ...ctx.getImageData(Math.floor(5 * ratio), Math.min(bitmap.height - 1, Math.floor(y * ratio)), 1, 1).data.slice(0, 3)])
    }
    bitmap.close()
    result.push({ requested: frame.requested, pageHeight: frame.pageHeight, samples })
  }
  return { frames: result, restarts: statuses.filter(message => message.includes('snímám znovu')) }
}

/** #94 I11 review: stops the run `after` ms into the first width, through the same bridge and abort as Preflight. */
export async function stop(port: chrome.runtime.Port, after: number) {
  const controller = new AbortController()
  let stoppedAt = 0
  try {
    await renderWidths(port, [1440], controller.signal, message => {
      if (!stoppedAt && message.startsWith('Příprava šířky')) {
        stoppedAt = -1
        setTimeout(() => { stoppedAt = performance.now(); controller.abort() }, after)
      }
    })
    return { name: 'completed', message: '', elapsed: 0 }
  } catch (error) {
    return { name: (error as Error).name, message: (error as Error).message, elapsed: Math.round(performance.now() - stoppedAt) }
  }
}
