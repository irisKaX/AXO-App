import { useState } from 'react'
import { linkTo, type AppPath } from '../../app/routes'
import type { BridgeStatus } from '../../core/bridge/bridge'
import type { SearchIndex } from '../../tools/search/siteSearch'
import { Widget } from './Widget'

export const quickTools = {
  webImages: { title: 'Obrázky z webu', path: '/tools/images/web' },
  converter: { title: 'Konvertor', path: '/tools/images/converter' },
  screenshot: { title: 'Screenshot', path: '/tools/images/screenshot' },
  editor: { title: 'Úpravy obrázků', path: '/tools/images/editor' },
  qr: { title: 'QR generátor', path: '/tools/qr' },
  search: { title: 'Hledání', path: '/tools/search' },
  color: { title: 'Color Picker', path: '/tools/color-picker' },
} as const satisfies Record<string, { title: string; path: AppPath }>

const bridgeLabels = {
  Connected: 'Připojený',
  'Not connected': 'Nepřipojený',
  'Update required': 'Vyžaduje aktualizaci',
} satisfies Record<BridgeStatus['label'], string>

export function Office({ connection }: { connection: BridgeStatus }) {
  return (
    <Widget title="AXO Office" className="dashboard-office">
      <svg className="office-mascot" viewBox="0 0 56 56" fill="none" stroke="currentColor"
        strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 32c0-9 7-16 16-16s16 7 16 16v9H12v-9ZM15 22l-5-7m31 7 5-7M19 41v5m18-5v5" />
        <path d="M21 31h.1m13.9 0h.1M25 35q3 3 6 0" />
      </svg>
      <p className="dashboard-detail">
        Data Bridge · {bridgeLabels[connection.label]}{'version' in connection && ` · v${connection.version}`}
      </p>
      <a className="nav-item justify-self-start" href={linkTo('/inspector')}>Page Inspector</a>
    </Widget>
  )
}

export function GlobalSearch({ onSearch }: { onSearch: (query: string) => void }) {
  const [query, setQuery] = useState('')
  return (
    <Widget title="Global Search" className="dashboard-global-search">
      <p className="dashboard-detail">Hledá v textu stránek uložených v tomto prohlížeči.</p>
      <form className="mt-2 flex gap-2" role="search" aria-label="Global Search"
        onSubmit={(event) => {
          event.preventDefault()
          if (query.trim()) onSearch(query.trim())
        }}>
        <input type="search" className="min-w-0 flex-1 rounded-md border border-neutral-300 px-2.5 py-1.5 text-sm"
          aria-label="Hledaný výraz" placeholder="Hledat slovo nebo frázi" value={query} onChange={(event) => setQuery(event.target.value)} />
        <button type="submit" className="nav-item bg-neutral-900 text-white enabled:hover:bg-neutral-700 enabled:hover:text-white disabled:opacity-50"
          disabled={!query.trim()}>Hledat</button>
      </form>
    </Widget>
  )
}

export function QuickTools() {
  return (
    <Widget title="Quick Tools" className="dashboard-quick-tools">
      <nav className="flex flex-wrap gap-1" aria-label="Quick Tools">
        {Object.values(quickTools).map(({ title, path }) => <a key={path} href={linkTo(path)} className="nav-item border border-neutral-200">{title}</a>)}
      </nav>
    </Widget>
  )
}

export function searchIndexSummary(index: SearchIndex) {
  switch (index.status) {
    case 'loading': return 'Zjišťuji stav lokálního indexu…'
    case 'unavailable': return 'Lokální index není dostupný.'
    case 'available': return index.total
      ? `Lokální index · ${index.indexed} z ${index.total} URL načteno`
      : 'Lokální index zatím neobsahuje žádné URL.'
  }
}
