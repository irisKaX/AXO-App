import type { PageControl } from '../../../extension/protocol'
import { privateText, protectedElement, publicUrls } from './privacy'
import { buttonCmsId } from '../domains/inspect'
import { adapterFor, componentIdentity } from '../domains'

/**
 * #74 CTA evidence: buttons and button-like elements read from the DOM, never clicked or submitted.
 * An action AXO cannot prove from markup alone is `unknown`, which the Preflight presents as unverified,
 * never as an error. Names inside forms and editable areas are withheld like link anchors (privateText).
 */
export const controlSelector = 'button, input[type="submit" i], input[type="button" i], input[type="reset" i], input[type="image" i], ' +
  '[role="button" i]:not(a[href]):not(area[href]):not(button):not(input)'

/** An anchor presented as a button: explicit role, a button or CTA class, or a site's documented button component. */
export function isCtaLink(element: Element) {
  return element.getAttribute('role')?.trim().toLowerCase() === 'button' ||
    Array.from(element.classList).some(name => /^(?:btn|button|cta)(?:$|[-_])|[-_](?:btn|button|cta)$/i.test(name))
}

export { privateText as privateEvidence } from './privacy'

function controlName(element: Element, clipped?: () => void): Pick<PageControl, 'name' | 'nameSource'> {
  if (privateText(element) || (element as HTMLButtonElement).form || element.hasAttribute('form')) return { name: '', nameSource: 'withheld' }
  const clean = (value: string | null | undefined) => {
    const text = publicUrls(value ?? '').replace(/\s+/g, ' ').trim()
    if (text.length > 256) clipped?.()
    return text.slice(0, 256)
  }
  const doc = element.ownerDocument
  const label = clean(element.getAttribute('aria-label')) || clean(element.getAttribute('aria-labelledby')?.trim().split(/\s+/)
    .map(id => {
      const node = doc.getElementById(id)
      return node && !privateText(node) ? node.textContent : ''
    }).join(' '))
  if (label) return { name: label, nameSource: 'label' }
  const own = element instanceof HTMLElement && element.isConnected && doc.defaultView ? element.innerText : element.textContent
  const text = clean(own)
  if (text) return { name: text, nameSource: 'text' }
  if (element.localName === 'input') {
    const value = clean(element.getAttribute('type')?.toLowerCase() === 'button' ? element.getAttribute('value') : element.getAttribute('alt'))
    if (value) return { name: value, nameSource: 'value' }
  }
  const title = clean(element.getAttribute('title'))
  if (title) return { name: title, nameSource: 'title' }
  return { name: '', nameSource: 'none' }
}

/** One control as evidence. `visible` and `global` come from the caller's shared visibility and relevance rules. */
export function controlOf(element: Element, page: string, clipped?: () => void): Omit<PageControl, 'visible' | 'global'> {
  const input = element.localName === 'input' ? element.getAttribute('type')?.toLowerCase() : undefined
  const form = (element as HTMLButtonElement).form ?? null
  const submits = input === 'submit' || input === 'image' ||
    (element.localName === 'button' && (element.getAttribute('type')?.toLowerCase() ?? 'submit') === 'submit' && Boolean(form))
  const kind: PageControl['kind'] = submits ? 'submit' : element.localName === 'button' || input ? 'button' : 'role-button'
  const popup = element.getAttribute('aria-haspopup')
  const action: PageControl['action'] = submits ? 'submit'
    : popup && !/^false$/i.test(popup) ? 'popup'
    : element.hasAttribute('aria-expanded') || element.hasAttribute('aria-pressed') ? 'toggle' : 'unknown'
  let formTarget: PageControl['form']
  if (submits && form) {
    try {
      formTarget = new URL((element.getAttribute('formaction') ?? form.getAttribute('action')) || page, element.ownerDocument.baseURI).origin === new URL(page).origin ? 'same-origin' : 'other-origin'
    } catch { /* An invalid action stays undocumented. */ }
  }
  const rules = adapterFor(new URL(page).hostname)?.componentRules
  const classes = Array.from(element.classList)
  const identity = !protectedElement(element) && rules && componentIdentity(rules, {
    id: element.id, classes, index: 0,
    trackingId: buttonCmsId(rules, classes, rules.trackingAttribute ? element.getAttribute(rules.trackingAttribute) : null),
  })
  const disabled = element.hasAttribute('disabled') || element.getAttribute('aria-disabled')?.toLowerCase() === 'true'
  return {
    kind, ...controlName(element, clipped), action,
    ...(formTarget ? { form: formTarget } : {}),
    ...(identity && identity.kind === 'real' ? { cmsId: identity.id } : {}),
    ...(disabled ? { disabled: true } : {}),
  }
}

/**
 * How a heading is concealed: `hidden` when it is not rendered or hidden from assistive technology,
 * `srOnly` when it is rendered for screen readers but visually clipped to nothing (the common
 * visually-hidden pattern). A shown heading returns undefined. Needs a rendered document.
 */
export function concealment(element: Element): 'hidden' | 'srOnly' | undefined {
  if (element.closest('[aria-hidden="true" i]')) return 'hidden'
  if (!element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return 'hidden'
  const view = element.ownerDocument.defaultView
  if (!view) return undefined
  for (let node: Element | null = element; node; node = node.parentElement) {
    const style = view.getComputedStyle(node)
    if (style.clip === 'rect(0px, 0px, 0px, 0px)' || style.clipPath === 'inset(50%)') return 'srOnly'
  }
  const box = element.getBoundingClientRect()
  return box.width <= 1 && box.height <= 1 ? 'srOnly' : undefined
}
