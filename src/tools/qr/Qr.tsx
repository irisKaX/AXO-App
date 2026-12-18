import { useImperativeHandle } from 'react'
import type { DashboardTools } from '../../app/dashboardTools'
import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Copy, Download, PencilLine,
  Link2, Mail, MessageSquare, Phone, QrCode, RotateCcw, SlidersHorizontal, Text, Unlink2 } from 'lucide-react'
import type { WorkspaceImage } from '../../core/data/imageWorkspace'
import { Screen } from '../../components/shell/Screen'
import { downloadImage, safeFilename } from '../../core/services/webp'
import {
  encodeQr, exportQr, isHex, maximumLogo, minimumMargin, o2Blue,
  qrContrast, qrPayload, qrPreview, qrStyles, qrTypes, renderQr, type QrStyle, type QrType,
} from './qrGenerator'

const field = 'ui-field min-w-0 w-full'
const heading = 'text-sm font-semibold'
// #103 template B: two equally tall panels 55/45 that scroll on their own.
const panel = 'panel flex flex-col'
const group = 'space-y-2 border-t border-border pt-2 lg:[@media(max-height:820px)]:space-y-1.5 lg:[@media(max-height:820px)]:pt-1.5'
const formats = { png: 'PNG', svg: 'SVG', webp: 'WebP' }
type Format = keyof typeof formats
const defaults = { foreground: '#171717', background: '#FFFFFF', transparent: false, margin: 4, trim: false,
  whiteLogo: false, logoSize: 18, width: 1024, height: 1024, filename: 'axo-qr', linked: true, format: 'png' as Format }

const content = {
  URL: { icon: Link2, label: 'URL adresa', placeholder: 'https://www.o2.cz/osobni/oneplay', prompt: 'Zadejte cílovou URL adresu' },
  Text: { icon: Text, label: 'Text', placeholder: 'Například krátký vzkaz', prompt: 'Napište text pro QR kód' },
  Telefon: { icon: Phone, label: 'Telefonní číslo', placeholder: '+420 123 456 789', prompt: 'Zadejte číslo pro volání' },
  SMS: { icon: MessageSquare, label: 'Telefonní číslo', placeholder: '+420 123 456 789', prompt: 'Zadejte číslo příjemce SMS' },
  'E-mail': { icon: Mail, label: 'E-mailová adresa příjemce', placeholder: 'redakce@axo-media.cz', prompt: 'Vyplňte e-mail příjemce' },
}

function sample(style: QrStyle, whiteLogo = false) {
  const branded = style === 'O₂ Signature'
  return qrPreview(renderQr(encodeQr('AXO QR', branded), {
    ...defaults, style, whiteLogo, foreground: branded ? o2Blue : defaults.foreground, width: 144, height: 144,
  }))
}
const samples = qrStyles.map(style => sample(style))
const inverse = sample('O₂ Signature', true)

