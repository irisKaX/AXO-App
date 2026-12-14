/** One heading occurrence of Inspector evidence: its level, text and ordinal among the headings with both (#56). */
export type HeadingTarget = { level: number; text: string; occurrence: number; count: number }
/** found: outlined on the page; changed: evidence is stale; access: site access missing. */
export type LocateResult = 'found' | 'missing' | 'changed' | 'hidden' | 'access' | 'unavailable'

export const locateMessages: Record<LocateResult, string> = {
  found: 'Nadpis je zvýrazněn na kartě.',
  missing: 'Nadpis na stránce už není. Spusťte novou analýzu.',
  changed: 'Nadpisy na stránce se od analýzy změnily. Spusťte novou analýzu, AXO neoznačí nejistý výskyt.',
  hidden: 'Nadpis je na stránce skrytý (například ve sbaleném obsahu), nelze jej zvýraznit.',
  access: 'Pro zvýraznění povolte AXO přístup k webu.',
  unavailable: 'Karta s touto stránkou není dostupná. Vyberte živou kartu v horní URL liště.',
}

/** The occurrence of `heading` in the complete collected list; undefined when the row is not part of it. */
export function headingTarget<T extends { level: number; text: string }>(all: T[], heading: T): HeadingTarget | undefined {
  const same = all.filter(h => h.level === heading.level && h.text === heading.text)
  const occurrence = same.indexOf(heading)
  return occurrence < 0 ? undefined : { level: heading.level, text: heading.text, occurrence, count: same.length }
}

/** Ask the Data Bridge to switch to the tab, scroll and outline the heading. `address` is the evidence URL. */
export async function locateHeading(tabId: number, address: string, target: HeadingTarget): Promise<LocateResult> {
  try {
    const tab = await chrome.tabs.get(tabId)
    const page = new URL(tab.url ?? '')
    page.search = ''
    page.hash = ''
    if (tab.incognito || tab.pendingUrl || page.href !== address) return 'unavailable'
    const result = await chrome.runtime.sendMessage({ type: 'AXO_XRAY_LOCATE', id: tabId, windowId: tab.windowId, url: tab.url, target })
    return typeof result === 'string' && result in locateMessages ? result as LocateResult : 'unavailable'
  } catch { return 'unavailable' }
}
