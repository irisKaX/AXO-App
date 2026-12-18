import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Check, ChevronLeft, ChevronRight, Expand, Grid2X2, Image, Layers, Palette, Scan, X } from 'lucide-react'
import { bodies, centers, frames, inks, layouts, presets, qrStyles, type Artwork, type Paint, type QrStyle } from './qrDesign'
import { encodeQr, isHex, maximumLogo, qrPreview, renderQr } from './qrGenerator'
import { finder } from './qrPaths'

const sections = { Styly: Layers, Vzory: Grid2X2, Rohy: Scan, Barvy: Palette, Logo: Image }
export type Section = keyof typeof sections
const palettes = Object.entries(inks)

export type Look = {
  art: Artwork
  style: QrStyle
  whiteLogo: boolean
  logoSize: number
  background: string
  transparent: boolean
}
export const initialLook: Look = { art: presets[qrStyles[0]], style: qrStyles[0], whiteLogo: false, logoSize: 18,
  background: '#FFFFFF', transparent: false }

function ColorField({ label, value, onChange, disabled }: {
  label: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}) {
  return <div className="qr-field">
    <span>{label}</span>
    <div>
      <input type="color" aria-label={`Výběr barvy – ${label}`} value={isHex(value) ? value : '#000000'}
        disabled={disabled} onChange={(event) => onChange(event.target.value)} />
      <label><span className="sr-only">{label}</span><input type="text" value={value}
        maxLength={7} spellCheck={false} disabled={disabled} aria-invalid={!disabled && !isHex(value)}
        onChange={(event) => onChange(event.target.value)} /></label>
    </div>
  </div>
}

function Colors({ look, change }: { look: Look, change: (look: Look) => void }) {
  const { art, background, transparent } = look
  const { paint } = art
  const { layout, colors, angle } = paint
  const set = (next: Partial<Artwork>) => change({ ...look, art: { ...art, ...next } })
  const paintWith = (next: Partial<Paint>) => set({ paint: { ...paint, ...next } })
  const activeColors = layout === 'Jedna barva' ? colors.slice(0, 1) : colors
  return <div className="qr-colors">
    <div className="qr-inks" role="group" aria-label="Barevné palety">
      {palettes.map(([name, ink]) => (
        <button key={name} type="button" aria-label={name} aria-pressed={paint === ink} data-tip={name}
          onClick={() => set({ paint: ink })}>
          <span style={{ background: ink.colors.length === 1 ? ink.colors[0] :
            ink.layout === 'Přechod' || ink.layout === 'Záře' ? `linear-gradient(125deg,${ink.colors.join(',')})` : undefined }}>
            {ink.colors.length > 1 && ink.layout !== 'Přechod' && ink.layout !== 'Záře' &&
              ink.colors.map(color => <i key={color} style={{ background: color }} />)}
          </span>
        </button>
      ))}
    </div>
    <div className="qr-row">
      <label>Rozložení barev
        <select className="ui-field" value={layout} onChange={event => {
          const layout = event.target.value as Paint['layout']
          paintWith({ layout, colors: layout !== 'Jedna barva' && colors.length === 1 ? [...colors, '#8720D6'] : colors })
        }}>{layouts.map(name => <option key={name}>{name}</option>)}</select>
      </label>
      {layout === 'Přechod' && <label>Úhel {angle}° <input type="range" min={0} max={360} step={5}
        value={angle} onChange={event => paintWith({ angle: event.target.valueAsNumber })} /></label>}
      {layout !== 'Jedna barva' && <>
        <button className="ui-button ui-button-sm" disabled={colors.length >= 5}
          onClick={() => paintWith({ colors: [...colors, '#006866'] })}>Přidat barvu</button>
        <button className="ui-button ui-button-sm" disabled={colors.length <= 2}
          onClick={() => paintWith({ colors: colors.slice(0,-1) })}>Odebrat poslední</button>
      </>}
    </div>
    <div className="qr-row">
      {activeColors.map((color, i) => <ColorField key={i} label={i ? `Barva ${i+1}` : 'Barva kódu'} value={color}
        onChange={value => paintWith({ colors: colors.map((old,j) => i === j ? value : old) })} />)}
    </div>
    <div className="qr-row">
      <ColorField label="Barva pozadí" value={background} disabled={transparent}
        onChange={background => change({ ...look, background })} />
      <label><input type="checkbox" checked={transparent}
        onChange={event => change({ ...look, transparent: event.target.checked })} />Průhledné pozadí</label>
    </div>
  </div>
}

