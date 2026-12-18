import { useState } from 'react'
import { Search } from 'lucide-react'
import type { SearchIndex } from '../../tools/search/siteSearch'

export function GlobalSearch({ onSearch, index }: { onSearch: (query: string) => void; index: SearchIndex }) {
  const [query, change] = useState('')
  return (
    <div className="dashboard-global-search">
      <span aria-live="polite">
        {index.status === 'available' &&
          !!index.total &&
          'Lokální index · ' + index.indexed + ' z ' + index.total + ' URL'}
      </span>
      <form
        role="search"
        aria-label="Global Search"
        onSubmit={(e) => {
          e.preventDefault()
          if (query.trim()) onSearch(query.trim())
        }}
      >
        <input
          type="search"
          aria-label="Hledaný výraz"
          placeholder="Hledat v uložených stránkách"
          value={query}
          onChange={(e) => change(e.target.value)}
        />
        <button aria-label="Hledat" disabled={!query.trim()}>
          <Search size={16} />
        </button>
      </form>
    </div>
  )
}
