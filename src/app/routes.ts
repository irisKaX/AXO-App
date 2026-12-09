import { useSyncExternalStore } from 'react'
import type { ImageTab } from '../tools/images/ImageWorkspace'
import type { PageDataScreen } from '../tools/seo/PageDataView'

export const sections = [
  { path: '/dashboard', label: 'Dashboard' },
  { path: '/tools', label: 'Tools' },
  { path: '/workspace', label: 'Workspace' },
  { path: '/settings', label: 'Settings' },
] as const

export const tools = [
  { path: '/tools/seo', label: 'SEO/GEO' },
  { path: '/tools/images', label: 'Obrázky' },
  { path: '/tools/qr', label: 'QR' },
  { path: '/tools/search', label: 'Hledání' },
  { path: '/tools/color-picker', label: 'Color Picker' },
] as const

const seoPaths = {
  Metadata: '/tools/seo/metadata',
  OG: '/tools/seo/og',
  Nadpisy: '/tools/seo/headings',
  Odkazy: '/tools/seo/links',
  'Strukturovaná data': '/tools/seo/structured-data',
} as const satisfies Record<PageDataScreen, string>

const imagePaths = {
  'Obrázky z webu': '/tools/images/web',
  Konvertor: '/tools/images/converter',
  Screenshot: '/tools/images/screenshot',
  Úpravy: '/tools/images/editor',
} as const satisfies Record<ImageTab, string>

type SectionPath = '/preflight' | '/inspector' | (typeof sections)[number]['path']
export type ToolPath = (typeof tools)[number]['path']
export type AppPath = SectionPath | ToolPath | (typeof seoPaths)[PageDataScreen] | (typeof imagePaths)[ImageTab]

const paths = new Set<string>([
  '/inspector', '/preflight',
  ...sections.map(({ path }) => path),
  ...tools.map(({ path }) => path),
  ...Object.values(seoPaths),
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

export function selectSeoTab(tab: PageDataScreen) {
  navigate(seoPaths[tab])
}

export function selectImageTab(tab: ImageTab) {
  navigate(imagePaths[tab])
}

function activeTab<T extends string>(tabs: Record<T, string>, path: AppPath): T | null {
  return (Object.keys(tabs) as T[]).find((tab) => tabs[tab] === path) ?? null
}

export function useRoute() {
  const hash = useSyncExternalStore(subscribe, currentHash)
  const [route, query] = hash.slice(1).split('?')
  const params = new URLSearchParams(query)
  const context = route === '/inspector' || route === '/preflight'
  const tab = context ? params.get('tab') : null
  const candidate = route.replace(/\/$/, '')
  const path = paths.has(candidate) ? candidate as AppPath : '/dashboard'
  const tool = tools.find((entry) => path === entry.path || path.startsWith(entry.path + '/'))?.path
  const section: SectionPath = tool ? '/tools' : path as SectionPath

  return { section, tool, inspectorTab: tab && /^\d+$/.test(tab) ? Number(tab) : undefined, detail: params.get('detail'), source: params.get('source'), seoTab: activeTab(seoPaths, path), imageTab: activeTab(imagePaths, path) }
}

export type Route = ReturnType<typeof useRoute>
