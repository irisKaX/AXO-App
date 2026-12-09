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

export function imageDiagnostics(images: { kind?: string; alt: string | null; url: string; width?: number; height?: number }[]) {
  const elements = images.filter(i => i.kind !== 'background')
  return {
    total: elements.length,
    missingAlt: elements.filter(i => i.alt === null).length,
    emptyAlt: elements.filter(i => i.alt !== null && !i.alt.trim()).length,
    noSource: elements.filter(i => !i.url).length,
    noSize: elements.filter(i => !i.width || !i.height).length,
  }
}

export type Diagnostics = ReturnType<typeof documentDiagnostics> & {
  layout?: { width: number; content: number }
  images?: ReturnType<typeof imageDiagnostics>
}
