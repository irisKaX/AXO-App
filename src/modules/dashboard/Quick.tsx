import { useRef, useState } from 'react'
import { Code2, Crop, Download, GalleryHorizontalEnd, Monitor, PanelsTopLeft, Settings2, Upload } from 'lucide-react'
import { navigate } from '../../app/routes'
import type { DashboardTools, ShotAction } from '../../app/dashboardTools'
import { covers } from '../../core/bridge/siteAccess'
import { pageAddress } from '../../core/data/identity'
import { nativeApp } from '../../core/bridge/bridge'
import { downloadImage, maxWebpInput } from '../../core/services/webp'
import { ImagePreview } from '../../tools/images/ImagePreview'
import { transfer } from '../../tools/images/screenshotFiles'
import { addressName, allowed, normalizeTargets } from '../../tools/pdf/documents'
import { encodeQr, exportQr, qrPayload, qrPreview, qrStyles, renderQr } from '../../tools/qr/qrGenerator'
import { Card } from './Card'
import type { ContentProps } from './Contents'
import type { Tile } from './layout'

export const pickPage = () => document.querySelector<HTMLButtonElement>('.url-trigger')?.click()
export const when = (at: number | Date) =>
  new Date(at).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' })
export const short = (url: string) => {
  try {
    const u = new URL(url)
    return u.host + u.pathname
  } catch {
    return ''
  }
}
type ToolProps = { tile: Tile; tools: DashboardTools }

export function ImagesCard({ tile, tools }: ToolProps) {
  const editor = tile.id === 'editor'
  const shot = tools.shots[0]
  const input = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  const [error, warn] = useState('')
  const choose = () => input.current?.click()
  function open(files: FileList | null) {
    setDrag(false)
    if (!files?.length) return
    if (editor && files.length !== 1) return warn('Vyberte jeden obrázek.')
    if (!editor && Array.from(files).some((f) => f.size > maxWebpInput)) return warn('Soubor překračuje 40 MB.')
    if (
      Array.from(files).some(
        (f) => !f.type.startsWith('image/') && !/\.(avif|ico|svg|jpe?g|png|gif|webp|bmp)$/i.test(f.name),
      )
    )
      return warn('Vyberte obrázek.')
    if (editor) tools.editor.current?.open(files[0])
    else if (tools.converter.current?.add(files)) navigate('/tools/images/converter')
    else warn('Počkejte na dokončení převodu.')
  }
  return (
    <div
      className="db-upload"
      data-drag={drag}
      onDragOver={(e) => {
        e.preventDefault()
        setDrag(true)
      }}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setDrag(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        open(e.dataTransfer.files)
      }}
    >
      <input
        hidden
        ref={input}
        type="file"
        multiple={!editor}
        accept="image/*,.ico,.avif,.svg"
        onChange={(e) => {
          open(e.target.files)
          e.target.value = ''
        }}
      />
      <Card
        tile={tile}
        action={
          <button className="db-primary" onClick={choose}>
            {error ? 'Vybrat znovu' : editor ? 'Vybrat obrázek' : 'Vybrat obrázky'}
          </button>
        }
      >
        {error ? (
          <p role="alert">{error}</p>
        ) : (
          <>
            {(!editor || !shot || tile.size !== 'XS') && (
              <button className="db-drop" onClick={choose}>
                <Upload />
                {drag ? (editor ? 'Pusťte obrázek sem' : 'Pusťte obrázky sem') : editor ? 'Přetáhněte sem obrázek' : 'Přetáhněte obrázky sem'}
              </button>
            )}
            {editor && shot && (
              <button className="db-last" onClick={() => tools.editor.current?.open(transfer(shot).original.file!)}>
                {tile.size === 'M' && <ImagePreview file={shot.file} label="Poslední snímek" />}
                <span>
                  Upravit snímek{tile.size !== 'XS' && ' · ' + when(shot.at)}
                  {tile.size === 'M' && shot.url && ' · ' + new URL(shot.url).host}
                </span>
              </button>
            )}
            {!editor && tile.size === 'M' && <p>JPG, PNG, GIF, SVG, WebP, AVIF, BMP, ICO · max. 40 MB na soubor</p>}
          </>
        )}
      </Card>
      {/* The drop area itself shows the drop; the overlay remains only where the tile has no drop area. */}
      {drag && (error || (editor && shot && tile.size === 'XS')) && <strong>{editor ? 'Pusťte obrázek sem' : 'Pusťte obrázky sem'}</strong>}
    </div>
  )
}

