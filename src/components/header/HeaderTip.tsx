import { computePosition, flip, offset, shift } from '@floating-ui/dom'
import { useEffect, useRef } from 'react'

/**
 * #132: one shared tooltip for header and content actions. It appears at once on hover and on keyboard focus of any element with
 * `data-tip` (and an optional `data-tip-note`), below the element and inside the window. Names stay in the elements
 * themselves, so the tooltip is hidden from assistive technology.
 */
export function HeaderTip() {
  const tip = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = tip.current
    if (!el) return
    let owner: HTMLElement | null = null
    function hide() {
      owner = null
      el!.classList.remove('on')
    }
    function show(target: HTMLElement) {
      if (target.closest('[data-tip-off]')) return hide()
      owner = target
      el!.replaceChildren()
      const title = document.createElement('b')
      title.textContent = target.dataset.tip ?? ''
      el!.append(title)
      if (target.dataset.tipNote) {
        const note = document.createElement('small')
        note.textContent = target.dataset.tipNote
        el!.append(note)
      }
      el!.classList.add('on')
      void computePosition(target, el!, {
        placement: 'bottom', strategy: 'fixed', middleware: [offset(9), flip({padding:8}), shift({padding:8})],
      }).then(({x, y, placement}) => {
        if (owner !== target || !el) return
        if (!target.isConnected) return hide()
        const rect = target.getBoundingClientRect()
        el.style.left = x + 'px'
        el.style.top = y + 'px'
        el.dataset.side = placement
        el.style.setProperty('--tip-arrow', Math.min(el.offsetWidth - 10, Math.max(10,rect.left + rect.width/2 - x)) + 'px')
      })
    }
    const over = (event: Event) => {
      const target = (event.target as Element).closest<HTMLElement>('[data-tip]')
      if (target && target !== owner) show(target)
      else if (!target && owner) hide()
    }
    const focus = (event: Event) => {
      const target = (event.target as Element).closest<HTMLElement>('[data-tip]')
      if (target && target.matches(':focus-visible')) show(target)
      else hide()
    }
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') hide() }
    const header = document
    header.addEventListener('mouseover', over)
    header.addEventListener('mouseleave', hide)
    header.addEventListener('focusin', focus)
    header.addEventListener('focusout', hide)
    header.addEventListener('click', hide)
    document.addEventListener('keydown', key)
    window.addEventListener('scroll', hide, true)
    return () => {
      header.removeEventListener('mouseover', over)
      header.removeEventListener('mouseleave', hide)
      header.removeEventListener('focusin', focus)
      header.removeEventListener('focusout', hide)
      header.removeEventListener('click', hide)
      document.removeEventListener('keydown', key)
      window.removeEventListener('scroll', hide, true)
    }
  }, [])
  return <div ref={tip} className="header-tooltip" aria-hidden="true" />
}
