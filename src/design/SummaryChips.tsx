import type { ReactNode } from 'react'

const numeric = /^(\d|—|–)/

/**
 * AXO Aurora: a section summary such as "Produkty · 4 · Viditelné karty · 4" reads as chips ("Produkty 4",
 * "Viditelné karty 4") instead of one dotted line. The separators stay in the text (hidden), so the summary keeps
 * its exact wording for copy, screen readers in reading mode and the regression checks.
 */
export function SummaryChips({ summary }: { summary: ReactNode }) {
  if (typeof summary !== 'string') return <>{summary}</>
  const tokens = summary.split(' · ').filter(Boolean)
  const chips: { label?: string; value?: string }[] = []
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i], next = tokens[i + 1]
    if (!numeric.test(token) && next !== undefined && numeric.test(next)) { chips.push({ label: token, value: next }); i++ }
    else chips.push(numeric.test(token) ? { value: token } : { label: token })
  }
  return <>{chips.map((chip, i) => <span key={i} className="ax-chip-wrap">
    {i > 0 && <span className="ax-sep"> · </span>}
    <span className="ax-chip" data-kind={chip.value && chip.label ? 'pair' : chip.value ? 'value' : 'label'}>
      {chip.label && <span className="ax-chip-label">{chip.label}</span>}
      {chip.label && chip.value && <span className="ax-sep"> · </span>}
      {chip.value && <b className="ax-chip-value">{chip.value}</b>}
    </span>
  </span>)}</>
}
