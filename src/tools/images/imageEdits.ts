export type Point = { x: number; y: number }
export type Region = Point & { width: number; height: number }

export type ImageEdit =
  | { kind: 'original' }
  | { kind: 'rotate'; direction: 1 | -1 }
  | { kind: 'flip'; axis: 'horizontal' | 'vertical' }
  | { kind: 'border'; size: number; color: string }
  | { kind: 'crop'; region: Region }
  | { kind: 'blur'; region: Region; radius: number }
  | { kind: 'highlight'; region: Region; color: string }
  | { kind: 'rectangle' | 'ellipse'; region: Region; color: string; size: number }
  | { kind: 'arrow'; start: Point; end: Point; color: string; size: number }
  | { kind: 'text'; point: Point; text: string; color: string; size: number }

export function selection(start: Point, end: Point): Region {
  return {
    x: Math.min(start.x, end.x), y: Math.min(start.y, end.y),
    width: Math.abs(end.x - start.x), height: Math.abs(end.y - start.y),
  }
}

function resize(canvas: HTMLCanvasElement, width: number, height: number) {
  if (width < 1 || height < 1 || width > 16384 || height > 16384 || width * height > 32_000_000) {
    throw new Error('Rozměry obrázku jsou mimo podporovaný rozsah.')
  }
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Pracovní plochu se nepodařilo připravit.')
  return context
}

export function paintEdits(canvas: HTMLCanvasElement, input: ImageBitmap, original: ImageBitmap, edits: ImageEdit[]) {
  // A restore supersedes all earlier drawing commands.
  const restore = edits.map(({ kind }) => kind).lastIndexOf('original')
  const base = restore === -1 ? input : original
  let context = resize(canvas, base.width, base.height)
  context.drawImage(base, 0, 0)
  const buffer = document.createElement('canvas')

  try {
    for (const edit of edits.slice(restore + 1)) {
      const { width, height } = canvas
      if (edit.kind === 'rotate' || edit.kind === 'flip' || edit.kind === 'border' || edit.kind === 'crop') {
        resize(buffer, width, height).drawImage(canvas, 0, 0)
        if (edit.kind === 'rotate') {
          context = resize(canvas, height, width)
          context.translate(height / 2, width / 2)
          context.rotate(edit.direction * Math.PI / 2)
          context.drawImage(buffer, -width / 2, -height / 2)
        } else if (edit.kind === 'flip') {
          context = resize(canvas, width, height)
          const horizontal = edit.axis === 'horizontal'
          context.translate(horizontal ? width : 0, horizontal ? 0 : height)
          context.scale(horizontal ? -1 : 1, horizontal ? 1 : -1)
          context.drawImage(buffer, 0, 0)
        } else if (edit.kind === 'border') {
          context = resize(canvas, width + 2 * edit.size, height + 2 * edit.size)
          context.fillStyle = edit.color
          context.fillRect(0, 0, canvas.width, canvas.height)
          context.clearRect(edit.size, edit.size, width, height)
          context.drawImage(buffer, edit.size, edit.size)
        } else {
          const { x, y, width: cropWidth, height: cropHeight } = edit.region
          context = resize(canvas, cropWidth, cropHeight)
          context.drawImage(buffer, -x, -y)
        }
        context.resetTransform()
      } else if (edit.kind === 'blur') {
        const { x, y, width: areaWidth, height: areaHeight } = edit.region
        const padding = edit.radius * 3
        const left = Math.max(0, x - padding)
        const top = Math.max(0, y - padding)
        const right = Math.min(width, x + areaWidth + padding)
        const bottom = Math.min(height, y + areaHeight + padding)
        resize(buffer, right - left, bottom - top).drawImage(canvas, -left, -top)
        context.save()
        context.beginPath()
        context.rect(x, y, areaWidth, areaHeight)
        context.clip()
        context.clearRect(x, y, areaWidth, areaHeight)
        context.filter = `blur(${edit.radius}px)`
        context.drawImage(buffer, left, top)
        context.restore()
      } else if (edit.kind === 'highlight') {
        context.save()
        context.globalAlpha = 0.32
        context.fillStyle = edit.color
        const { x, y, width: areaWidth, height: areaHeight } = edit.region
        context.fillRect(x, y, areaWidth, areaHeight)
        context.restore()
      } else if (edit.kind === 'text') {
        context.fillStyle = edit.color
        context.font = `600 ${edit.size}px system-ui, sans-serif`
        context.textBaseline = 'top'
        context.fillText(edit.text, edit.point.x, edit.point.y)
      } else if (edit.kind === 'arrow') {
        const { start, end } = edit
        const angle = Math.atan2(end.y - start.y, end.x - start.x)
        const length = Math.min(Math.hypot(end.x - start.x, end.y - start.y) / 2, edit.size * 5 + 6)
        context.strokeStyle = edit.color
        context.lineWidth = edit.size
        context.beginPath()
        context.moveTo(start.x, start.y)
        context.lineTo(end.x, end.y)
        for (const side of [-1, 1]) {
          context.moveTo(end.x, end.y)
          context.lineTo(end.x - length * Math.cos(angle + side * Math.PI / 6),
            end.y - length * Math.sin(angle + side * Math.PI / 6))
        }
        context.stroke()
      } else if (edit.kind === 'rectangle' || edit.kind === 'ellipse') {
        const { x, y, width: areaWidth, height: areaHeight } = edit.region
        context.strokeStyle = edit.color
        context.lineWidth = edit.size
        context.beginPath()
        if (edit.kind === 'rectangle') context.rect(x, y, areaWidth, areaHeight)
        else context.ellipse(x + areaWidth / 2, y + areaHeight / 2, areaWidth / 2, areaHeight / 2, 0, 0, Math.PI * 2)
        context.stroke()
      }
    }
  } finally {
    buffer.width = buffer.height = 0
  }
}