export function ScreenshotCard({ tile, tools, selectedTab }: ContentProps) {
  const shot = tools.shots[0]
  const ready = !!selectedTab && nativeApp
  function go(action: ShotAction) {
    if (!ready && !['result', 'gallery', 'start'].includes(action)) return pickPage()
    tools.screenshot.current?.open(action)
    navigate('/tools/images/screenshot')
  }
  const action =
    tile.size === 'XS' ? (
      <button className="db-primary" onClick={() => go('viewport')}>
        {ready ? 'Viditelná část' : 'Vybrat stránku'}
      </button>
    ) : tile.size === 'M' ? (
      <button onClick={() => go('start')}>
        <Settings2 />
        Nastavení
      </button>
    ) : !ready ? (
      <button className="db-primary" onClick={pickPage}>
        Vybrat stránku
      </button>
    ) : (
      <span>Živá stránka</span>
    )
  return (
    <Card tile={tile} action={action}>
      {tile.size !== 'XS' &&
        (ready ? (
          <div className="db-pair db-modes">
            <button className="db-primary" onClick={() => go('viewport')}>
              <Monitor />
              Viditelná část
            </button>
            <button onClick={() => go('full')}>
              <PanelsTopLeft />
              Celá stránka
            </button>
            {tile.size === 'M' && (
              <>
                <button onClick={() => go('element')}>
                  <Code2 />
                  HTML prvek
                </button>
                <button onClick={() => go('area')}>
                  <Crop />
                  Vlastní výřez
                </button>
              </>
            )}
          </div>
        ) : (
          <button className="db-line" onClick={pickPage}>
            Vyberte stránku v záhlaví.
          </button>
        ))}
      {shot && (
        <div className="db-actions">
          <button onClick={() => go('result')}>Poslední snímek · {when(shot.at)}</button>
          {tile.size === 'M' && (
            <button onClick={() => go('gallery')}>
              <GalleryHorizontalEnd />
              Galerie ({tools.shots.length})
            </button>
          )}
        </div>
      )}
    </Card>
  )
}

export function PdfCard({ tile, page, tools, analyze, url, selectedTab }: ContentProps) {
  const capture =
    nativeApp &&
    url &&
    page.connection.label === 'Connected' &&
    page.access.managed &&
    covers(page.access, url) &&
    page.capture &&
    'data' in page.capture &&
    covers(page.access, page.capture.data.url) &&
    (!selectedTab || pageAddress(page.capture.data.url)?.href === selectedTab.url)
      ? page.capture
      : undefined
  const targets = capture && normalizeTargets(capture.pdfs)
  const can = (i: number) => !!capture && !!targets && allowed(page.access, capture.data.url, targets[i].url)
  async function start() {
    if (!url) return pickPage()
    if (!capture && !page.reading && !await analyze()) return
    navigate('/tools/pdf')
  }
  function download(index?: number) {
    if (!capture) return
    tools.setPdf({ capture, index })
    navigate('/tools/pdf')
  }
  const action = (
    <button className="db-primary" onClick={start}>
      {targets ? 'Otevřít seznam' : page.reading ? 'Načítání…' : url ? 'Najít PDF' : 'Vybrat stránku'}
    </button>
  )
  return (
    <Card tile={tile} action={action}>
      {targets ? (
        <>
          <div className="db-line">
            <span>{targets.length ? targets.length + ' PDF' : 'Žádné PDF na stránce'}</span>
            {tile.size !== 'XS' && targets.some((_, i) => can(i)) && (
              <button onClick={() => download()}>
                <Download />
                Stáhnout ZIP
              </button>
            )}
          </div>
          {tile.size === 'M' &&
            targets.slice(0, 3).map((t, i) => (
              <div className="db-line" key={t.url}>
                <b>{t.title ?? addressName(t.url) ?? 'Dokument PDF'}</b>
                <span>{t.size || '—'}</span>
                <button disabled={!can(i)} aria-label={'Stáhnout PDF ' + (i + 1)} onClick={() => download(i)}>
                  <Download />
                </button>
              </div>
            ))}
        </>
      ) : (
        <p className="db-line">
          {!url ? 'Vyberte stránku v záhlaví.' : page.reading ? 'Vyhledávám PDF…' : 'Vyhledat dokumenty na stránce'}
        </p>
      )}
    </Card>
  )
}

