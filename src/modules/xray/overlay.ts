import { names, type Entry, type Mode } from './layers'

const icon = (path: string) => `<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`
const copy = icon('M9 9h12v12H9z M5 15H3V3h12v2')
const check = icon('M4 13l5 5L20 6')
const grip = icon('M9 5h.3M15 5h.3M9 12h.3M15 12h.3M9 19h.3M15 19h.3')
const modeIcons = {
  Universal: 'M3 3l7 17 2.5-7.5L20 10z',
  Assets: 'M12 2l9 5v10l-9 5-9-5V7z M3 7l9 5 9-5m-9 5v10',
  Components: 'M12 2l5 5-5 5-5-5z M7 12l5 5-5 5-5-5z M17 12l5 5-5 5-5-5z',
  Headings: 'M5 4v16M19 4v16M5 12h14',
  Links: 'M10 14l4-4m-2-3 2-2a4 4 0 016 6l-3 3m-5 3-2 2a4 4 0 01-6-6l3-3',
  Images: 'M3 3h18v18H3z M3 17l5-5 4 4 5-6 4 4M8 8h.1',
}

const template = `<style>
:host{font:12.5px/1.35 Inter,system-ui,sans-serif;color:#18181b}
*{box-sizing:border-box}
[hidden]{display:none!important}
.bar,.tip,.menu{position:absolute;background:white;border:1px solid #d4d4d8;border-radius:12px;box-shadow:0 10px 28px #1018282e,0 1px 3px #10182814}
.bar{z-index:3;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:8px;padding:6px 8px 6px 12px;border-radius:9999px;max-width:calc(100% - 12px);user-select:none}
button{color:inherit;font:inherit;font-weight:550;display:flex;align-items:center;justify-content:center;gap:7px;min-height:28px;min-width:28px;border:0;border-radius:8px;background:transparent;cursor:pointer;padding:6px}
button:hover,.menu [aria-checked=true]{background:#f4f4f5}
svg{width:14px;height:14px;flex-shrink:0}
.bar i{height:18px;border-left:1px solid #e4e6eb}
button:focus-visible{outline:2px solid #222;outline-offset:1px}
.drag{cursor:grab;touch-action:none;gap:6px;font-weight:600;padding:0}
.drag:active{cursor:grabbing}.drag svg:first-child{stroke-width:3;color:#a1a1aa}
.mode{padding:0 11px;height:30px;font-size:12px;background:#18181b;color:white;border-radius:999px}.mode:hover{background:#303033}
.menu{display:grid;gap:2px;z-index:4;padding:5px;overflow:auto;width:min(196px,calc(100vw - 12px))}
.menu button{justify-content:flex-start;padding:6px 10px;gap:8px;font-weight:500;line-height:1.2}
.menu button:first-child{margin-bottom:7px;position:relative}
.menu button:first-child::after{content:'';position:absolute;bottom:-5px;left:6px;right:6px;border-bottom:1px solid #eceef2}
.mode[aria-expanded=true] svg:last-child{transform:rotate(180deg)}
.menu button svg:last-child{margin-left:auto}
.menu button[aria-checked=false] svg:last-child{visibility:hidden}
nav{display:flex;align-items:center;gap:2px}
small{font-variant-numeric:tabular-nums;white-space:nowrap;color:#555;font-size:12px}
.close{border-radius:50%;color:#52525b}
.box{position:absolute;border:2px solid var(--layer);pointer-events:none;border-radius:4px}
.faq-count{position:absolute;pointer-events:none;white-space:nowrap;font-size:11.5px;line-height:18px;font-weight:600;
  color:var(--layer);background:#f0fdfa;border:1px solid #99d9d2;padding:0 7px;border-radius:999px}
.box.active{outline:2px solid white;outline-offset:1px;box-shadow:0 0 0 4px #18181b99}
.box span{position:absolute;border-radius:4px;display:block;width:max-content;max-width:min(220px,70vw);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;background:var(--layer);color:white;padding:2px 6px;font-size:12px}
.tip{z-index:2;width:max-content;min-width:min(var(--width),calc(100% - 16px));max-width:min(560px,calc(100% - 16px));pointer-events:none;overflow:auto;overscroll-behavior:contain;padding:12px 14px}
.tip.pinned{pointer-events:auto;border:1.5px solid #18181b;box-shadow:0 12px 32px #10182833,0 2px 6px #10182814}
.tip:not(.pinned) .facts{gap:5px;padding:7px 0}
.tip:not(.pinned) header{line-height:1.2}
.tip:not(.pinned) footer{padding-top:6px;line-height:1.2}
header,footer,.fact,.fact div{display:flex;align-items:center;gap:7px}
header{font-weight:600;padding-bottom:7px;border-bottom:1px solid #eceef2}
header span{flex:1}
header button,.fact button,footer button{border:1px solid #e4e6eb;border-radius:6px;color:#52525b}
header button{background:#fafafb;min-width:24px;min-height:24px;padding:4px}
.facts{display:grid;grid-template-columns:minmax(0,1fr);gap:6px;padding:8px 0}
.fact{overflow-wrap:anywhere;gap:5px;font-size:12px;font-weight:500}
.fact div{min-width:0;flex:1;justify-content:space-between;gap:8px}
.fact small{color:#71717a}
.fact span{text-align:right;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.fact span.full{white-space:pre-wrap;overflow-wrap:anywhere}
.fact .expand[aria-expanded=true] svg{transform:rotate(180deg)}
.fact .mono{font:11.5px/1.35 ui-monospace,monospace;padding:1px 6px;background:#f4f4f5;border-radius:4px}
.fact button{padding:4px;min-width:22px;min-height:22px;border-radius:5px}
.fact svg{width:12px;height:12px}
footer{border-top:1px solid #eceef2;padding-top:7px;color:#71717a;font-size:11px;gap:5px}
footer button{min-height:26px;padding:0 8px;font-weight:500;font-size:11.5px}
footer .unpin{margin-left:auto}
footer .detail{background:#18181b;color:white;padding:0 10px;border:none;gap:4px}
footer .detail:hover{background:#333}
@media(max-width:480px){.bar{gap:1px;padding:4px}.drag{padding:4px}.drag span,.drag svg:nth-child(2),.mode svg:first-child{display:none}.mode{padding:5px;font-size:12px}.bar button{min-width:24px}.bar svg{width:14px}}
</style>
<div class="bar" role="toolbar" aria-label="AXO X-Ray">
  <button class="drag" aria-label="Přesunout lištu" title="Přesunout lištu tažením nebo šipkami">${grip}${icon('M5 5h14v14H5z M3 12h3m12 0h3M12 3v3m0 12v3 M9 12a3 3 0 106 0 3 3 0 10-6 0')}<span>X-Ray</span></button><i></i>
  <button class="mode" aria-haspopup="menu" aria-expanded="false"></button>
  <nav><button aria-label="Předchozí výskyt" title="Předchozí výskyt">${icon('M15 5l-7 7 7 7')}</button>
  <small role="status"></small>
  <button aria-label="Další výskyt" title="Další výskyt">${icon('M9 5l7 7-7 7')}</button></nav>
  <button class="close" aria-label="Vypnout X-Ray" title="Vypnout X-Ray (Esc)">${icon('M5 5l14 14M19 5L5 19')}</button>
</div>
<div class="menu" hidden role="menu" aria-label="Režim X-Ray"></div>
<div class="outlines"></div>
<aside class="tip" hidden>
  <header></header><div class="facts"></div><footer></footer>
</aside>`

