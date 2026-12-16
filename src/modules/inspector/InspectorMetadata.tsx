import type { ReactNode } from 'react'
import type { Collection } from '../../core/collector/collector'
import { characters, guides, isO2, lengthBand, mayBeCut, o2Title, type LengthGuide } from './metadataRules'

type Data = Pick<Collection, 'url' | 'title' | 'metaTitle' | 'description' | 'canonical' | 'robots'>

const bands = {
  missing: 'chybí',
  short: 'pod orientačním rozsahem',
  within: 'v orientačním rozsahu',
  long: 'nad orientačním rozsahem',
} as const

/** Actual length against the indicative range; the shaded band is the range, the bar the value. */
export function LengthMeter({ label, value, guide, compact }: { compact?: boolean; label: string; value: string; guide: LengthGuide }) {
  const length = characters(value)
  const band = lengthBand(length, guide)
  const cut = mayBeCut(value)
  const scale = Math.max(guide.scale, length)
  const at = (n: number) => (n / scale * 100) + '%'
  return <div className="space-y-1" data-meter={label}>
    <div role="meter" aria-label={label + ' · délka'} aria-valuemin={0} aria-valuemax={scale} aria-valuenow={length}
      aria-valuetext={`${length} znaků${cut ? ', možná více' : ''}, ${bands[band]} ${guide.min}–${guide.max}`}
      className="relative h-2 max-w-md overflow-hidden rounded bg-accent">
      <div className="absolute inset-y-0 bg-input" style={{ left: at(guide.min), width: at(guide.max - guide.min) }} />
      <div className={compact ? 'absolute inset-y-0 left-0 ' + (band === 'within' ? 'bg-success' : 'bg-warning') : 'absolute inset-y-0 left-0 bg-primary'} style={{ width: at(length), opacity: compact || band === 'within' ? 1 : 0.6 }} />
    </div>
    {compact ? <p className="text-xs text-muted-foreground">{length}{cut ? '+' : ''} znaků · orientačně {guide.min}–{guide.max}</p> : <p className="text-sm">{length} znaků{cut ? ', možná více (hodnota mohla být při sběru zkrácena)' : ''} · {bands[band]} · orientačně {guide.min}–{guide.max} (min. {guide.min}, optimum do {guide.max})</p>}
  </div>
}

export const o2Messages = {
  ok: 'V pořádku · začíná „O2 |“ a nemá duplicitní označení na konci.',
  missing: 'Meta Title chybí, pravidlo nelze ověřit.',
  unverified: 'Neověřeno · začíná „O2 |“, ale titulek mohl být při sběru zkrácen, takže jeho konec nelze zkontrolovat.',
  'missing-prefix': 'Chybí „O2 |“ na začátku.',
  'suffix-only': 'Označení O2 je na konci; mělo by být na začátku jako „O2 |“.',
  duplicate: 'Duplicitní označení · „O2“ na začátku i na konci.',
} as const

/** Metadata of Page Inspector (#55): values, indicative length meters, the o2.cz title rule and short explanations. */
export function InspectorMetadata({ data, method }: { data: Data; method?: 'served-html' | 'rendered-dom' }) {
  const same = data.metaTitle === data.title
  const o2 = isO2(data.url) ? o2Title(data.metaTitle) : undefined
  const source = method === 'served-html' ? 'v HTML ze serveru' : 've vykresleném DOM (včetně změn skriptem)'
  const row = (label: string, value: string, extra?: ReactNode) =>
    <div><dt className="font-semibold">{label}</dt><dd className="[overflow-wrap:anywhere]">{value || 'Chybí'}</dd>{extra && <dd>{extra}</dd>}</div>
  return <div className="space-y-4">
    <dl className="space-y-3">
      {row('URL', data.url)}
      {row('Page Title', data.title, !same && data.title ? <LengthMeter label="Page Title" value={data.title} guide={guides.title} /> : undefined)}
      {row('Meta Title', same && data.title ? data.metaTitle + ' · shodný s Page Title' : data.metaTitle,
        <LengthMeter label="Meta Title" value={data.metaTitle} guide={guides.title} />)}
      {o2 && <div data-rule="o2-title"><dt className="font-semibold">Pravidlo O2 · Meta Title</dt>
        <dd role={o2 === 'ok' ? undefined : 'alert'}>{o2Messages[o2]}</dd></div>}
      {row('Meta Description', data.description, <LengthMeter label="Meta Description" value={data.description} guide={guides.description} />)}
      {row('Canonical', data.canonical)}
      {row('Robots', data.robots.map(r => r.name + ' ' + r.content).join(', ') || 'neuvedeno')}
    </dl>
    <div className="space-y-1 text-sm">
      <p><b>Page Title</b> je text elementu &lt;title&gt; {source}; vyhledávače jej obvykle používají jako titulek výsledku.
        {' '}<b>Meta Title</b> je hodnota &lt;meta name="title"&gt;, kterou používají některé CMS; není standardem vyhledávačů.
        {' '}Když značka chybí, AXO zobrazuje Page Title, proto shoda může znamenat chybějící značku i stejnou hodnotu.</p>
      <p><b>Canonical</b> je preferovaná adresa stránky pro vyhledávače při více adresách se stejným obsahem. Je to doporučení, nikoli záruka indexace.</p>
      <p>Délky jsou orientační, nikoli pevné limity vyhledávačů; zkrácení ve výsledcích závisí na šířce textu.</p>
    </div>
  </div>
}
