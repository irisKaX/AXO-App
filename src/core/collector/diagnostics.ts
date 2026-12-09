// Counts retain evidence that normalization intentionally removes, without retaining raw targets or invalid JSON.
export function documentDiagnostics(document: Document) {
  return {
    lang: (document.documentElement.lang || '').trim().slice(0, 80),
    viewport: (document.head?.querySelector('meta[name="viewport" i]')?.getAttribute('content') ?? '').trim().slice(0, 512),
    invalidJson: 0, emptyLinks: 0, invalidLinks: 0,
  }
}

export function countLink(diagnostics: ReturnType<typeof documentDiagnostics>, href: string, base: string) {
  if (!href.trim()) diagnostics.emptyLinks++
  else {
    try { new URL(href, base) } catch { diagnostics.invalidLinks++ }
  }
}

export function hasImageSource(image: Element) {
  return Boolean(image.getAttribute('src')?.trim() || image.getAttribute('srcset')?.trim() ||
    (image.parentElement?.tagName === 'PICTURE' && Array.from(image.parentElement.querySelectorAll('source[srcset]'))
      .some(source => source.getAttribute('srcset')?.trim())))
}

export function altDiagnostics(images: { alt: string | null }[]) {
  return {
    missingAlt: images.filter(i => i.alt === null).length,
    emptyAlt: images.filter(i => i.alt !== null && !i.alt.trim()).length,
  }
}

export type Diagnostics = ReturnType<typeof documentDiagnostics> & {
  layout?: { width: number; content: number }
  images?: ReturnType<typeof altDiagnostics> & { missingSource: number; noSource?: number; noSize?: number }
}