function ColorField({ label, value, onChange, disabled }: {
  label: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}) {
  const id = label === 'Barva kódu' ? 'qr-ink' : 'qr-paper'
  return <div className="flex items-center gap-2">
    <label className="text-xs" htmlFor={id}>{label}</label>
    <div className="flex items-center gap-1 rounded-lg border border-input px-2 focus-within:ring-1">
      <input type="color" aria-label={`Výběr barvy – ${label}`} className="size-6 cursor-pointer"
        value={isHex(value) ? value : '#000000'} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
      <input id={id} className="h-8 w-[8ch] font-mono text-xs disabled:opacity-50" value={value}
        maxLength={7} spellCheck={false} disabled={disabled} aria-invalid={!disabled && !isHex(value)}
        onChange={(event) => onChange(event.target.value)} />
    </div>
  </div>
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
  const [style, setStyle] = useState<QrStyle>(qrStyles[0])
  const [settings, setSettings] = useState(defaults)
  const [status, setStatus] = useState('')
  const carousel = useRef<HTMLDivElement>(null)
  const [advanced, setAdvanced] = useState(false)
  const typeTabs = useRef<Array<HTMLButtonElement | null>>([])
  const value = values[type]
  const logo = style === 'O₂ Signature'
  const { foreground, background, width, height, margin, trim, logoSize, transparent, filename, format, whiteLogo, linked } = settings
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

  function chooseStyle(next: QrStyle) {
    setStyle(next)
    if (next === 'O₂ Signature' && !logo) update('foreground', o2Blue)
    if (next !== 'O₂ Signature' && logo && foreground === o2Blue) update('foreground', defaults.foreground)
    setStatus('')
    carousel.current?.children[qrStyles.indexOf(next)].scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  useImperativeHandle(quick, () => ({ open(next, input) {
    setType(next)
    setValues(current => ({...current, [next]:input}))
    reset()
    setStatus('')
  } }))

  function reset() {
    chooseStyle(qrStyles[0])
    setSettings(defaults)
    setAdvanced(false)
  }

  const encoded = useMemo(() => {
    try {
      const payload = qrPayload(type, value, subject, type === 'SMS' ? sms : message)
      return payload ? { matrix: encodeQr(payload, logo) } : {}
    } catch (error) {
      return { error: error instanceof Error && error.message.startsWith('Zadejte')
        ? error.message : 'Obsah je příliš dlouhý pro jeden QR kód.' }
    }
  }, [type, value, subject, sms, message, logo])

  const colorsValid = isHex(foreground) && (transparent || isHex(background))
  const dimensionsValid = [width, height].every((side) => Number.isInteger(side) && side >= 128 && side <= 4096)
  const marginValid = Number.isInteger(margin) && margin >= 0 && margin <= 24
  const svg = useMemo(() => encoded.matrix && colorsValid && dimensionsValid && (trim || marginValid)
    ? renderQr(encoded.matrix, { style, foreground, background, transparent, margin: trim ? minimumMargin : margin,
      whiteLogo, logoSize, width, height })
    : undefined, [encoded.matrix, colorsValid, dimensionsValid, marginValid, style, foreground, background,
      transparent, margin, trim, whiteLogo, logoSize, width, height])

  const contrast = colorsValid ? qrContrast(foreground, transparent ? '#FFFFFF' : background) : 0
  const ratio = contrast ? Math.max(contrast, 1 / contrast) : 0
  const problem = encoded.error || (!colorsValid ? 'Použijte barvy ve formátu #RRGGBB.'
    : !dimensionsValid ? 'Zadejte celé rozměry od 128 do 4096 px.'
    : !trim && !marginValid ? 'Zadejte celý okraj od 0 do 24 modulů.' : '')
  const warnings = [
    !trim && marginValid && margin < minimumMargin && 'Ochranný okraj byl zvětšen na 4 moduly.',
    colorsValid && contrast < 4.5 &&
      'Nízký kontrast může zhoršit čitelnost. Použijte tmavší kód nebo světlejší pozadí.',
    transparent && 'Pro čtení umístěte průhledný QR kód na světlý podklad.',
    svg && encoded.matrix && Math.min(width, height) / (encoded.matrix.size + 2 * (trim ? minimumMargin : Math.max(margin, minimumMargin))) < 4 &&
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
    <Screen hidden={hidden} title="QR Generátor" label="QR generátor" description="Vektorové a rastrové QR kódy s živým náhledem a kontrolou kontrastu">
      <div className="layout-split">
        <div className={`${panel} justify-between gap-2 lg:[@media(max-height:820px)]:gap-1.5`}>
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 id="qr-type-label" className={heading}>Typ QR kódu</h3>
              <span className="text-xs text-muted-foreground">Vyberte formát obsahu</span>
            </div>
            <div role="tablist" aria-labelledby="qr-type-label" className="grid grid-cols-5 gap-1">
              {qrTypes.map((option, index) => {
                const Icon = content[option].icon
                return <button key={option} type="button" ref={element => { typeTabs.current[index] = element }}
                  id={`qr-type-tab-${index}`} role="tab" aria-selected={type === option}
                  aria-controls={`qr-type-panel-${index}`} tabIndex={type === option ? 0 : -1}
                  className="grid min-w-0 cursor-pointer place-items-center gap-1 rounded-lg border border-border py-2 text-xs font-medium whitespace-nowrap lg:[@media(max-height:820px)]:py-1 text-muted-foreground hover:bg-muted aria-selected:border-primary aria-selected:bg-muted aria-selected:text-foreground aria-selected:ring-1 aria-selected:ring-inset"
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
          <div className={group}>
            <div className="flex items-center gap-3">
              <h3 className={heading} id="qr-styles">Styl QR kódu</h3>
              <span className="mr-auto text-xs text-muted-foreground tabular-nums" aria-live="polite">{position + 1} / {qrStyles.length}</span>
              <div className="flex gap-1">
                <button className="ui-button ui-button-sm" aria-label="Předchozí styl" disabled={!position}
                  onClick={() => chooseStyle(qrStyles[position - 1])}><ChevronLeft size={16} /></button>
                <button className="ui-button ui-button-sm" aria-label="Další styl" disabled={position === qrStyles.length - 1}
                  onClick={() => chooseStyle(qrStyles[position + 1])}><ChevronRight size={16} /></button>
              </div>
            </div>
            <div ref={carousel} role="group" aria-labelledby="qr-styles"
              className="flex snap-x gap-2 overflow-x-auto py-0.5 [scrollbar-width:none]">
              {qrStyles.map((preset, index) => (
                <button key={preset} type="button" aria-pressed={preset === style} onClick={() => chooseStyle(preset)}
                  className="relative flex min-w-0 shrink-0 basis-[calc((100%-16px)/3)] cursor-pointer snap-start flex-col items-center justify-center gap-1 rounded-lg border border-input p-1 text-xs leading-tight hover:bg-muted focus-visible:-outline-offset-4 aria-pressed:border-primary aria-pressed:bg-muted aria-pressed:ring-1 aria-pressed:ring-inset sm:basis-[calc((100%-32px)/5)] lg:basis-[calc((100%-24px)/4)] xl:basis-[calc((100%-32px)/5)]">
                  <img className="size-16 rounded-sm lg:[@media(max-height:820px)]:size-14" src={whiteLogo && preset === 'O₂ Signature' ? inverse : samples[index]} alt="" />
                  <span className="grid min-h-8 place-items-center [overflow-wrap:anywhere] xl:min-h-4">{preset}</span>
                  {style === preset && <Check size={15} aria-hidden className="absolute top-1 right-1 rounded-full bg-primary p-0.5 text-primary-foreground" />}
                </button>
              ))}
            </div>
            {logo && <div role="group" aria-label="Barva loga O₂" className="flex flex-wrap items-center gap-2 text-xs">
              <span>Logo O₂</span>
              <button className="ui-button ui-button-sm" aria-pressed={!whiteLogo} onClick={() => update('whiteLogo', false)}>Modré na bílé</button>
              <button className="ui-button ui-button-sm" aria-pressed={whiteLogo} onClick={() => update('whiteLogo', true)}>Bílé na modré</button>
              {advanced && <label className="flex items-center gap-2">
                Velikost loga
                <input className="w-20" type="range" min={5} max={maximumLogo} value={logoSize}
                  onChange={event => update('logoSize', event.target.valueAsNumber)} />
              </label>}
            </div>}
          </div>
          <div className={group}>
            <div className="flex flex-wrap items-center justify-between gap-1">
              <h3 className={heading}>Vzhled a barvy</h3>
              {colorsValid && <span className="text-xs text-muted-foreground">
                Kontrast{transparent && ' na bílé'} {ratio.toFixed(1).replace('.', ',')}:1 · {contrast < 1 ? 'Obrácený' : contrast < 4.5 ? 'Nízký' : contrast < 7 ? 'Dobrý' : 'Výborný'}
              </span>}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <ColorField label="Barva kódu" value={foreground} onChange={value => update('foreground', value)} />
              <ColorField label="Barva pozadí" value={background} disabled={transparent} onChange={value => update('background', value)} />
              <label className="flex items-center gap-2 text-xs">
                <input type="checkbox" checked={transparent} onChange={event => update('transparent', event.target.checked)} />
                Průhledné pozadí
              </label>
            </div>
          </div>
          <div className={group}>
            <div className="flex items-center justify-between gap-2">
              <button type="button" aria-expanded={advanced} aria-controls="qr-advanced" onClick={() => setAdvanced(!advanced)}
                className="flex cursor-pointer items-center gap-2 text-xs font-medium hover:underline">
                <SlidersHorizontal size={15} />Pokročilé nastavení <span className="hidden sm:inline">(okraje a ořez)</span>
                <ChevronDown size={14} className={advanced ? 'rotate-180' : ''} />
              </button>
              <button className="ui-button ui-button-sm" aria-label="Obnovit výchozí nastavení" onClick={reset}>
                <RotateCcw size={14} />Obnovit</button>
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
        <div className={`${panel} gap-3`}>
          <div className="flex flex-wrap items-center justify-between gap-1">
            <h3 className={heading}>Náhled QR kódu</h3>
            <span role="status" className="text-xs text-muted-foreground">
              {status || (svg ? style + ' · ' + formats[format] : problem ? 'Zkontrolujte zadání' : 'Čeká na zadání')}
            </span>
          </div>
          <div className={`relative grid min-h-60 flex-1 lg:max-h-[min(26rem,calc(100dvh-464px))] place-items-center rounded-lg border border-border p-3 ${svg && transparent ? 'qr-transparent' : 'bg-muted'}`}>
            {svg ? <img className="absolute inset-3 h-[calc(100%-24px)] w-[calc(100%-24px)] object-contain" src={qrPreview(svg)} alt="Vygenerovaný QR kód" />
              : <div className="max-w-72 space-y-2 text-center">
                <QrCode className="mx-auto text-subtle-foreground" strokeWidth={1.4} size={40} aria-hidden />
                {problem ? <p className="text-sm text-destructive" role="alert">{problem}</p> : <>
                  <p className={heading}>{prompt}</p>
                  <p className="text-xs leading-relaxed text-muted-foreground">Náhled se aktualizuje při psaní i při změně stylu nebo barev.</p>
                </>}
              </div>}
          </div>
          {warnings.length > 0 && <ul aria-live="polite" className="space-y-1 text-xs text-muted-foreground">
            {warnings.map(warning => <li key={String(warning)}>{warning}</li>)}
          </ul>}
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
