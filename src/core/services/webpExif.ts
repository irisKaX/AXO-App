// Canvas drops source metadata. Copy only an explicitly requested EXIF block
// from the actual converter input (never from an earlier editor original).
function extract(view: DataView) {
  const size = view.byteLength
  const tag = (offset: number) => view.getUint32(offset)
  const block = (start: number, length: number) => {
    if (length > 0 && start + length <= size) return new Uint8Array(view.buffer, start, length)
  }
  if (size < 12) return
  if (view.getUint16(0) === 0xffd8) {
    for (let i = 2; i + 4 <= size && view.getUint8(i) === 0xff;) {
      const marker = view.getUint8(i + 1)
      if (marker === 0xda || marker === 0xd9) break
      if (marker === 0xff) { i++; continue }
      const length = view.getUint16(i + 2)
      if (length < 2) break
      if (marker === 0xe1 && length >= 16 && i + 10 <= size && tag(i + 4) === 0x45786966 && !view.getUint16(i + 8)) {
        return block(i + 10, length - 8)
      }
      i += length + 2
    }
  } else if (tag(0) === 0x89504e47 && tag(4) === 0x0d0a1a0a) {
    for (let i = 8; i + 12 <= size; i += tag(i) + 12) {
      if (i + 12 + tag(i) > size || tag(i + 4) === 0x49454e44) break // IEND
      if (tag(i + 4) === 0x65584966) return block(i + 8, tag(i)) // PNG eXIf
    }
  } else if (tag(0) === 0x52494646 && tag(8) === 0x57454250) {
    const end = 8 + view.getUint32(4, true)
    if (end > size) return
    for (let i = 12; i + 8 <= end;) {
      const length = view.getUint32(i + 4, true)
      if (i + 8 + length + length % 2 > end) break
      if (tag(i) === 0x45584946) {
        const prefix = length >= 6 && i + 14 <= size && tag(i + 8) === 0x45786966 && !view.getUint16(i + 12) ? 6 : 0
        return block(i + 8 + prefix, length - prefix)
      }
      i += length + 8 + length % 2
    }
  }
}

// Chrome has already applied orientation. Update the primary image and EXIF
// dimensions without changing offsets or walking untrusted directory chains.
function normalize(bytes: Uint8Array, width: number, height: number) {
  if (bytes.length < 8) return false
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
  const le = data.getUint16(0) === 0x4949
  const short = (i: number) => data.getUint16(i, le)
  const long = (i: number) => data.getUint32(i, le)
  if ((!le && short(0) !== 0x4d4d) || short(2) !== 42) return false
  let offset = long(4)
  for (let level = 0; level < 2; level++) {
    if (offset < 8 || offset + 2 > bytes.length) return false
    const end = offset + 2 + short(offset) * 12
    if (end + 4 > bytes.length) return false
    let child = 0
    for (let i = offset + 2; i < end; i += 12) {
      const tag = short(i)
      if (!level && tag === 0x8769) { child = long(i + 8); continue }
      const value = tag === 0x112 ? 1 : tag === 0x100 || tag === 0xa002 ? width :
        tag === 0x101 || tag === 0xa003 ? height : undefined
      if (!value) continue
      if (long(i + 4) !== 1) return false
      if (short(i + 2) === 3) data.setUint16(i + 8, value, le)
      else if (short(i + 2) === 4) data.setUint32(i + 8, value, le)
      else return false
    }
    if (!child) break
    offset = child
  }
  return true
}

export async function withExif(input: Blob, encoded: Blob, width: number, height: number) {
  const exif = extract(new DataView(await input.arrayBuffer()))
  if (!exif || !normalize(exif, width, height)) return encoded
  // Extended WebP requires VP8X before the bitstream and even-sized chunks.
  const header = new Uint8Array(await encoded.slice(0, 30).arrayBuffer())
  const view = new DataView(header.buffer)
  const type = view.getUint32(12)
  const extended = type === 0x56503858
  if (!extended) {
    const alpha = type === 0x5650384c && (header[24] & 0x10) !== 0
    header.fill(0, 12)
    header.set(new TextEncoder().encode('VP8X'), 12)
    header[16] = 10
    header[20] = alpha ? 0x10 : 0
    view.setUint16(24, width - 1, true)
    view.setUint16(27, height - 1, true)
  }
  header[20] |= 0x08
  const chunk = new Uint8Array(8 + exif.length + exif.length % 2)
  chunk.set(new TextEncoder().encode('EXIF'))
  new DataView(chunk.buffer).setUint32(4, exif.length, true)
  chunk.set(exif, 8)
  const payload = encoded.slice(extended ? 30 : 12)
  view.setUint32(4, header.length + payload.size + chunk.length - 8, true)
  return new Blob([header, payload, chunk], { type: encoded.type })
}
