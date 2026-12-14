/**
 * One heading (#56) or link (#53) of the current Inspector analysis: the read that collected it (its
 * `headingLocator` or `linkLocator`), its position in that read's complete list, and what confirms that
 * the live element did not change since (level and text, or target and anchor text).
 */
export type HeadingTarget = { kind?: 'heading'; locator: string; index: number; level: number; text: string }
export type LinkTarget = { kind: 'link'; locator: string; index: number; url: string; anchor: string }
export type LiveTarget = HeadingTarget | LinkTarget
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

export const linkMessages: Record<LocateResult, string> = {
  found: 'Odkaz je zvýrazněn na kartě.',
  missing: 'Odkaz na stránce už není. Spusťte novou analýzu.',
  changed: 'Odkaz se od analýzy změnil nebo stránka byla znovu načtena. Spusťte novou analýzu, AXO neoznačí nejistý výskyt.',
  hidden: 'Odkaz je na stránce skrytý (například v zavřeném menu), nelze jej zvýraznit.',
  access: locateMessages.access,
  unavailable: locateMessages.unavailable,
}

export const messagesFor = (target: LiveTarget) => target.kind === 'link' ? linkMessages : locateMessages

/** The position of `heading` in the complete list of the read named `locator`; undefined when it is not part of it. */
export function headingTarget<T extends { level: number; text: string }>(all: T[], heading: T, locator: string): HeadingTarget | undefined {
  const index = all.indexOf(heading)
  return index < 0 ? undefined : { locator, index, level: heading.level, text: heading.text }
}

/** The link at `index` of the complete `linkDetails` of the read named `locator`. */
export function linkTarget(all: { url: string; anchor: string }[] | undefined, index: number, locator: string): LinkTarget | undefined {
  const link = all?.[index]
  return link ? { kind: 'link', locator, index, url: link.url, anchor: link.anchor } : undefined
}

/** Live tab of the current analysis: tab, evidence URL (no query or fragment) and the read's locator. */
export type LiveSource = { tabId: number; url: string; locator: string }

/** The tab must still show the evidence URL; returns its window or undefined. */
async function liveTab(tabId: number, address: string) {
  const tab = await chrome.tabs.get(tabId)
  const page = new URL(tab.url ?? '')
  page.search = ''
  page.hash = ''
  return tab.incognito || tab.pendingUrl || page.href !== address ? undefined : tab
}

/** Ask the Data Bridge to switch to the tab, scroll and outline the element. `address` is the evidence URL. */
export async function locateHeading(tabId: number, address: string, target: LiveTarget): Promise<LocateResult> {
  try {
    const tab = await liveTab(tabId, address)
    if (!tab) return 'unavailable'
    const result = await chrome.runtime.sendMessage({ type: 'AXO_XRAY_LOCATE', id: tabId, windowId: tab.windowId, url: tab.url, target })
    return typeof result === 'string' && result in locateMessages ? result as LocateResult : 'unavailable'
  } catch { return 'unavailable' }
}

/**
 * #63: a bounded, masked excerpt of the live element's HTML, as text. The tab is neither shown nor changed;
 * nothing is stored. `html` only accompanies 'found' or 'hidden'.
 */
export async function elementEvidence(tabId: number, address: string, target: LiveTarget): Promise<{ result: LocateResult; html?: string }> {
  try {
    const tab = await liveTab(tabId, address)
    if (!tab) return { result: 'unavailable' }
    const answer = await chrome.runtime.sendMessage({ type: 'AXO_XRAY_EVIDENCE', id: tabId, windowId: tab.windowId, url: tab.url, target })
    const result = typeof answer?.result === 'string' && answer.result in locateMessages ? answer.result as LocateResult : 'unavailable'
    return typeof answer?.html === 'string' && (result === 'found' || result === 'hidden') ? { result, html: answer.html.slice(0, 4000) } : { result }
  } catch { return { result: 'unavailable' } }
}
