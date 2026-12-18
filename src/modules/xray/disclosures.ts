// A closed animated accordion can still give its links full layout rectangles.
// Measure the painted intersection, keeping off-screen targets reachable by the arrows.
export function exposed(element: Element, scrolling = false, clipBadge = false): DOMRect | undefined {
  if (!element.isConnected || element.closest('[hidden],[inert],[aria-hidden="true"]') ||
      !element.checkVisibility({checkVisibilityCSS:true, checkOpacity:true})) return
  const rect = element.getBoundingClientRect()
  let { top, bottom, left, right } = rect
  if (!scrolling && (bottom <= 0 || top >= innerHeight || right <= 0 || left >= innerWidth)) return
  for (let parent = element.parentElement; parent && parent !== document.documentElement; parent = parent.parentElement) {
    const style = getComputedStyle(parent)
    const clips = scrolling ? /^(hidden|clip)$/ : /^(hidden|clip|auto|scroll|overlay)$/
    const x = clips.test(style.overflowX), y = clips.test(style.overflowY)
    if ((!x && !y) || style.display === 'inline' || style.display === 'contents') continue
    const box = parent.getBoundingClientRect()
    if (y) {
      top = Math.max(top, box.top + parent.clientTop)
      bottom = Math.min(bottom, box.bottom - parent.clientTop)
    }
    if (x) {
      left = Math.max(left, box.left + parent.clientLeft)
      right = Math.min(right, box.right - parent.clientLeft)
    }
    if (bottom <= top || right <= left) return
  }
  // Keep the outline attached to the element during inner scrolling. Only link
  // badges need to move to the visible portion of a partially revealed answer.
  if (bottom > top && right > left) return clipBadge ? new DOMRect(left, top, right - left, bottom - top) : rect
}

// Only a deliberate click on a disclosure may operate the page. Never forward a
// click through to an arbitrary element, a link, a form or a control inside the answer.
export function toggleDisclosure(target?: Element) {
  if (!target || target.closest('a,area,[role=link],form,input,select,textarea,label,[contenteditable],[inert],' +
      '[disabled],[aria-disabled=true],[aria-haspopup],[form],[formaction],[popovertarget],[commandfor]')) return false
  const toggle = target.closest('details > summary, .d3-faq__question')
  if (!(toggle instanceof HTMLElement) || !exposed(toggle)) return false
  const control = target.closest('button,[role=button],[role=checkbox],[role=switch],[role=menuitem]')
  if (control && control !== toggle) return false
  if (toggle.matches('summary') && toggle.parentElement instanceof HTMLDetailsElement) {
    toggle.parentElement.open = !toggle.parentElement.open
    return true
  }
  // ARIA attributes alone do not prove that a page control is safe to activate.
  if (location.hostname !== 'www.o2.cz' || !toggle.matches('.d3-faq__question')) return false
  const group = toggle.closest('.d3-faq__item__container, .d3-faq__item, .d3-faq')
  if (!group?.querySelector('.d3-faq__answer')) return false
  toggle.click()
  return true
}
