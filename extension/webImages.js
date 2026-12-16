const maxBytes = 12 * 1024 * 1024

/**
 * @param {string} url
 * @param {'metadata' | 'file'} mode
 * @param {AbortSignal} snapshot
 * @param {RequestRedirect} [redirect]
 */
export async function readImage(url, mode, snapshot, redirect = 'follow') {
  const controller = new AbortController()
  const cancel = () => controller.abort()
  snapshot.throwIfAborted()
  snapshot.addEventListener('abort', cancel, { once: true })
  const timer = setTimeout(cancel, 12000)

  try {
    const response = await fetch(url, {
      credentials: 'omit', redirect,
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    })
    const format = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()
    if (!response.ok || !response.body || !format?.startsWith('image/') ||
        Number(response.headers.get('Content-Length')) > maxBytes) {
      throw new Error('Image response unavailable.')
    }

    const reader = response.body.getReader()
    let bytes = 0
    const chunks = []
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      bytes += value.byteLength
      if (bytes > maxBytes) throw new Error('Image exceeds transfer limit.')
      if (mode === 'file') {
        for (let offset = 0; offset < value.length; offset += 32768) {
          chunks.push(String.fromCharCode(...value.subarray(offset, offset + 32768)))
        }
      }
    }
    if (bytes === 0) throw new Error('Image is empty.')
    return { format, bytes, base64: mode === 'file' ? btoa(chunks.join('')) : undefined }
  } finally {
    controller.abort()
    clearTimeout(timer)
    snapshot.removeEventListener('abort', cancel)
  }
}
