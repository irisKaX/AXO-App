import { useId, useRef, type ReactNode } from 'react'
import { Check, X } from 'lucide-react'
import { createPortal } from 'react-dom'

export function Dialog({ title, children, close, busy }: {
  title: string; children: ReactNode; close: () => void; busy?: boolean
}) {
  const id = useId()
  return createPortal(<dialog className="settings-dialog" aria-labelledby={id}
    ref={node => {
      if (!node || node.open) return
      node.showModal()
      node.querySelector<HTMLInputElement>('input:not([type=hidden])')?.focus()
    }} onCancel={event => { if (busy) event.preventDefault() }} onClose={close}>
    <div className="st-head"><h2 id={id}>{title}</h2>
      <button className="st-icon" type="button" aria-label="Zavřít" disabled={busy} onClick={close}>
        <X size={16}/><span className="header-tip">Zavřít</span>
      </button>
    </div>
    {children}
  </dialog>, document.body)
}

export function Choice({ checked, onChange, children, radio }: {
  checked: boolean; onChange: () => void; children: ReactNode; radio?: boolean
}) {
  return <label className="st-choice">
    <input type={radio ? 'radio' : 'checkbox'} name={radio ? 'duration' : undefined} checked={checked} onChange={onChange}/>
    <span aria-hidden="true">{!radio && checked && <Check size={13} strokeWidth={3}/>}</span>{children}
  </label>
}

// A native popover supplies light dismissal, Escape and focus return without clipping inside a panel.
export function Menu({ label, button, children }: { label: string; button: ReactNode; children: ReactNode }) {
  const id = useId()
  const anchor = useRef<HTMLButtonElement>(null)
  return <>
    <button ref={anchor} type="button" className="ui-button st-menu-button" aria-label={label} popoverTarget={id}
      onClick={event => {
        const rect = event.currentTarget.getBoundingClientRect()
        const popup = document.getElementById(id)!
        popup.style.left = Math.max(8, rect.right - 210) + 'px'
        popup.style.top = rect.bottom + 225 < innerHeight ? rect.bottom + 5 + 'px' : 'auto'
        popup.style.bottom = rect.bottom + 225 < innerHeight ? 'auto' : innerHeight - rect.top + 5 + 'px'
      }}>{button}</button>
    <div popover="auto" id={id} className="st-menu" role="group" aria-label={label}
      onClick={event => {
        if ((event.target as Element).closest('button')) {
          event.currentTarget.hidePopover()
          anchor.current?.focus()
        }
      }} onKeyDown={event => {
        if (!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return
        event.preventDefault()
        const items = Array.from(event.currentTarget.querySelectorAll('button'))
        const i = items.findIndex(b => b === document.activeElement)
        items[event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 :
          (i + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
      }}>{children}</div>
  </>
}
