import { database } from '../../core/data/database'
import { startupKey } from '../../app/routes'
import { key } from '../dashboard/layout'

export const categories = {
  cache: 'Mezipaměť analýz a náhledů',
  files: 'Uložené snímky a soubory',
  preferences: 'Nastavení a rozložení widgetů',
}
export type Category = keyof typeof categories
const preferences = [startupKey, key, 'axo.dashboard.layout.v1', 'axo.dashboard.layout.v2']
const stores = ['assets', 'occurrences', 'collections', 'captures']

// Logical payload sizes, excluding database overhead, the search index and migration journals.
export async function usage() {
  const db = await database()
  const cache = await db.transaction('r', stores, async () => {
    let size = 0
    for (const store of stores) await db.table(store).each(row => { size += new Blob([JSON.stringify(row)]).size })
    return size
  })
  return { cache, preferences: preferences.reduce((sum, k) => sum + new Blob([localStorage.getItem(k) ?? '']).size, 0) }
}

export async function removeLocal(selected: Category[]) {
  if (selected.includes('cache')) {
    const db = await database()
    await db.transaction('rw', stores, async () => {
      for (const name of stores) await db.table(name).clear()
    })
  }
  if (selected.includes('preferences')) for (const k of preferences) localStorage.removeItem(k)
}
