/**
 * #94: sections of Page Inspector (URL Profile). Keys stay English so existing deep links
 * (`#/inspector?detail=Headings`, older `detail=SEO`, Preflight links, saved Dashboard assignments) keep working;
 * the user sees the Czech labels (D1, abbreviations kept).
 */
export const sections = ['Overview', 'Metadata', 'Headings', 'Links', 'Images', 'Offers', 'Structured Data', 'Social', 'Display', 'Assets', 'Components'] as const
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
  Components: 'Komponenty',
}

/** The section a deep link names; older Preflight links name Metadata `SEO`. Unknown values open the overview. */
export function sectionOf(detail: string | null | undefined): Section {
  if (detail === 'SEO') return 'Metadata'
  return sections.find(s => s === detail) ?? 'Overview'
}
