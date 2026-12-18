/**
 * #94: sections of Page Inspector (URL Profile). Keys stay English so existing deep links
 * (`#/inspector?detail=Headings`, older `detail=SEO`, Preflight links, saved Dashboard assignments) keep working;
 * the user sees the Czech labels (D1, abbreviations kept).
 */
// #94 I12 (Iris 17. 12. 2026): ten sections; the separate Components section is gone. Its collection, the X-Ray layer and
// the component IDs in Assets stay; an older `detail=Components` link opens Assets.
export const sections = ['Overview', 'Metadata', 'Headings', 'Links', 'Images', 'Offers', 'Structured Data', 'Social', 'Display', 'Assets'] as const
export type Section = typeof sections[number]

export const labels: Record<Section, string> = {
  Overview: 'Přehled',
  Metadata: 'Metadata',
  Headings: 'Nadpisy',
  Links: 'Odkazy a CTA',
  Images: 'Obrázky',
  Offers: 'Ceny a nabídky',
  'Structured Data': 'Strukturovaná data',
  Social: 'Social (OG)',
  Display: 'Zobrazení',
  Assets: 'Assety',
}

/** The section a deep link names; older Preflight links name Metadata `SEO`. Unknown values open the overview. */
export function sectionOf(detail: string | null | undefined): Section {
  if (detail === 'SEO') return 'Metadata'
  if (detail === 'Components') return 'Assets'
  return sections.find(s => s === detail) ?? 'Overview'
}
