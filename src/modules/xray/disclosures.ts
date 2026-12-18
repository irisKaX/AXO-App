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

// O₂ nests the answer inside the question. The sibling header alone expands it.
// A different layout has an answer next to the question; keep the two paths separate.
export const nestedAnswer = '.d3-faq__question__content'
export const answerSelector = nestedAnswer + ', .d3-faq__answer, details'

function headerOf(question: Element) {
  return question.querySelector<HTMLDivElement>(':scope > div.d3-faq__question__inner')
}

// Only a deliberate click on a disclosure may operate the page. Never forward a
// click through to an arbitrary element, a link, a form or a control inside the answer.
export function toggleDisclosure(target: Element | undefined, beforeOpen: (question: HTMLElement) => void) {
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
  if (!group) return false
  const header = headerOf(toggle)
  const answer = toggle.querySelector(':scope > ' + nestedAnswer)
  if (header || answer) {
    if (!answer || !header?.contains(target) || !exposed(header)) return false
    // Do not replay clicks on arbitrary descendants (including the lightbox in the answer).
    if (answer.getAttribute('aria-hidden') === 'true') beforeOpen(toggle)
    header.click()
    return true
  }
  if (!group.querySelector('.d3-faq__answer')) return false
  toggle.click()
  return true
}

// Pair only known FAQ markup. An answer can have several links, including
// repeated destinations. The count belongs to its question, never to a link box.
function questionFor(answer: Element) {
  if (answer instanceof HTMLDetailsElement) return answer.querySelector(':scope > summary')
  if (location.hostname !== 'www.o2.cz') return
  if (answer.matches(nestedAnswer)) {
    const owner = answer.parentElement
    return owner?.matches('.d3-faq .d3-faq__question') ? headerOf(owner) : undefined
  }
  const group = answer.closest('.d3-faq') ?? answer.closest('.d3-faq__item, .d3-faq__item__container')
  if (!group) return
  const parts = [...group.querySelectorAll('.d3-faq__question, .d3-faq__answer')]
  const controller = answer.id && parts.find(el => el.matches('.d3-faq__question') && el.getAttribute('aria-controls') === answer.id)
  if (controller) return controller
  const previous = parts[parts.indexOf(answer) - 1]
  return previous?.matches('.d3-faq__question') ? previous : undefined
}

// Find room beside the text, including the last line of a wrapped question.
// Reserve the trailing edge for the disclosure arrow (often a pseudo-element).
function placeCount(badge: HTMLElement, question: Element, rect: DOMRect) {
  const width = badge.offsetWidth, height = badge.offsetHeight
  const left = Math.max(4, rect.left), right = Math.min(innerWidth - 4, rect.right - 42)
  const occupied = [...question.querySelectorAll('button,a,input,[role=button],.d3-btn,svg,img,i,:empty')]
    .map(node => node.getBoundingClientRect())
  const text: DOMRect[] = []
  const range = document.createRange()
  const walker = document.createTreeWalker(question, NodeFilter.SHOW_TEXT)
  while (walker.nextNode()) {
    if (!walker.currentNode.textContent?.trim()) continue
    range.selectNodeContents(walker.currentNode)
    text.push(...range.getClientRects())
  }
  occupied.push(...text)
  const start = Math.max(left + 4, text[0]?.left ?? left)
  const line = text.at(-1) ?? rect
  const middle = (line.top + line.bottom - height) / 2
  for (const y of [middle, rect.bottom - height - 2, rect.top + 2]) {
    if (y < 0 || y + height > innerHeight) continue
    const row = occupied.filter(r => r.width && r.bottom > y && r.top < y + height).sort((a,b) => a.left - b.left)
    let x = start
    for (const r of row) {
      if (x + width + 6 <= r.left) break
      x = Math.max(x, r.right + 10)
    }
    if (x + width <= right) return { x, y }
  }
  // With no free space in the row, stay outside the question and its controls.
  return { x: Math.max(4, Math.min(innerWidth - width - 4, right - width)),
    y: rect.top >= height + 3 ? rect.top - height - 3 : rect.bottom + 3 }
}

export function linkCounts(links: Iterable<Element>, outlines: HTMLElement, resize?: ResizeObserver) {
  const counts = new Map<Element, Element[]>()
  for (const link of links) {
    const answer = link.closest(answerSelector)
    if (!answer || link.closest('summary')) continue
    const group = counts.get(answer)
    if (group) group.push(link)
    else counts.set(answer, [link])
  }
  const badges: {answer: Element; question: Element; badge: HTMLElement; group: Element[]}[] = []
  for (const [answer, group] of counts) {
    const count = group.length
    const question = questionFor(answer)
    if (!question) continue
    resize?.observe(question)
    const badge = outlines.ownerDocument.createElement('span')
    badge.className = 'faq-count'
    badge.textContent = count + (count === 1 ? ' odkaz' : count < 5 ? ' odkazy' : ' odkazů')
    badge.hidden = true
    outlines.append(badge)
    badges.push({answer, question, badge, group})
  }
  return () => {
    for (const {answer, question, badge, group} of badges) {
      const rect = exposed(question)
      // A scrolled-away link is not a collapsed answer. With display:contents
      // the answer lacks a box, so also check the links themselves.
      badge.hidden = !rect || (answer instanceof HTMLDetailsElement ? answer.open :
        !!exposed(answer, true) || group.some(link => exposed(link, true)))
      if (!rect || badge.hidden) continue
      const {x, y} = placeCount(badge, question, rect)
      badge.style.left = x + 'px'
      badge.style.top = y + 'px'
    }
  }
}
