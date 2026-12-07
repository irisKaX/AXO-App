import { useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import type { WorkspaceImage } from '../lib/imageWorkspace'
import { downloadImage, safeFilename } from '../lib/webp'
import {
  encodeQr, exportQr, isHex, maximumLogo, minimumMargin, o2Blue, o2Logo,
  qrContrast, qrPayload, qrPreview, qrStyles, qrTypes, readQrLogo, renderQr, type QrStyle, type QrType,
} from '../lib/qr'

const field = 'w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm'
const button = 'nav-item border border-neutral-300 disabled:cursor-not-allowed disabled:opacity-45'
const defaults = { foreground: '#171717', background: '#FFFFFF', transparent: false, margin: 4, trim: false,
  logoSize: 17, width: 1024, height: 1024, filename: 'axo-qr' }

const samples = qrStyles.map((style) => {
  const branded = style === 'O2 Brand'
  return qrPreview(renderQr(encodeQr('AXO QR', branded), {
    ...defaults, style, foreground: branded ? o2Blue : defaults.foreground,
    logo: branded ? o2Logo : undefined, width: 100, height: 100,
  }))
})

const typeIcons: Record<QrType, string> = {
  URL: 'M10 13a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2m2 6a4 4 0 0 0-6 0l-4 4a4 4 0 0 0 6 6l2-2',
  Text: 'M5 6h14M5 12h14M5 18h8',
  Telefon: 'M7 3H4a1 1 0 0 0-1 1c0 9.4 7.6 17 17 17a1 1 0 0 0 1-1v-3l-5-2-2 2a14 14 0 0 1-7-7l2-2-2-5Z',
  SMS: 'M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H9l-5 4v-4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm3 5h10M7 13h7',
  'E-mail': 'M3 5h18v14H3zM3 6l9 7 9-7',
}

function ColorField({ label, value, onChange, disabled }: {
  label: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}) {
  return (
    <div className="space-y-1">
      <label className="block text-sm" htmlFor={label}>{label}</label>
      <div className="flex items-center gap-2">
        <input type="color" aria-label={`Výběr barvy – ${label}`} className="size-9 shrink-0 cursor-pointer"
          value={isHex(value) ? value : '#000000'} disabled={disabled} onChange={(event) => onChange(event.target.value)} />
        <input id={label} className={field} value={value} maxLength={7} spellCheck={false} disabled={disabled}
          aria-invalid={!disabled && !isHex(value)} onChange={(event) => onChange(event.target.value)} />
      </div>
    </div>
  )
}

export function Qr({ hidden, url, onEdit }: {
  hidden: boolean
  url: string
  onEdit: (image: WorkspaceImage) => void
}) {
  const [type, setType] = useState<QrType>('URL')
  const [values, setValues] = useState<Record<QrType, string>>({ URL: '', Text: '', Telefon: '', SMS: '', 'E-mail': '' })
  const [subject, setSubject] = useState('')
  const [sms, setSms] = useState('')
  const [message, setMessage] = useState('')
  const [style, setStyle] = useState<QrStyle>('Klasický')
  const [settings, setSettings] = useState(defaults)
  const [ownLogo, setOwnLogo] = useState<string>()
  const [logoError, setLogoError] = useState('')
  const [status, setStatus] = useState('')
  const logoRequest = useRef(0)
  const fileInput = useRef<HTMLInputElement>(null)
  const typeTabs = useRef<Array<HTMLButtonElement | null>>([])
  const value = values[type]
  const logo = ownLogo ?? (style === 'O2 Brand' ? o2Logo : undefined)
  const { foreground, background, width, height, margin, trim, logoSize, transparent, filename } = settings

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
    if (next === 'O2 Brand' || style === 'O2 Brand') {
      update('foreground', next === 'O2 Brand' ? o2Blue : defaults.foreground)
    }
    setStatus('')
  }

  function removeLogo() {
    ++logoRequest.current
    setOwnLogo(undefined)
    setLogoError('')
    if (fileInput.current) fileInput.current.value = ''
  }

  async function uploadLogo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (!file) return
    const request = ++logoRequest.current
    setLogoError('')
    try {
      const data = await readQrLogo(file)
      if (request === logoRequest.current) setOwnLogo(data)
    } catch (error) {
      if (request === logoRequest.current) {
        setLogoError(file.size > 10 * 1024 * 1024 ? 'Vyberte obrázek do 10 MB.' :
          `Logo se nepodařilo načíst. ${error instanceof Error && error.name === 'Error' ? error.message : ''}`.trim())
        if (fileInput.current) fileInput.current.value = ''
      }
    }
  }

  const encoded = useMemo(() => {
    try {
      const payload = qrPayload(type, value, subject, type === 'SMS' ? sms : message)
      return payload ? { matrix: encodeQr(payload, Boolean(logo)) } : {}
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
      logo, logoSize, width, height })
    : undefined, [encoded.matrix, colorsValid, dimensionsValid, marginValid, style, foreground, background,
      transparent, margin, trim, logo, logoSize, width, height])

  const warnings = [
    !trim && marginValid && margin < minimumMargin && 'Ochranný okraj byl zvětšen na 4 moduly.',
    colorsValid && qrContrast(foreground, transparent ? '#FFFFFF' : background) < 4.5 &&
      'Nízký kontrast může zhoršit čitelnost. Použijte tmavší kód nebo světlejší pozadí.',
    transparent && 'Pro čtení umístěte průhledný QR kód na světlý podklad.',
    logo && logoSize > maximumLogo && `Velikost loga byla omezena na ${maximumLogo} % šířky kódu.`,
    svg && encoded.matrix && Math.min(width, height) / (encoded.matrix.size + 2 * (trim ? minimumMargin : Math.max(margin, minimumMargin))) < 4 &&
      'Pro tento kód zvolte větší výstupní rozměry.',
  ].filter(Boolean)

  async function save(format: 'png' | 'svg' | 'webp') {
    if (!svg) return
    try {
      downloadImage(await exportQr(svg, format), `${safeFilename(filename.replace(/\.(png|svg|webp)$/i, ''))}.${format}`)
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
      const name = `${safeFilename(filename.replace(/\.(png|svg|webp)$/i, ''))}.png`
      const file = new File([blob], name, { type: blob.type })
      const metadata = { width, height, bytes: file.size, format: file.type }
      onEdit({ id: crypto.randomUUID(), source: 'local', original: { name, file, metadata },
        currentMetadata: metadata, outputName: name, status: 'ready' })
    } catch {
      setStatus('QR kód se nepodařilo předat do nástroje.')
    }
  }

  return (
    <section hidden={hidden} aria-labelledby="qr-title" className="min-w-0 self-start space-y-4">
      <h1 id="qr-title" className="screen-title">QR generátor</h1>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="widget min-w-0 space-y-5">
          <div className="space-y-1">
            <p id="qr-type-label" className="text-sm">Typ QR kódu</p>
            <div role="tablist" aria-labelledby="qr-type-label" className="grid grid-cols-5 gap-1">
              {qrTypes.map((option, index) => (
                <button key={option} type="button" ref={(element) => { typeTabs.current[index] = element }}
                  id={`qr-type-tab-${index}`} role="tab" aria-selected={type === option}
                  aria-controls={`qr-type-panel-${index}`} tabIndex={type === option ? 0 : -1}
                  className="grid min-w-0 cursor-pointer place-items-center content-center gap-1 rounded-lg border border-neutral-200 py-2 text-xs font-medium whitespace-nowrap text-neutral-600 hover:bg-neutral-100 aria-selected:border-neutral-700 aria-selected:bg-neutral-200 aria-selected:text-neutral-950"
                  onClick={() => chooseType(option)} onKeyDown={(event) => navigateTypes(event, index)}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                    strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d={typeIcons[option]} />
                  </svg>
                  {option}
                </button>
              ))}
            </div>
          </div>
          {qrTypes.map((option, index) => (
            <div key={option} id={`qr-type-panel-${index}`} role="tabpanel"
              aria-labelledby={`qr-type-tab-${index}`} hidden={type !== option} className="space-y-3">
              {type === option && <>
                <label className="block space-y-1 text-sm">
                  <span>{type === 'SMS' || type === 'Telefon' ? 'Telefonní číslo' : type === 'E-mail' ? 'E-mailová adresa' : type}</span>
                  {type === 'Text'
                    ? <textarea rows={4} className={field} value={value} onChange={(event) => updateValue(event.target.value)} />
                    : <input className={field} type={type === 'E-mail' ? 'email' : type === 'URL' ? 'text' : 'tel'}
                      inputMode={type === 'URL' ? 'url' : undefined} value={value} onChange={(event) => updateValue(event.target.value)} />}
                </label>
                {type === 'URL' && <button className={button} type="button" disabled={!url} onClick={() => updateValue(url)}>Použít URL z lišty</button>}
                {type === 'E-mail' && (
                  <label className="block space-y-1 text-sm">
                    <span>Předmět (volitelné)</span>
                    <input className={field} value={subject} onChange={(event) => { setSubject(event.target.value); setStatus('') }} />
                  </label>
                )}
                {(type === 'SMS' || type === 'E-mail') && (
                  <label className="block space-y-1 text-sm">
                    <span>Zpráva (volitelné)</span>
                    <textarea className={field} rows={3} value={type === 'SMS' ? sms : message}
                      onChange={(event) => { (type === 'SMS' ? setSms : setMessage)(event.target.value); setStatus('') }} />
                  </label>
                )}
              </>}
            </div>
          ))}
          <fieldset className="min-w-0">
            <legend className="mb-1 text-sm">Vzhled</legend>
            <div className="flex snap-x gap-2 overflow-x-auto px-1 pt-1 pb-3">
              {qrStyles.map((preset, index) => (
                <button key={preset} type="button" aria-pressed={preset === style} onClick={() => chooseStyle(preset)}
                  className="w-24 shrink-0 snap-start rounded-lg border border-neutral-300 p-2 text-xs hover:bg-neutral-100 aria-pressed:border-neutral-950 aria-pressed:bg-neutral-100">
                  <img className="mb-1 aspect-square w-full rounded-sm" src={samples[index]} alt="" />
                  {preset}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-3 sm:grid-cols-2">
            <ColorField label="Barva kódu" value={foreground} onChange={(value) => update('foreground', value)} />
            <ColorField label="Barva pozadí" value={background} disabled={transparent} onChange={(value) => update('background', value)} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={transparent} onChange={(event) => update('transparent', event.target.checked)} />
            Průhledné pozadí
          </label>
          <div className="space-y-2 border-t border-neutral-200 pt-4">
            <label className="flex items-center justify-between gap-3 text-sm">
              Okraj (moduly)
              <input className={`${field} max-w-24`} type="number" min={0} max={24} step={1} disabled={trim}
                value={Number.isNaN(margin) ? '' : margin} onChange={(event) => update('margin', event.target.valueAsNumber)} />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={trim} onChange={(event) => update('trim', event.target.checked)} />
              Oříznout na ochranný okraj
            </label>
          </div>
          <div className="space-y-2 border-t border-neutral-200 pt-4">
            <label className="block space-y-1 text-sm">
              <span>Vlastní logo</span>
              <input ref={fileInput} className={field} type="file" accept="image/*" onChange={(event) => void uploadLogo(event)} />
            </label>
            {ownLogo && <button className={button} type="button" onClick={removeLogo}>Odebrat vlastní logo</button>}
            {logoError && <p role="alert" className="text-sm">{logoError}</p>}
            {logo && (
              <label className="block space-y-1 text-sm">
                <span>Velikost loga ({logoSize} %)</span>
                <input className="block w-full accent-neutral-900" type="range" min={5} max={32} value={logoSize}
                  onChange={(event) => update('logoSize', event.target.valueAsNumber)} />
              </label>
            )}
            <button type="button" className={button} onClick={() => { setStyle('Klasický'); setSettings(defaults); removeLogo(); setStatus('') }}>
              Obnovit výchozí nastavení
            </button>
          </div>
        </div>

        <div className="widget min-w-0 space-y-4">
          <h2 className="font-semibold">Náhled</h2>
          <div className={`grid h-[min(60vw,23rem)] min-h-44 place-items-center overflow-hidden rounded-lg border border-neutral-200 p-4 ${svg && transparent ? 'qr-transparent' : 'bg-neutral-50'}`}>
            {svg ? <img className="h-full min-h-0 w-full object-contain" src={qrPreview(svg)} alt="Vygenerovaný QR kód" />
              : <p className="text-center text-sm text-neutral-600">{encoded.error || (!encoded.matrix
                ? 'Zadejte obsah QR kódu.' : 'Zkontrolujte barvy, okraje nebo rozměry.')}</p>}
          </div>
          {warnings.length > 0 && <ul aria-live="polite" className="list-disc space-y-1 pl-5 text-sm text-neutral-700">
            {warnings.map((warning) => <li key={String(warning)}>{warning}</li>)}
          </ul>}
          <fieldset className="min-w-0">
            <legend className="mb-1 text-sm">Výstupní rozměry (px)</legend>
            <div className="grid grid-cols-2 gap-3">
              {(['width', 'height'] as const).map((side) => (
                <label key={side} className="block space-y-1 text-sm">
                  <span>{side === 'width' ? 'Šířka' : 'Výška'}</span>
                  <input className={field} type="number" min={128} max={4096} step={1}
                    value={Number.isNaN(settings[side]) ? '' : settings[side]} onChange={(event) => update(side, event.target.valueAsNumber)} />
                </label>
              ))}
            </div>
          </fieldset>
          <label className="block space-y-1 text-sm">
            <span>Název souboru</span>
            <input className={field} value={filename} onChange={(event) => update('filename', event.target.value)} />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} disabled={!svg} onClick={() => void copy()}>Kopírovat obrázek</button>
            {(['png', 'svg', 'webp'] as const).map((format) => (
              <button key={format} type="button" className={button} disabled={!svg}
                onClick={() => void save(format)}>Stáhnout {format.toUpperCase()}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2 border-t border-neutral-200 pt-3">
            <button type="button" className={button} disabled={!svg} onClick={() => void openEditor()}>Otevřít v editoru</button>
          </div>
          {status && <p role="status" className="text-sm">{status}</p>}
        </div>
      </div>
    </section>
  )
}
