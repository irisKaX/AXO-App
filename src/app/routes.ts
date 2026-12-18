import { readPreference } from '../core/data/preferences'
import { useSyncExternalStore } from 'react'
import type { ImageTab } from '../tools/images/ImageWorkspace'

/** The main navigation of the header in Iris's order (#103). */
export const sections = [
  { path: '/dashboard', label: 'Dashboard' },
  { path: '/inspector', label: 'Inspector' },
  { path: '/preflight', label: 'Preflight' },
  { path: '/xray', label: 'X-Ray' },
  { path: '/workspace', label: 'Workspace' },
] as const

export const startupKey = 'axo.startup'
export function startup() {
  const saved = readPreference(startupKey)
  return sections.find(s => s.path === saved) ?? sections[0]
}

export const tools = [
  { path: '/tools/images', label: 'Obrázky' },
  { path: '/tools/qr', label: 'QR' },
  { path: '/tools/pdf', label: 'PDF' },
  { path: '/tools/search', label: 'Hledání' },
  { path: '/tools/color-picker', label: 'Color Picker' },
] as const

// Keep saved dashboard assignments and bookmarks pointing at the corresponding Inspector section.
const legacySections = {
  '/tools/images/web': 'Images',
  '/tools/seo': 'Metadata',
  '/tools/seo/metadata': 'Metadata',
  '/tools/seo/og': 'Social',
  '/tools/seo/headings': 'Headings',
  '/tools/seo/links': 'Links',
  '/tools/seo/structured-data': 'Structured Data',
} as const

const imagePaths = {
  Konvertor: '/tools/images/converter',
  Screenshot: '/tools/images/screenshot',
  Úpravy: '/tools/images/editor',
} as const satisfies Record<ImageTab, string>

type SectionPath = '/settings' | '/tools' | (typeof sections)[number]['path']
export type ToolPath = (typeof tools)[number]['path']
export type AppPath = SectionPath | ToolPath | keyof typeof legacySections | (typeof imagePaths)[ImageTab]

const paths = new Set<string>([
  '/settings',
  ...sections.map(({ path }) => path),
  ...tools.map(({ path }) => path),

  ...Object.values(imagePaths),
])

function subscribe(update: () => void) {
  window.addEventListener('hashchange', update)
  return () => window.removeEventListener('hashchange', update)
}

function currentHash() {
  return window.location.hash
}

export function linkTo(path: AppPath) {
  return `#${path}`
}

export function navigate(path: AppPath) {
  window.location.hash = linkTo(path)
}

export function selectImageTab(tab: ImageTab) {
  navigate(imagePaths[tab])
}

function activeTab<T extends string>(tabs: Record<T, string>, path: AppPath): T | null {
  return (Object.keys(tabs) as T[]).find((tab) => tabs[tab] === path) ?? null
}

export function useRoute() {
  const hash = useSyncExternalStore(subscribe, currentHash)
  const [route, query] = (hash ? hash.slice(1) : startup().path).split('?')
  const params = new URLSearchParams(query)
  const candidate = route.replace(/\/$/, '')
  const context = route === '/inspector' || route === '/preflight' || Object.hasOwn(legacySections, candidate)
  const tab = context ? params.get('tab') : null
  const legacy = Object.hasOwn(legacySections, candidate) ? legacySections[candidate as keyof typeof legacySections] : null
  const path = legacy ? '/inspector' : paths.has(candidate) ? candidate as AppPath : '/dashboard'
  const tool = tools.find((entry) => path === entry.path || path.startsWith(entry.path + '/'))?.path
  const section: SectionPath = tool ? '/tools' : path as SectionPath

  return { section, tool, inspectorTab: tab && /^\d+$/.test(tab) ? Number(tab) : undefined, legacy, detail: legacy ?? params.get('detail'), source: params.get('source'), revision: params.get('at'), item: params.get('item'), imageTab: activeTab(imagePaths, path) }
}

export type Route = ReturnType<typeof useRoute>
