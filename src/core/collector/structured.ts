import { storableCanonical, secretParameter } from '../data/identity'
import { protectedElement, protectedSelector } from './privacy'

// JSON-LD can embed HTML descriptions. Parse into inert template content, never
// mount it or retain the markup (attributes can be credentials or form values).
function description(value: string, doc: Document) {
  if (!/<[a-z!]/i.test(value)) return value
  const template = doc.createElement('template')
  template.innerHTML = value
  for (const node of template.content.querySelectorAll(protectedSelector + ', input, script, style, template, noscript, iframe, object')) node.remove()
  return template.content.textContent ?? ''
}

// Only numeric pagination may survive. Relative references stay relative.
export function publicUrls(value: string) {
  if (/^\s*(data|javascript|blob|file):/i.test(value)) return ''
  if (!/[?#]|\/\//.test(value)) return value
  return value.replace(/[^\s<>"']+/g, raw => {
    if (/^(https?:)?\/\//i.test(raw)) {
      const relative = raw.startsWith('//')
      const url = storableCanonical(relative ? 'https:' + raw : raw)
      return url && url.length <= 2048 ? (relative ? url.slice(6) : url) : ''
    }
    if (!/[?#]./.test(raw)) return raw
    const path = raw.split(/[?#]/, 1)[0]
    const suffix = storableCanonical('https://invalid.test/' + raw.slice(path.length))
    return path + (suffix ? new URL(suffix).search : '')
  })
}

/** One bounded read per document. Only the filtered graph and counts leave here. */
export function readStructured(doc: Document) {
  const scripts = doc.querySelectorAll('script[type="application/ld+json" i]')
  const values: unknown[] = []
  const ids = new Map<string, string>()
  let invalidJson = 0
  let truncated = scripts.length > 20
  for (const script of Array.from(scripts).slice(0, 20)) {
    if (protectedElement(script)) continue
    const source = script.textContent ?? ''
    if (source.length > 200000) { truncated = true; continue }
    try {
      const value: unknown = JSON.parse(source, (key, item) => {
        if (secretParameter.test(key.replace(/[^a-z0-9]/gi, '')) || publicUrls(key) !== key) return undefined
        if (typeof item !== 'string') return item
        const safe = publicUrls(description(item, doc))
        // Two different references must not collapse to the same product after
        // masking. Keep only a document-local blank node for a masked @id.
        if (key === '@id' && (safe !== item || item.startsWith('_:axo'))) {
          if (!ids.has(item)) ids.set(item, '_:axo' + ids.size)
          return ids.get(item)
        }
        return safe
      })
      values.push(value)
    } catch { invalidJson++ } // Never include parser messages or excerpts.
  }
  return { values, invalidJson, truncated }
}
