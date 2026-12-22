import { measured } from './coverage'
import { secretParameter } from '../data/identity'
import { protectedElement, protectedSelector, publicUrls } from './privacy'

// JSON-LD can embed HTML descriptions. Parse into inert template content, never
// mount it or retain the markup (attributes can be credentials or form values).
function description(value: string, doc: Document) {
  if (!/<[a-z!]/i.test(value)) return value
  const template = doc.createElement('template')
  template.innerHTML = value
  for (const node of template.content.querySelectorAll(protectedSelector + ', input, script, style, template, noscript, iframe, object')) node.remove()
  return template.content.textContent ?? ''
}

/** One bounded read per document. Only the filtered graph and counts leave here. */
export function readStructured(doc: Document) {
  const scripts = doc.querySelectorAll('script[type="application/ld+json" i]')
  const values: unknown[] = []
  const ids = new Map<string, string>()
  let invalidJson = 0
  let clipped = false, withheld = false
  for (const script of Array.from(scripts).slice(0, 20)) {
    if (protectedElement(script)) { withheld = true; continue }
    const source = script.textContent ?? ''
    if (source.length > 200000) { clipped = true; continue }
    try {
      const value: unknown = JSON.parse(source, (key, item) => {
        if (secretParameter.test(key.replace(/[^a-z0-9]/gi, '')) || publicUrls(key, true) !== key) return undefined
        if (typeof item !== 'string') return item
        const safe = publicUrls(description(item, doc), true)
        // Two different references must not collapse to the same product after
        // masking. Keep only a document-local blank node for a masked @id.
        if (key === '@id') {
          const ref = /^([^?#\s<>"']*)#([a-z][\w.:-]{0,79})$/i.exec(item)
          if (ref && !secretParameter.test(ref[2].replace(/[^a-z0-9]/gi, '')) &&
              publicUrls(ref[1], true) === ref[1]) return item
          if (!item.includes('#') && !item.startsWith('_:axo') && safe === item) return safe
          if (!ids.has(item)) ids.set(item, '_:axo' + ids.size)
          return ids.get(item)
        }
        return safe
      })
      values.push(value)
    } catch { invalidJson++ } // Never include parser messages or excerpts.
  }
  const coverage = measured(scripts.length, 20, clipped ? 'length' : withheld ? 'protected' : undefined, values.length + invalidJson)
  return { values, invalidJson, coverage, truncated: coverage.state === 'partial' }
}