const clamp = (n: number, max: number) => Math.max(6, Math.min(n, max - 6))
function place(node: HTMLElement, x: number, y: number) {
  node.style.left = clamp(x, innerWidth - node.offsetWidth) + 'px'
  node.style.top = clamp(y, innerHeight - node.offsetHeight) + 'px'
}

type Actions = {
  choose: (mode: Mode) => void; step: (direction: number) => void; stop: () => void
  unpin: () => void; detail: (entry: Entry) => void; schedule: () => void
  valid: (entry: Entry) => boolean
}

export function overlay(root: ShadowRoot, actions: Actions) {
  // All interpolations in the template are constants. Page values go through textContent only.
  root.innerHTML = template
  const get = (selector: string) => root.querySelector<HTMLElement>(selector)!
  const bar = get('.bar'), mode = get('.mode'), drag = get('.drag'), menu = get('.menu')
  const tip = get('.tip'), header = get('header'), footer = get('footer'), facts = get('.facts')
  const status = get('small')
  const ui = root.ownerDocument
  const outlines = get('.outlines')
  const button = (label: string, run: () => void) => {
    const b = ui.createElement('button')
    b.textContent = label
    b.addEventListener('click', run)
    return b
  }
  let position: { x:number; y:number } | undefined
  let offset: { x:number; y:number } | undefined
  let current: Entry | undefined
  let pinned = false
  let selected: Mode
  const options = (Object.keys(names) as Mode[]).map(name => {
    const option = button(names[name], () => { closeMenu(); actions.choose(name) })
    option.dataset.layer = name
    option.setAttribute('role','menuitemradio')
    option.innerHTML = icon(modeIcons[name]) + names[name] + check
    menu.append(option)
    return option
  })
  function closeMenu() {
    menu.hidden = true
    mode.setAttribute('aria-expanded','false')
    mode.focus()
  }
  function update(layer: Mode, index: number, total: number, partial: boolean) {
    if (selected !== layer) {
      selected = layer
      mode.innerHTML = icon(modeIcons[layer]) + names[layer] + icon('M6 9l6 6 6-6')
      for (const option of options) option.setAttribute('aria-checked', String(option.dataset.layer === layer))
    }
    get('nav').hidden = layer === 'Universal' && !partial
    const count = (index < 0 ? '–' : index + 1) + ' / ' + total
    status.textContent = count + (partial ? ' *' : '')
    status.title = partial ? 'Částečná data' : 'Výskyty'
    status.setAttribute('aria-label', count + (partial ? ' · částečná data' : ''))
  }
  mode.addEventListener('click', () => {
    if (!menu.hidden) return closeMenu()
    menu.hidden = false
    mode.setAttribute('aria-expanded','true')
    actions.schedule()
    options.find(b => b.dataset.layer === selected)?.focus()
  })
  get('nav button:first-child').addEventListener('click', () => actions.step(-1))
  get('nav button:last-child').addEventListener('click', () => actions.step(1))
  get('.close').addEventListener('click', actions.stop)
  drag.addEventListener('pointerdown', e => {
    closeMenu()
    drag.setPointerCapture(e.pointerId)
    offset = { x:e.clientX - bar.offsetLeft, y:e.clientY - bar.offsetTop }
  })
  drag.addEventListener('pointermove', e => {
    if (offset) {
      position = {x:e.clientX - offset.x, y:e.clientY - offset.y}
      actions.schedule()
    }
  })
  drag.addEventListener('lostpointercapture', () => { offset = undefined })
  for (const node of [bar, menu, tip]) {
    node.addEventListener('pointermove', e => e.stopPropagation())
    node.addEventListener('click', e => e.stopPropagation())
  }
  for (const node of [menu,tip]) node.addEventListener('wheel', e => e.stopPropagation())
  ui.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); return }
    const focus = root.activeElement
    if (e.key === 'Tab') {
      const controls = (menu.hidden ? [...root.querySelectorAll('button')] : options).filter(b => b.getClientRects().length)
      const i = controls.indexOf(focus as HTMLButtonElement)
      e.preventDefault()
      controls[(Math.max(i,-1) + (e.shiftKey ? -1 : 1) + controls.length) % controls.length]?.focus()
    } else if (e.key.startsWith('Arrow')) {
      e.preventDefault()
      const d = e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 1
      if (!menu.hidden) options[(options.indexOf(focus as HTMLButtonElement) + d + options.length) % options.length].focus()
      else if (focus === drag) {
        const horizontal = /Left|Right/.test(e.key)
        position = {x:bar.offsetLeft + (horizontal ? 20*d : 0), y:bar.offsetTop + (horizontal ? 0 : 20*d)}
        actions.schedule()
      } else actions.step(d)
    }
  })
  ui.addEventListener('keyup', e => { if (e.key === 'Escape') actions.stop() })

  const expandable: {text: HTMLElement; toggle: HTMLButtonElement}[] = []
  function card(entry: Entry, pin: boolean) {
    const width = entry.section === 'Headings' ? 236 : entry.section === 'Links' ? 344 :
      entry.section === 'Images' ? (entry.title === 'Obrázek s odkazem' ? (pin ? 312 : 284) : 340) : 280
    tip.style.setProperty('--width', width + 'px')
    const unpin = () => { actions.unpin(); mode.focus() }
    const title = ui.createElement('span')
    title.textContent = entry.title
    header.innerHTML = icon(modeIcons[entry.layer])
    header.append(title)
    if (pin) {
      const badge = button('', unpin)
      badge.title = 'Odepnout'
      badge.setAttribute('aria-label', 'Odepnout')
      badge.innerHTML = icon('M2 2l20 20M9 4l1-2 12 12-2 1m-4 2-1 5-6-6-6 6 6-6-6-6 5-1')
      header.append(badge)
    }
    facts.replaceChildren()
    expandable.length = 0
    tip.scrollTop = 0
    for (const [label, value] of entry.facts) {
      const row = ui.createElement('div')
      row.className = 'fact'
      const field = ui.createElement('div'), key = ui.createElement('small'), text = ui.createElement('span')
      key.textContent = label
      if (value && /ID|Úroveň/.test(label)) text.className = 'mono'
      text.textContent = value || 'Nedostupné'
      field.append(key, text)
      row.append(field)
      if (pin && value) {
        const b = button('', async () => {
          if (!actions.valid(entry)) return
          try {
            await navigator.clipboard.writeText(value)
            b.innerHTML = check
            b.title = 'Zkopírováno'
          } catch { b.textContent = 'Nelze kopírovat' }
          setTimeout(reset, 1600)
        })
        function reset() { b.innerHTML = copy; b.title = 'Kopírovat · ' + label }
        reset()
        b.setAttribute('aria-label', b.title)
        row.append(b)
        const toggle = button('', () => {
          const full = text.classList.toggle('full')
          toggle.setAttribute('aria-expanded', String(full))
          toggle.title = (full ? 'Zkrátit · ' : 'Zobrazit celé · ') + label
          toggle.setAttribute('aria-label', toggle.title)
          actions.schedule()
        })
        toggle.hidden = true
        toggle.className = 'expand'
        toggle.innerHTML = icon('M5 9l7 7 7-7')
        toggle.title = 'Zobrazit celé · ' + label
        toggle.setAttribute('aria-label', toggle.title)
        toggle.setAttribute('aria-expanded', 'false')
        expandable.push({text, toggle})
        row.append(toggle)
      }
      facts.append(row)
    }
    footer.replaceChildren()
    if (!pin) footer.innerHTML = icon('M7 3h10v2l-2 2v5l4 4H5l4-4V7L7 5zM12 16v6') + 'Kliknutím připnout'
    else {
      if (entry.section) {
        const detail = button('Detail', () => actions.detail(entry))
        detail.className = 'detail'
        detail.insertAdjacentHTML('beforeend', icon('M6 18L18 6M7 6h11v11'))
        footer.append(detail)
      }
      const release = button('Odepnout', unpin)
      release.className = 'unpin'
      footer.append(release)
    }
  }

  function render(entry: Entry | undefined, rect: DOMRect | undefined, pin: boolean) {
    place(bar, position?.x ?? (innerWidth - bar.offsetWidth)/2, position?.y ?? innerHeight - bar.offsetHeight - 20)
    const bounds = bar.getBoundingClientRect()
    const above = bounds.top - 14, below = innerHeight - bounds.bottom - 14
    if (!menu.hidden) {
      menu.style.maxHeight = Math.max(above,below) + 'px'
      place(menu, bounds.right - menu.offsetWidth - 16, above > below ? bounds.top - menu.offsetHeight - 10 : bounds.bottom + 10)
    }
    tip.hidden = !entry || !rect || !menu.hidden
    if (!entry || !rect) { current = undefined; return }
    if (!menu.hidden) return
    if (current !== entry || pin !== pinned) {
      current = entry
      pinned = pin
      tip.classList.toggle('pinned', pin)
      card(entry, pin)
    }
    // Choose the closest space clear of both the element and the movable toolbar.
    const upper = above >= below
    const top = upper ? 6 : bounds.bottom + 8
    const bottom = upper ? bounds.top - 8 : innerHeight - 6
    tip.style.maxHeight = Math.max(36,bottom - top) + 'px'
    for (const {text, toggle} of expandable) {
      if (!text.classList.contains('full')) {
        const extra = toggle.hidden ? 0 : toggle.offsetWidth + 5
        toggle.hidden = text.scrollWidth <= text.clientWidth + extra
      }
    }
    const w = tip.offsetWidth, h = tip.offsetHeight
    let x = rect.left, y = rect.bottom + 12
    if (y + h > bottom) {
      if (rect.top - h - 12 >= top) y = rect.top - h - 12
      else if (rect.right + w + 16 <= innerWidth || rect.left >= w + 16) {
        x = rect.right + w + 16 <= innerWidth ? rect.right + 10 : rect.left - w - 10
        y = rect.top
      } else if (rect.top - top > bottom - rect.bottom) y = rect.top - h - 12
    }
    if (entry.layer === 'Headings' && rect.top - h - 10 >= top) {
      x = rect.left + (rect.width - w)/2
      y = rect.top - h - 10
    } else if (entry.layer === 'Components' && rect.width > w + 48 && rect.height > h + 40) {
      x = rect.right - w - Math.min(120,rect.width/12)
      y = rect.bottom - h - 18
    }
    place(tip,x,Math.max(top,Math.min(y,bottom-h)))
  }
  return { outlines, mode, render, update, dismiss: () => { if (menu.hidden) return false; closeMenu(); actions.schedule(); return true } }
}
