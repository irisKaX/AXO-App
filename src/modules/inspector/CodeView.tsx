import { useState, type ReactNode } from 'react'
import { Minus, Plus } from 'lucide-react'
import { CopyIcon } from './InspectorMetadata'

/**
 * #94 I8/I9: a read-only source view with line numbers, copy and zoom. Plain text, never rendered as HTML.
 * `highlight` marks JSON keys, strings and numbers without colour beyond the Basic UI tones.
 */
export function CodeView({ title, code, copyLabel, highlight }: { title: string; code: string; copyLabel: string; highlight?: boolean }) {
  const [size, setSize] = useState(12)
  const lines = code.split('\n')
  return <section className="code-view" aria-label={title}>
    <header className="code-view-head">
      <h4 className="min-w-0 flex-1 truncate font-semibold">{title}</h4>
      <button type="button" className="icon-button" aria-label="Zmenšit písmo" title="Zmenšit" disabled={size <= 10} onClick={() => setSize(size - 1)}><Minus className="size-4" aria-hidden /></button>
      <span className="w-10 text-center text-xs tabular-nums text-muted-foreground">{Math.round(size / 12 * 100)} %</span>
      <button type="button" className="icon-button" aria-label="Zvětšit písmo" title="Zvětšit" disabled={size >= 18} onClick={() => setSize(size + 1)}><Plus className="size-4" aria-hidden /></button>
      <CopyIcon label={copyLabel} value={code} />
    </header>
    <pre className="code-view-body" style={{ fontSize: size }}><code>{lines.map((line, i) => <span key={i} className="code-line">
      <span className="code-number" aria-hidden>{i + 1}</span><span>{highlight ? tokens(line) : line}</span>{'\n'}</span>)}</code></pre>
  </section>
}

function tokens(line: string) {
  const parts: ReactNode[] = []
  const pattern = /("(?:[^"\\]|\\.)*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b/g
  let last = 0, match: RegExpExecArray | null
  while ((match = pattern.exec(line))) {
    if (match.index > last) parts.push(line.slice(last, match.index))
    if (match[1]) parts.push(<span key={match.index} className={match[2] ? 'code-key' : 'code-string'}>{match[1]}</span>, match[2] ?? '')
    else parts.push(<span key={match.index} className="code-literal">{match[0]}</span>)
    last = pattern.lastIndex
  }
  parts.push(line.slice(last))
  return parts
}
