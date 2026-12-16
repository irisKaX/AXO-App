// Native check. Use the same port, PNG assembler and Basic UI as Preflight.
import { createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { defaultWidths, renderWidths, type ResponsiveRender } from '../src/core/bridge/responsive'
import { Responsive } from '../src/modules/preflight/Responsive'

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
      height: frame.pageHeight, pngHeight: bitmap.height, bottom: [...ctx.getImageData(0,0,1,1).data] })
    bitmap.close()
  }
  return { pixels, unmount: mount(frames) }
}