export function QrCard({ tile, tools, url }: ContentProps) {
  const [type, choose] = useState<'URL' | 'Text'>('URL')
  const [value, setValue] = useState('')
  const [svg, preview] = useState('')
  const [error, warn] = useState('')
  const input = value || (type === 'URL' ? url : '')
  const open = () => {
    if (input && (tile.size === 'XS' || svg || value)) tools.qr.current?.open(type, input)
    navigate('/tools/qr')
  }
  function generate() {
    warn('')
    try {
      const payload = qrPayload(type, input, '', '')
      if (!payload.trim()) return warn('Zadejte obsah.')
      preview(
        renderQr(encodeQr(payload, false), {
          style: qrStyles[0],
          foreground: '#171717',
          background: '#FFFFFF',
          transparent: false,
          margin: 4,
          whiteLogo: false,
          logoSize: 18,
          width: 1024,
          height: 1024,
        }),
      )
    } catch {
      warn(type === 'URL' ? 'Ověřte adresu URL.' : 'Zkraťte text.')
    }
  }
  async function save() {
    try {
      downloadImage(await exportQr(svg, 'png'), 'axo-qr.png')
    } catch {
      warn('Stažení se nezdařilo.')
    }
  }
  const large = tile.size === 'M'
  return (
    <Card
      tile={tile}
      action={
        <button className="db-primary" onClick={open}>
          {tile.size === 'XS' && url ? 'QR z adresy v liště' : svg ? 'Upravit v generátoru' : 'Otevřít generátor'}
        </button>
      }
    >
      {tile.size === 'XS' ? (
        <p>{url ? 'Aktuální stránka v liště' : 'Vlastní URL nebo text'}</p>
      ) : svg ? (
        <div className="db-result">
          {large && <img alt="Náhled QR kódu" src={qrPreview(svg)} />}
          <button onClick={() => void save()}>
            <Download />
            Stáhnout PNG
          </button>
          <button
            onClick={() => {
              preview('')
              setValue('')
              warn('')
            }}
          >
            Nový QR
          </button>
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            generate()
          }}
        >
          {large && (
            <div className="db-pair">
              {(['URL', 'Text'] as const).map((t) => (
                <button
                  type="button"
                  key={t}
                  aria-pressed={t === type}
                  onClick={() => {
                    choose(t)
                    setValue('')
                    warn('')
                  }}
                >
                  {t}
                </button>
              ))}
            </div>
          )}
          <div className="db-actions">
            <input
              className="ui-field"
              aria-label={'QR ' + type}
              placeholder={type === 'Text' ? 'Vlastní text' : url ? short(url) : 'Vlastní URL'}
              value={value}
              onChange={(e) => {
                setValue(e.target.value)
                warn('')
              }}
            />
            <button>Vytvořit QR</button>
          </div>
        </form>
      )}
      {error && <span role="alert">{error}</span>}
    </Card>
  )
}
