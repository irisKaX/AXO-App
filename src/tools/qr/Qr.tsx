import '@fontsource-variable/outfit'
import './qr.css'
import { presets } from './qrDesign'
import { QrStudio, initialLook, type Look, type Section } from './QrStudio'
import type { DashboardTools } from '../../app/dashboardTools'
import { useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { ScanLine, Undo2, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Copy, Download, PencilLine,
  Link2, Mail, MessageSquare, Phone, QrCode, RotateCcw, SlidersHorizontal, Text, Unlink2 } from 'lucide-react'
import type { WorkspaceImage } from '../../core/data/imageWorkspace'
import { Screen } from '../../components/shell/Screen'
import { downloadImage, safeFilename } from '../../core/services/webp'
import {
  encodeQr, exportQr, isHex, minimumMargin, readExport,
  qrContrast, qrPayload, qrPreview, qrStyles, qrTypes, renderQr, type QrStyle, type QrType,
} from './qrGenerator'

const field = 'ui-field min-w-0 w-full'
const heading = 'text-sm font-semibold'
// #103 template B: two equally tall panels 55/45 that scroll on their own.
const panel = 'panel flex flex-col'
const group = 'space-y-2 border-t border-border pt-2 lg:[@media(max-height:820px)]:space-y-1.5 lg:[@media(max-height:820px)]:pt-1.5'
const formats = { png: 'PNG', svg: 'SVG', webp: 'WebP' }
type Format = keyof typeof formats
const defaults = { margin: 4, trim: false, width: 1024, height: 1024, filename: 'axo-qr', linked: true, format: 'png' as Format }

const content = {
  URL: { icon: Link2, label: 'URL adresa', placeholder: 'https://www.o2.cz/osobni/oneplay', prompt: 'Zadejte cílovou URL adresu' },
  Text: { icon: Text, label: 'Text', placeholder: 'Například krátký vzkaz', prompt: 'Napište text pro QR kód' },
  Telefon: { icon: Phone, label: 'Telefonní číslo', placeholder: '+420 123 456 789', prompt: 'Zadejte číslo pro volání' },
  SMS: { icon: MessageSquare, label: 'Telefonní číslo', placeholder: '+420 123 456 789', prompt: 'Zadejte číslo příjemce SMS' },
  'E-mail': { icon: Mail, label: 'E-mailová adresa příjemce', placeholder: 'redakce@axo-media.cz', prompt: 'Vyplňte e-mail příjemce' },
}

export function Qr({ quick, hidden, url, onEdit }: {
  quick?: DashboardTools['qr']
  hidden: boolean
  url: string
  onEdit: (image: WorkspaceImage) => void
}) {
  const [type, setType] = useState<QrType>('URL')
  const [values, setValues] = useState<Record<QrType, string>>({ URL: '', Text: '', Telefon: '', SMS: '', 'E-mail': '' })
  const [subject, setSubject] = useState('')
  const [sms, setSms] = useState('')
  const [message, setMessage] = useState('')
  const [look, setLook] = useState(initialLook)
  const [history, setHistory] = useState<Look[]>([])
  const [section, switchTo] = useState<Section>('Styly')
  const [page, setPage] = useState<number>()
  const [scan, setScan] = useState<{ svg: string, format: Format, result: 'waiting' | 'ok' | 'failed' | 'error' }>()
  const { style, art, background, transparent, whiteLogo, logoSize } = look
  const foreground = art.paint.colors[0]
  const [settings, setSettings] = useState(defaults)
  const [status, setStatus] = useState('')
  const [advanced, setAdvanced] = useState(false)
  const typeTabs = useRef<Array<HTMLButtonElement | null>>([])
  const value = values[type]
  const logo = art.logo
  const { width, height, margin, trim, filename, format, linked } = settings
  const position = qrStyles.indexOf(style)
  const { label, placeholder, prompt } = content[type]

  function update<K extends keyof typeof defaults>(key: K, value: (typeof defaults)[K]) {
    setSettings((current) => ({ ...current, [key]: value }))
    setStatus('')
  }

  function updateValue(value: string) {
    setValues((current) => ({ ...current, [type]: value }))
    setStatus('')
  }

  function chooseType(next: QrType) {
    setType(next)
    setStatus('')
  }

  function navigateTypes(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const positions = {
      ArrowLeft: (index + qrTypes.length - 1) % qrTypes.length,
      ArrowRight: (index + 1) % qrTypes.length,
      Home: 0,
      End: qrTypes.length - 1,
    }
    const next = positions[event.key as keyof typeof positions]
    if (typeof next !== 'number') return
    event.preventDefault()
    chooseType(qrTypes[next])
    typeTabs.current[next]?.focus()
  }

  function change(next: Look) {
    setHistory(items => [...items.slice(-24), look])
    setPage(undefined)
    setLook(next)
    setStatus('')
  }

  function chooseStyle(next: QrStyle) {
    change({ ...look, style: next, art: presets[next] })
  }

  function undo() {
    if (!history.length) return
    setPage(undefined)
    setLook(history[history.length - 1])
    setHistory(history.slice(0, -1))
    setStatus('')
  }

  useImperativeHandle(quick, () => ({ open(next, input) {
    setType(next)
    setValues(current => ({...current, [next]:input}))
    reset()
    setStatus('')
  } }))

  function reset() {
    setPage(undefined)
    setLook(initialLook)
    setHistory([])
    setStatus('')
    setScan(undefined)
    switchTo('Styly')
    setSettings(defaults)
    setAdvanced(false)
  }

  const encoded = useMemo(() => {
    try {
      const payload = qrPayload(type, value, subject, type === 'SMS' ? sms : message)
      if (!payload) return {}
      try { return { payload, matrix: encodeQr(payload, logo) } }
      catch { return { payload, error: 'Obsah je příliš dlouhý. Zkraťte ho nebo zkuste styl bez loga.' } }
    } catch (error) {
      return { error: error instanceof Error && error.message.startsWith('Zadejte')
        ? error.message : 'Obsah je příliš dlouhý pro jeden QR kód.' }
    }
  }, [type, value, subject, sms, message, logo])

  const colors = art.paint.layout === 'Jedna barva' ? [foreground] : [...art.paint.colors]
  if (art.frameColor !== undefined) colors.push(art.frameColor)
  if (art.centerColor !== undefined) colors.push(art.centerColor)
  const colorsValid = colors.every(isHex) && (transparent || isHex(background))
  const dimensionsValid = [width, height].every((side) => Number.isInteger(side) && side >= 128 && side <= 4096)
  const marginValid = Number.isInteger(margin) && margin >= 0 && margin <= 24
  const svg = useMemo(() => encoded.matrix && colorsValid && dimensionsValid && (trim || marginValid)
    ? renderQr(encoded.matrix, { art, style, foreground, background, transparent, margin: trim ? minimumMargin : margin,
      whiteLogo, logoSize, width, height })
    : undefined, [encoded.matrix, colorsValid, dimensionsValid, marginValid, art, style, foreground, background,
      transparent, margin, trim, whiteLogo, logoSize, width, height])

  const contrast = colorsValid ? Math.min(...colors.map(color => qrContrast(color, transparent ? '#FFFFFF' : background))) : 0
  const ratio = contrast ? Math.max(contrast, 1 / contrast) : 0
  const problem = encoded.error || (!colorsValid ? 'Použijte barvy ve formátu #RRGGBB.'
    : !dimensionsValid ? 'Zadejte celé rozměry od 128 do 4096 px.'
    : !trim && !marginValid ? 'Zadejte celý okraj od 0 do 24 modulů.' : '')
  const result = scan && scan.svg === svg && scan.format === format ? scan.result : undefined
  async function checkScan() {
    if (!svg || !encoded.payload) return
    setStatus('')
    setScan({ svg, format, result: 'waiting' })
    try {
      const match = await readExport(svg, format, encoded.payload)
      setScan({ svg, format, result: match ? 'ok' : 'failed' })
    } catch { setScan({ svg, format, result: 'error' }) }
  }
  const tooSmall = encoded.matrix && Math.min(width, height) /
    (encoded.matrix.size + 2 * (trim ? minimumMargin : Math.max(margin, minimumMargin))) < 4
  function repair() {
    if (tooSmall) {
      update('width', Math.max(width, 1024))
      update('height', Math.max(height, 1024))
    }
    if (contrast < 4.5 || result === 'failed') {
      change(initialLook)
      switchTo('Styly')
    }
  }
  const warnings = [
    result === 'failed' && 'Čtečka neověřila zadaný obsah. Zkuste klasický černý styl.',
    result === 'error' && 'Ověření se nepodařilo spustit.',
    !trim && marginValid && margin < minimumMargin && 'Ochranný okraj byl zvětšen na 4 moduly.',
    colorsValid && contrast < 4.5 &&
      'Nízký kontrast může zhoršit čitelnost. Použijte tmavší kód nebo světlejší pozadí.',
    transparent && 'Pro čtení umístěte průhledný QR kód na světlý podklad.',
    svg && tooSmall &&
      'Pro tento kód zvolte větší výstupní rozměry.',
  ].filter(Boolean)

  const baseName = safeFilename(filename.trim().replace(/\.(png|svg|webp)$/i, '') || defaults.filename)
  async function save() {
    if (!svg) return
    try {
      downloadImage(await exportQr(svg, format), `${baseName}.${format}`)
      setStatus(`Soubor ${format.toUpperCase()} je připravený ke stažení.`)
    } catch {
      setStatus(`Export ${format.toUpperCase()} se nezdařil.`)
    }
  }

  async function copy() {
    if (!svg) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': exportQr(svg, 'png') })])
      setStatus('QR kód byl zkopírován.')
    } catch {
      setStatus('Kopírování se nezdařilo. QR kód můžete stáhnout jako PNG.')
    }
  }

  async function openEditor() {
    if (!svg) return
    try {
      const blob = await exportQr(svg, 'png')
      const name = `${baseName}.png`
      const file = new File([blob], name, { type: blob.type })
      const metadata = { width, height, bytes: file.size, format: file.type }
      onEdit({ id: crypto.randomUUID(), source: 'local', original: { name, file, metadata },
        currentMetadata: metadata, outputName: name, status: 'ready' })
    } catch {
      setStatus('QR kód se nepodařilo předat do nástroje.')
    }
  }

  function dimension(side: 'width' | 'height', title: string) {
    return <label className="min-w-0">
      <span className="sr-only">{title} v pixelech</span>
      <input className={`${field} max-w-22 tabular-nums`} type="number" min={128} max={4096}
        value={Number.isNaN(settings[side]) ? '' : settings[side]} onChange={event => {
          const n = event.target.valueAsNumber
          update(side, n)
          if (linked) update(side === 'width' ? 'height' : 'width', n)
        }} />
    </label>
  }

  return (
    <Screen hidden={hidden} title="QR Generátor" label="QR generátor" data-qr-studio=""
      description="Vytvořte vlastní QR kód a ověřte jeho čitelnost."
      actions={<>
        <button className="ui-button" disabled={!history.length} onClick={undo} aria-label="Vrátit změnu vzhledu"><Undo2 size={16}/>Zpět</button>
        <button className="ui-button" aria-label="Obnovit výchozí nastavení" onClick={reset}><RotateCcw size={15}/>Obnovit</button>
      </>}>
      <div className="layout-split">
        <div className={`${panel} qr-config`}>
          <div>
            <div className="sr-only">
              <h3 id="qr-type-label" className={heading}>Typ QR kódu</h3>
              <span className="text-xs text-muted-foreground">Vyberte formát obsahu</span>
            </div>
            <div role="tablist" aria-labelledby="qr-type-label" className="qr-types">
              {qrTypes.map((option, index) => {
                const Icon = content[option].icon
                return <button key={option} type="button" ref={element => { typeTabs.current[index] = element }}
                  id={`qr-type-tab-${index}`} role="tab" aria-selected={type === option}
                  aria-controls={`qr-type-panel-${index}`} tabIndex={type === option ? 0 : -1}
                  onClick={() => chooseType(option)} onKeyDown={event => navigateTypes(event, index)}>
                  <Icon size={18} aria-hidden />{option}
                </button>
              })}
            </div>
          </div>
          {qrTypes.map((option, index) => (
            <div key={option} id={`qr-type-panel-${index}`} role="tabpanel"
              aria-labelledby={`qr-type-tab-${index}`} hidden={type !== option} className={group}>
              {type === option && <>
                <div className={type === 'E-mail' ? 'grid max-w-3xl items-end gap-2 sm:grid-cols-2' : 'max-w-3xl'}>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <label className={heading} htmlFor="qr-input">{label}</label>
                      {type === 'URL' && !encoded.error && (encoded.matrix
                        ? <span className="flex items-center gap-1 text-xs text-success"><CircleCheck size={14} />Platná URL adresa</span>
                        : <span className="text-xs text-muted-foreground">HTTP nebo HTTPS</span>)}
                    </div>
                    {type === 'Text'
                      ? <textarea id="qr-input" rows={3} className={field} value={value} placeholder={placeholder}
                          onChange={event => updateValue(event.target.value)} />
                      : <div className="flex flex-wrap gap-2">
                        <input id="qr-input" className={`${field} flex-1 basis-44 ${type === 'SMS' || type === 'Telefon' ? 'max-w-xs' : ''}`} type={type === 'E-mail' ? 'email' : type === 'URL' ? 'text' : 'tel'}
                          inputMode={type === 'URL' ? 'url' : undefined} value={value} placeholder={placeholder}
                          aria-invalid={Boolean(encoded.error)} onChange={event => updateValue(event.target.value)} />
                        {type === 'URL' && <button className="ui-button" type="button" disabled={!url} onClick={() => updateValue(url)}>
                          <Link2 size={15} />Použít URL z lišty</button>}
                      </div>}
                  </div>
                  {type === 'E-mail' && (
                    <label className="block min-w-0 space-y-1 text-sm">
                      <span className={heading}>Předmět (volitelné)</span>
                      <input className={field} value={subject} placeholder="Dotaz k publikovanému článku"
                        onChange={event => { setSubject(event.target.value); setStatus('') }} />
                    </label>
                  )}
                </div>
                {(type === 'SMS' || type === 'E-mail') && (
                  <label className="block max-w-3xl space-y-1 text-xs">
                    <span>Zpráva (volitelné)</span>
                    <textarea className={`${field} block`} rows={2} value={type === 'SMS' ? sms : message}
                      placeholder={type === 'SMS' ? 'Mám zájem o nabídku.' : 'Dobrý den, rád bych se zeptal na podrobnosti…'}
                      onChange={event => { (type === 'SMS' ? setSms : setMessage)(event.target.value); setStatus('') }} />
                  </label>
                )}
              </>}
            </div>
          ))}
          <QrStudio page={page} setPage={setPage} payload={encoded.payload || ''} look={look} change={change}
            choose={chooseStyle} section={section} switchTo={switchTo} />
          <div className={group}>
            <div className="flex items-center justify-between gap-2">
              <button type="button" aria-expanded={advanced} aria-controls="qr-advanced" onClick={() => setAdvanced(!advanced)}
                className="flex cursor-pointer items-center gap-2 text-xs font-medium hover:underline">
                <SlidersHorizontal size={15} />Pokročilé nastavení <span className="hidden sm:inline">(okraje a ořez)</span>
                <ChevronDown size={14} className={advanced ? 'rotate-180' : ''} />
              </button>
              <span className="text-xs text-muted-foreground">{encoded.payload ? art.body + ' · ' + art.paint.layout : 'Ukázkové náhledy'}</span>
            </div>
            <div id="qr-advanced" hidden={!advanced}>
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <label className="flex items-center gap-2">
                  Okraj (moduly)
                  <input className="ui-field w-18" type="number" min={0} max={24} step={1} disabled={trim}
                    value={Number.isNaN(margin) ? '' : margin} onChange={event => update('margin', event.target.valueAsNumber)} />
                </label>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={trim} onChange={event => update('trim', event.target.checked)} />
                  Oříznout na ochranný okraj
                </label>
              </div>
            </div>
          </div>
        </div>
        <div className={`${panel} qr-result`}>
          <div className="qr-preview-title">
            <h3>{art === presets[style] ? style : 'Vlastní styl'}</h3>
            <div className="qr-pages">
              <button aria-label="Předchozí styl" disabled={!position} onClick={() => chooseStyle(qrStyles[position - 1])}><ChevronLeft size={17} /></button>
              <button aria-label="Další styl" disabled={position === qrStyles.length - 1} onClick={() => chooseStyle(qrStyles[position + 1])}><ChevronRight size={17} /></button>
            </div>
            <button type="button" className="ui-button qr-check" disabled={!svg || result === 'waiting'} onClick={checkScan}>
              {result === 'ok' ? <CircleCheck size={16}/> : <ScanLine size={16}/>}
              {result === 'ok' ? 'Obsah ověřen' : result === 'waiting' ? 'Ověřuji…' : 'Ověřit čitelnost'}
            </button>
          </div>
          <div className={`qr-canvas ${svg && transparent ? 'qr-transparent' : ''}`}>
            {svg ? <img src={qrPreview(svg)} alt="Vygenerovaný QR kód" />
              : <div className="max-w-72 space-y-2 text-center">
                <QrCode className="mx-auto text-subtle-foreground" strokeWidth={1.4} size={40} aria-hidden />
                {problem ? <p className="text-sm text-destructive" role="alert">{problem}</p> : <>
                  <p className={heading}>{prompt}</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">Náhled se aktualizuje při psaní i při změně stylu nebo barev.</p>
                </>}
              </div>}
          </div>
          <div className="qr-meta">
            <span role="status">{status || (result === 'ok' ? formats[format] + (transparent ? ' načteno na bílé' : ' načteno čtečkou') :
              svg ? width + ' × ' + height + ' px' : 'Čeká na zadání')}</span>
            {colorsValid && <span>Kontrast{transparent && ' na bílé'} {ratio.toFixed(1).replace('.', ',')}:1 · {contrast < 1 ? 'Obrácený' : contrast < 4.5 ? 'Nízký' : contrast < 7 ? 'Dobrý' : 'Výborný'}</span>}
          </div>
          {warnings.length > 0 && <div className="qr-warnings" aria-live="polite">
            <ul>{warnings.map(warning => <li key={String(warning)}>{warning}</li>)}</ul>
            {colorsValid && (contrast < 4.5 || tooSmall || result === 'failed') &&
              <button className="ui-button ui-button-sm" onClick={repair}>{contrast < 4.5 || result === 'failed' ? 'Použít černý styl' : 'Zvětšit'}</button>}
          </div>}
          <div className="mx-auto flex w-full max-w-lg flex-wrap justify-between gap-2 border-t border-border pt-3">
            <fieldset className="min-w-0">
              <legend className="mb-1 text-xs">Rozměry (px)</legend>
              <div className="flex items-center gap-1">
                {dimension('width', 'Šířka')}
                <button className="ui-button ui-button-sm h-8" aria-pressed={linked}
                  title={linked ? 'Rozpojit rozměry' : 'Propojit rozměry 1 : 1'} aria-label="Propojit rozměry 1 : 1"
                  onClick={() => { update('linked', !linked); if (!linked) update('height', width) }}>
                  {linked ? <Link2 size={16} /> : <Unlink2 size={16} />}
                </button>
                {dimension('height', 'Výška')}
              </div>
            </fieldset>
            <fieldset>
              <legend className="mb-1 text-xs">Formát</legend>
              <div className="flex gap-1">
                {(Object.keys(formats) as Format[]).map(option => <button key={option}
                  className="ui-button ui-button-sm h-[34px]" aria-pressed={format === option}
                  onClick={() => update('format', option)}>{formats[option]}</button>)}
              </div>
            </fieldset>
          </div>
          <label className="mx-auto block w-full max-w-lg space-y-1 text-xs">
            <span>Název souboru</span>
            <span className="flex">
              <input className={`${field} rounded-r-none`} value={filename} onChange={event => update('filename', event.target.value)}
                onBlur={() => update('filename', baseName)} />
              <span className="grid min-w-16 place-items-center rounded-r-lg border border-l-0 border-input bg-muted font-mono">.{format}</span>
            </span>
          </label>
          <div className="mx-auto grid w-full max-w-lg grid-cols-2 gap-2 sm:grid-cols-[1fr_auto_auto]">
            <button type="button" className="ui-button ui-button-primary col-span-2 min-h-10 sm:col-span-1" disabled={!svg} onClick={() => void save()}>
              <Download size={16} />Stáhnout {formats[format]}</button>
            <button type="button" className="ui-button" disabled={!svg} aria-label="Kopírovat obrázek" onClick={() => void copy()}>
              <Copy size={15} />Kopírovat</button>
            <button type="button" className="ui-button" disabled={!svg} aria-label="Otevřít v editoru" onClick={() => void openEditor()}>
              <PencilLine size={15} />AXO Editor</button>
          </div>
        </div>
      </div>
    </Screen>
  )
}
