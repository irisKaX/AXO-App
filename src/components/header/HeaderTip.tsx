import { useEffect, useRef } from 'react'

/**
 * #132: one shared tooltip for the header. It appears at once on hover and on keyboard focus of any element with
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
      const r = target.getBoundingClientRect()
      const w = el!.offsetWidth
      const center = r.left + r.width / 2
      const left = Math.max(8, Math.min(center - w / 2, window.innerWidth - w - 8))
      el!.style.left = left + 'px'
      el!.style.top = r.bottom + 8 + 'px'
      el!.style.setProperty('--tip-arrow', center - left + 'px')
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
    const header = el.closest('header') ?? document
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
