import { useEffect, useMemo, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import { AlertTriangle, AtSign, Check, CheckCircle2, ClipboardCopy, Download, ImagePlus, Link2, MessageSquare, Pencil, Phone, RotateCcw, ScanLine, Type, X, type LucideIcon } from 'lucide-react'
import type { WorkspaceImage } from '../../core/data/imageWorkspace'
import { downloadImage, safeFilename } from '../../core/services/webp'
import {
  encodeQr, exportQr, isHex, maximumLogo, minimumMargin, o2Blue, o2Logo,
  qrContrast, qrPayload, qrPreview, qrStyles, qrTypes, readQrLogo, renderQr, type QrStyle, type QrType,
} from './qrGenerator'

const field = 'qr-input'
const button = 'qr-button'
const defaults = { foreground: '#171717', background: '#FFFFFF', transparent: false, margin: 4, trim: false,
  logoSize: 17, width: 1024, height: 1024, filename: 'axo-qr' }

const samples = qrStyles.map((style) => {
  const branded = style === 'O2 Brand'
  return qrPreview(renderQr(encodeQr('AXO QR', branded), {
    ...defaults, style, foreground: branded ? o2Blue : defaults.foreground,
    logo: branded ? o2Logo : undefined, width: 100, height: 100,
  }))
})

const typeIcons: Record<QrType, LucideIcon> = { URL: Link2, Text: Type, Telefon: Phone, SMS: MessageSquare, 'E-mail': AtSign }

/** What the person is answering for each type; the field labels stay the same for assistive tech and tests. */
const typePrompts: Record<QrType, [string, string]> = {
  URL: ['Kam má QR kód vést?', 'Po naskenování se otevře tato adresa. Chybějící https:// AXO doplní.'],
  Text: ['Jaký text má QR kód nést?', 'Telefon text po naskenování jen zobrazí, nic neotevře.'],
  Telefon: ['Komu se má zavolat?', 'Telefon po naskenování nabídne vytočení čísla.'],
  SMS: ['Komu poslat SMS?', 'Telefon připraví zprávu, odeslání zůstává na člověku.'],
  'E-mail': ['Komu napsat e-mail?', 'Otevře se nový e-mail s vyplněným adresátem, předmětem a textem.'],
}

function ColorField({ label, value, onChange, disabled }: {
  label: string
  value: string
  onChange: (value: string) => void
  disabled?: boolean
}) {
  return (
    <div className="qr-field">
      <label htmlFor={label}>{label}</label>
      <div className="qr-color">
        <input type="color" aria-label={`Výběr barvy – ${label}`} className="qr-swatch"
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
  const [saved, setSaved] = useState<'png' | 'svg' | 'webp' | 'copy'>()
  useEffect(() => {
    if (!saved) return
    const timer = setTimeout(() => setSaved(undefined), 1800)
    return () => clearTimeout(timer)
  }, [saved])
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
      return payload ? { payload, matrix: encodeQr(payload, Boolean(logo)) } : {}
    } catch (error) {
      return { payload: undefined, error: error instanceof Error && error.message.startsWith('Zadejte')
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

  const contrast = colorsValid ? qrContrast(foreground, transparent ? '#FFFFFF' : background) : undefined
  const bytes = encoded.payload ? new TextEncoder().encode(encoded.payload).length : 0
  const TypeGlyph = typeIcons[type]
  const [prompt, help] = typePrompts[type]
  const saveIcon = (format: typeof saved) => saved === format ? <Check className="qr-done" aria-hidden="true" /> : null

  async function save(format: 'png' | 'svg' | 'webp') {
    if (!svg) return
    try {
      downloadImage(await exportQr(svg, format), `${safeFilename(filename.replace(/\.(png|svg|webp)$/i, ''))}.${format}`)
      setStatus(`Soubor ${format.toUpperCase()} je připravený ke stažení.`)
      setSaved(format)
    } catch {
      setStatus(`Export ${format.toUpperCase()} se nezdařil.`)
    }
  }

  async function copy() {
    if (!svg) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': exportQr(svg, 'png') })])
      setStatus('QR kód byl zkopírován.')
      setSaved('copy')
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
    <section hidden={hidden} aria-label="QR generátor" className="qr-studio min-w-0 self-start">
      <div className="qr-column">
        <div className="widget qr-card qr-compose">
          <div className="qr-types">
            <p id="qr-type-label" className="qr-label">Typ QR kódu</p>
            <div role="tablist" aria-labelledby="qr-type-label" className="qr-type-tabs">
              {qrTypes.map((option, index) => {
                const Glyph = typeIcons[option]
                return <button key={option} type="button" ref={(element) => { typeTabs.current[index] = element }}
                  id={`qr-type-tab-${index}`} role="tab" aria-selected={type === option}
                  aria-controls={`qr-type-panel-${index}`} tabIndex={type === option ? 0 : -1}
                  className="qr-type" onClick={() => chooseType(option)} onKeyDown={(event) => navigateTypes(event, index)}>
                  <Glyph aria-hidden="true" strokeWidth={1.75} />
                  {option}
                </button>
              })}
            </div>
          </div>
          {qrTypes.map((option, index) => (
            <div key={option} id={`qr-type-panel-${index}`} role="tabpanel"
              aria-labelledby={`qr-type-tab-${index}`} hidden={type !== option} className="qr-panel">
              {type === option && <>
                <div className="qr-prompt">
                  <h2>{prompt}</h2>
                  <p>{help}</p>
                </div>
                <label className="qr-field">
                  <span>{type === 'SMS' || type === 'Telefon' ? 'Telefonní číslo' : type === 'E-mail' ? 'E-mailová adresa' : type}</span>
                  {type === 'Text'
                    ? <textarea rows={4} className={field} value={value} placeholder="Například instrukce, kód nebo krátký vzkaz" onChange={(event) => updateValue(event.target.value)} />
                    : <span className="qr-input-icon"><TypeGlyph aria-hidden="true" strokeWidth={1.75} />
                      <input className={field} type={type === 'E-mail' ? 'email' : type === 'URL' ? 'text' : 'tel'}
                        placeholder={type === 'URL' ? 'www.example.cz/stranka' : type === 'E-mail' ? 'jmeno@example.cz' : '+420 123 456 789'}
                        inputMode={type === 'URL' ? 'url' : undefined} value={value} onChange={(event) => updateValue(event.target.value)} /></span>}
                </label>
                {type === 'URL' && <button className={`${button} qr-use-url`} type="button" disabled={!url} onClick={() => updateValue(url)}
                  title={url || 'V horní liště zatím není adresa'}><ScanLine aria-hidden="true" />Použít URL z lišty</button>}
                {type === 'E-mail' && (
                  <label className="qr-field">
                    <span>Předmět (volitelné)</span>
                    <input className={field} value={subject} onChange={(event) => { setSubject(event.target.value); setStatus('') }} />
                  </label>
                )}
                {(type === 'SMS' || type === 'E-mail') && (
                  <label className="qr-field">
                    <span>Zpráva (volitelné)</span>
                    <textarea className={field} rows={3} value={type === 'SMS' ? sms : message}
                      onChange={(event) => { (type === 'SMS' ? setSms : setMessage)(event.target.value); setStatus('') }} />
                  </label>
                )}
              </>}
            </div>
          ))}
          <div className="qr-payload" data-state={encoded.error ? 'error' : encoded.matrix ? 'ok' : 'empty'}>
            <p className="qr-label">Obsah QR kódu</p>
            <code>{encoded.payload ?? (encoded.error ? '—' : 'Zatím prázdný')}</code>
            {encoded.matrix && <p className="qr-payload-meta">{Array.from(encoded.payload ?? '').length} znaků · {bytes} B · {encoded.matrix.size} × {encoded.matrix.size} modulů · korekce {logo ? 'H' : 'M'}</p>}
            <p className="qr-validity" aria-live="polite">
              {encoded.error ? <><AlertTriangle aria-hidden="true" />{encoded.error}</>
                : encoded.matrix ? <><CheckCircle2 aria-hidden="true" />Obsah je platný. QR kód je připravený k exportu.</>
                : null}
            </p>
          </div>
        </div>

        <div className="widget qr-card qr-look">
          <h2 className="qr-card-title">Barvy a okraj</h2>
          <div className="qr-colors">
            <ColorField label="Barva kódu" value={foreground} onChange={(value) => update('foreground', value)} />
            <ColorField label="Barva pozadí" value={background} disabled={transparent} onChange={(value) => update('background', value)} />
          </div>
          <div className="qr-switches">
            <label className="qr-check">
              <input type="checkbox" checked={transparent} onChange={(event) => update('transparent', event.target.checked)} />
              Průhledné pozadí
            </label>
            <label className="qr-check">
              <input type="checkbox" checked={trim} onChange={(event) => update('trim', event.target.checked)} />
              Oříznout na ochranný okraj
            </label>
            <label className="qr-field qr-inline">
              Okraj (moduly)
              <input className={`${field} qr-number`} type="number" min={0} max={24} step={1} disabled={trim}
                value={Number.isNaN(margin) ? '' : margin} onChange={(event) => update('margin', event.target.valueAsNumber)} />
            </label>
          </div>
          <h2 className="qr-card-title">Logo uprostřed</h2>
          <div className="qr-logo">
            <label className="qr-field qr-file">
              <span>Vlastní logo</span>
              <span className="qr-drop"><ImagePlus aria-hidden="true" strokeWidth={1.75} />
                <span>{ownLogo ? 'Vlastní logo je nahrané' : style === 'O2 Brand' ? 'Používá se logo O2. Vyberte jiné' : 'Vyberte obrázek do 10 MB'}</span>
                <input ref={fileInput} type="file" accept="image/*" onChange={(event) => void uploadLogo(event)} /></span>
            </label>
            {ownLogo && <button className={button} type="button" onClick={removeLogo}><X aria-hidden="true" />Odebrat vlastní logo</button>}
            {logoError && <p role="alert" className="qr-error">{logoError}</p>}
            {logo && (
              <label className="qr-field">
                <span>Velikost loga ({logoSize} %)</span>
                <input className="qr-range" type="range" min={5} max={32} value={logoSize}
                  onChange={(event) => update('logoSize', event.target.valueAsNumber)} />
              </label>
            )}
            {logo && <p className="qr-note">S logem AXO kóduje s vyšší korekcí chyb (H), aby kód zůstal čitelný.</p>}
          </div>
          <button type="button" className={`${button} qr-reset`} onClick={() => { setStyle('Klasický'); setSettings(defaults); removeLogo(); setStatus('') }}>
            <RotateCcw aria-hidden="true" />Obnovit výchozí nastavení
          </button>
        </div>
      </div>

      <div className="widget qr-card qr-stage">
        <div className="qr-stage-head">
          <h2>Živý náhled</h2>
          <span className="qr-chip">Statický QR kód</span>
        </div>
        <div className="qr-stage-body">
          <div className={`qr-canvas ${svg && transparent ? 'qr-transparent' : ''}`} data-ready={svg ? '' : undefined}>
            {svg ? <img key={style} className="qr-image" src={qrPreview(svg)} alt="Vygenerovaný QR kód" />
              : <div className="qr-ghost"><span aria-hidden="true" className="qr-ghost-code"><i /><i /><i /></span>
                <p>{encoded.error || (!encoded.matrix ? 'Zadejte obsah QR kódu.' : 'Zkontrolujte barvy, okraje nebo rozměry.')}</p></div>}
          </div>
          <fieldset className="qr-styles">
            <legend className="qr-label">Styl</legend>
            {qrStyles.map((preset, index) => (
              <button key={preset} type="button" aria-pressed={preset === style} onClick={() => chooseStyle(preset)} className="qr-style">
                <img src={samples[index]} alt="" />
                {preset}
              </button>
            ))}
          </fieldset>
        </div>
        <p className="qr-facts">
          <span>{dimensionsValid ? `${width} × ${height} px` : 'Neplatné rozměry'}</span>
          {contrast !== undefined && <span className="qr-contrast" data-status={contrast >= 4.5 ? 'ok' : 'warn'}
            title="Poměr jasu kódu a pozadí. Pro spolehlivé čtení alespoň 4,5 : 1.">Kontrast {contrast.toLocaleString('cs-CZ', { maximumFractionDigits: 1 })} : 1</span>}
        </p>
        {warnings.length > 0 && <ul aria-live="polite" className="qr-warnings">
          {warnings.map((warning) => <li key={String(warning)}><AlertTriangle aria-hidden="true" />{warning}</li>)}
        </ul>}
        <fieldset className="qr-export">
          <legend className="qr-label">Výstupní rozměry (px)</legend>
          <div className="qr-export-grid">
            {(['width', 'height'] as const).map((side) => (
              <label key={side} className="qr-field">
                <span>{side === 'width' ? 'Šířka' : 'Výška'}</span>
                <input className={field} type="number" min={128} max={4096} step={1}
                  value={Number.isNaN(settings[side]) ? '' : settings[side]} onChange={(event) => update(side, event.target.valueAsNumber)} />
              </label>
            ))}
            <label className="qr-field qr-filename">
              <span>Název souboru</span>
              <input className={field} value={filename} onChange={(event) => update('filename', event.target.value)} />
            </label>
          </div>
        </fieldset>
        <div className="qr-actions">
          <button type="button" className="axo-action qr-primary" disabled={!svg} onClick={() => void save('png')}>
            {saveIcon('png') ?? <Download className="action-icon" aria-hidden="true" />}Stáhnout PNG</button>
          <div className="qr-secondary">
            {(['svg', 'webp'] as const).map((format) => (
              <button key={format} type="button" className={button} disabled={!svg}
                onClick={() => void save(format)}>{saveIcon(format) ?? <Download aria-hidden="true" />}Stáhnout {format.toUpperCase()}</button>
            ))}
            <button type="button" className={button} disabled={!svg} onClick={() => void copy()}>{saveIcon('copy') ?? <ClipboardCopy aria-hidden="true" />}Kopírovat obrázek</button>
            <button type="button" className={button} disabled={!svg} onClick={() => void openEditor()}><Pencil aria-hidden="true" />Otevřít v editoru</button>
          </div>
        </div>
        {status && <p role="status" className="qr-status" data-error={/nezdařil|nepodařilo/.test(status) ? "" : undefined}>{status}</p>}
        <p className="qr-note">Před použitím kód vyzkoušejte naskenovat telefonem.</p>
      </div>
    </section>
  )
}
