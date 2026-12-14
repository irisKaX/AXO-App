/**
 * One heading of the current Inspector analysis (#56): the read that collected it (`headingLocator`), its
 * position in that read's complete list, and its level and text to confirm the element did not change.
 */
export type HeadingTarget = { locator: string; index: number; level: number; text: string }
/** found: outlined on the page; changed: evidence is stale; access: site access missing. */
export type LocateResult = 'found' | 'missing' | 'changed' | 'hidden' | 'access' | 'unavailable'

export const locateMessages: Record<LocateResult, string> = {
  found: 'Nadpis je zvýrazněn na kartě.',
  missing: 'Nadpis na stránce už není. Spusťte novou analýzu.',
  changed: 'Nadpis se od analýzy změnil nebo stránka byla znovu načtena. Spusťte novou analýzu, AXO neoznačí nejistý výskyt.',
  hidden: 'Nadpis je na stránce skrytý (například ve sbaleném obsahu), nelze jej zvýraznit.',
  access: 'Pro zvýraznění povolte AXO přístup k webu.',
  unavailable: 'Karta s touto stránkou není dostupná. Vyberte živou kartu v horní URL liště.',
}

/** The position of `heading` in the complete list of the read named `locator`; undefined when it is not part of it. */
export function headingTarget<T extends { level: number; text: string }>(all: T[], heading: T, locator: string): HeadingTarget | undefined {
  const index = all.indexOf(heading)
  return index < 0 ? undefined : { locator, index, level: heading.level, text: heading.text }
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