function Choices({ children, title }: { children: ReactNode, title: string }) {
  return <div role="group" aria-label={title}><h4>{title}</h4><div className="qr-eyes">{children}</div></div>
}

function Corners({ art, set }: { art: Artwork, set: (art: Partial<Artwork>) => void }) {
  const { frame, center, frameColor, centerColor } = art
  const icon = (outline: Artwork['frame'], dot: Artwork['center']) => {
    const drawing = finder(outline, dot, '#00001E', '#0050FF')
    return <img alt="" src={qrPreview(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 7 7">${drawing}</svg>`)} />
  }
  return <div className="qr-corners">
    <Choices title="Rámeček">
      {frames.map(name => <button key={name} aria-pressed={frame === name} onClick={() => set({ frame: name })}>
        {icon(name, center)}{name}</button>)}
    </Choices>
    <Choices title="Střed">
      {centers.map(name => <button key={name} aria-pressed={center === name} onClick={() => set({ center: name })}>
        {icon(frame, name)}{name}</button>)}
    </Choices>
    <div className="qr-row">
      <label><input type="checkbox" checked={frameColor !== undefined} onChange={e => set(e.target.checked ?
        { frameColor: art.paint.colors[0], centerColor: art.paint.colors[0] } :
        { frameColor: undefined, centerColor: undefined })} />Vlastní barvy rohů</label>
      {frameColor !== undefined && <>
        <ColorField label="Rámeček" value={frameColor} onChange={frameColor => set({ frameColor })} />
        <ColorField label="Střed" value={centerColor ?? frameColor} onChange={centerColor => set({ centerColor })} />
      </>}
    </div>
  </div>
}

function thumbnails(payload: string, look: Omit<Look, 'style'>, section: Section, start: number, expanded: boolean) {
  const end = expanded ? Infinity : start + 10
  const matrices = new Map<boolean, ReturnType<typeof encodeQr>>()
  const draw = (art: Artwork, whiteLogo = look.whiteLogo) => {
    try {
      if (!matrices.has(art.logo)) matrices.set(art.logo, encodeQr(payload || 'AXO QR', art.logo))
      return qrPreview(renderQr(matrices.get(art.logo)!, {
        art, style: qrStyles[0], foreground: art.paint.colors[0], whiteLogo, logoSize: look.logoSize,
        background: look.background, transparent: look.transparent, margin: 4, width: 256, height: 256,
      }))
    } catch { return '' }
  }
  if (section === 'Styly') return qrStyles.slice(start, end).map(name => ({ name, url: draw(presets[name]) }))
  if (section === 'Vzory') return bodies.slice(start, end).map(body => ({ name: body, url: draw({ ...look.art, body }) }))
  if (section === 'Barvy' && expanded) return palettes.map(([name, paint]) =>
    ({ name, url: draw({ ...look.art, paint }) }))
  if (section === 'Logo') return ['Bez loga', 'Modré na bílé', 'Bílé na modré'].map((name, i) =>
    ({ name, url: draw({ ...look.art, logo: i > 0 }, i === 2) }))
  return []
}

export function QrStudio({ payload, look, change, choose, section, switchTo, page, setPage }: {
  payload: string, look: Look, change: (look: Look) => void, choose: (style: QrStyle) => void,
  section: Section, switchTo: (tab: Section) => void, page?: number, setPage: (offset?: number) => void,
}) {
  const { art, style, whiteLogo, logoSize } = look
  const dialog = useRef<HTMLDialogElement>(null)
  const [expanded, setExpanded] = useState(false)
  const set = (patch: Partial<Artwork>) => change({ ...look, art: { ...art, ...patch } })
  const wall = section === 'Styly' || section === 'Vzory'
  const active = section === 'Styly' ? (art === presets[style] ? qrStyles.indexOf(style) : -1)
    : section === 'Vzory' ? bodies.indexOf(art.body)
    : section === 'Barvy' ? palettes.findIndex(([, ink]) => ink === art.paint)
    : art.logo ? whiteLogo ? 2 : 1 : 0
  const offset = wall ? page ?? (active >= 10 ? 10 : 0) : 0
  const start = expanded ? 0 : offset
  // Preset thumbnails don't depend on which tile is selected.
  const { background, transparent } = look
  const tileArt = section === 'Styly' ? initialLook.art : art
  const pictures = useMemo(() => thumbnails(payload, {
    art: tileArt, background, transparent, whiteLogo, logoSize,
  }, section, start, expanded), [payload, tileArt, background, transparent, whiteLogo, logoSize, section, start, expanded])
  function select(index: number) {
    if (section === 'Styly') choose(qrStyles[index])
    if (section === 'Vzory') set({ body: bodies[index] })
    if (section === 'Barvy') set({ paint: palettes[index][1] })
    if (section === 'Logo') change({ ...look, whiteLogo: index === 2, art: { ...art, logo: index > 0 } })
    setPage()
    dialog.current?.close()
  }
  function cards(from: number, count: number) {
    return pictures.slice(from - start, from - start + count).map(({ name, url }, i) => (
      <button key={name} type="button" aria-pressed={active === from + i} onClick={() => select(from + i)}
        className="qr-choice" disabled={!url}>
        {url ? <img src={url} alt="" /> : <small>Zkontrolujte délku obsahu a barvy</small>}
        <span>{name}</span>{active === from + i && <Check size={16} aria-hidden />}
      </button>
    ))
  }
  return <div className="qr-studio">
    <div className="qr-bar">
      <div role="group" aria-label="Vzhled QR kódu" className="qr-sections">
        {(Object.keys(sections) as Section[]).map(name => {
          const Icon = sections[name]
          return <button key={name} type="button" aria-pressed={section === name}
            onClick={() => { switchTo(name); setPage() }}>
            <Icon size={16} aria-hidden />{name}
          </button>
        })}
      </div>
      {(wall || section === 'Barvy') && <div className="qr-pages">
        {wall && <>
          <button aria-label="Předchozí strana" disabled={!offset} onClick={() => setPage(0)}><ChevronLeft size={17} /></button>
          <span>{offset ? 2 : 1} / 2</span>
          <button aria-label="Další strana" disabled={offset > 0} onClick={() => setPage(10)}><ChevronRight size={17} /></button>
        </>}
        <button aria-label="Rozbalit galerii" data-tip="Rozbalit galerii" onClick={() => {
          setExpanded(true)
          dialog.current?.showModal()
        }}><Expand size={16} /></button>
      </div>}
    </div>
    {wall && <div className="qr-grid" role="group" aria-label={section}>{cards(offset, 10)}</div>}
    {(wall || section === 'Barvy') && (
      <dialog ref={dialog} onClose={() => setExpanded(false)} className="qr-wall" aria-label="Porovnání QR kódů">
        <header><h2>{section} QR kódu</h2><button className="ui-button" aria-label="Zavřít galerii" onClick={() => dialog.current?.close()}><X size={18}/></button></header>
        {expanded && <div className="qr-grid">{cards(0, pictures.length)}</div>}
      </dialog>
    )}
    {section === 'Barvy' && <Colors look={look} change={change} />}
    {section === 'Rohy' && <Corners art={art} set={set} />}
    {section === 'Logo' && <div className="qr-brand">
      <div className="qr-grid" role="group" aria-label="Barva loga O₂">{cards(0, 3)}</div>
      <label className="qr-row">Velikost loga
        <input type="range" min={5} max={maximumLogo} value={logoSize} disabled={!art.logo}
          onChange={event => change({ ...look, logoSize: event.target.valueAsNumber })} />{logoSize} %
      </label>
    </div>}
  </div>
}
