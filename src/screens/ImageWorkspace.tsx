import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { PageCapture, type PageCaptureProps } from '../components/PageCapture'
import { webWorkspaceImages, type WorkspaceImage } from '../lib/imageWorkspace'
import { Converter } from './Converter'
import { requestWebImage } from '../lib/webImageTransfer'
import { Images } from './Images'
import { Screenshot } from './Screenshot'

const tabs = [
  { label: 'Obrázky z webu', description: '' },
  { label: 'Konvertor', description: '' },
  { label: 'Screenshot', description: '' },
  { label: 'Úpravy', description: 'Lokální editor obrázků bude dostupný v samostatné etapě.' },
]

export function ImageWorkspace({ hidden, port, url, ...page }: PageCaptureProps & {
  hidden: boolean
  url: string
  port?: chrome.runtime.Port
}) {
  const [active, setActive] = useState(0)
  const id = useId()
  const buttons = useRef<Array<HTMLButtonElement | null>>([])
  const data = page.capture && 'data' in page.capture ? page.capture.data : undefined
  const images = useMemo(() => data ? webWorkspaceImages(data) : [], [data])

  const [screenshots, setScreenshots] = useState<WorkspaceImage[]>([])
  const screenshotPort = page.connection.label === 'Connected' &&
    page.connection.version.localeCompare('0.4.3', undefined, { numeric: true }) >= 0 ? port : undefined
  const [converterImages, setConverterImages] = useState<WorkspaceImage[]>([])
  const imageCapture = page.capture && 'data' in page.capture ? page.capture.imageCapture : undefined
  const request = useMemo(() => port && imageCapture
    ? (index: number, mode: 'metadata' | 'file', signal: AbortSignal) => requestWebImage(port, imageCapture, index, mode, signal)
    : undefined, [port, imageCapture])

  function importImages(imported: WorkspaceImage[], activate: boolean) {
    setConverterImages((current) => [...current, ...imported])
    if (activate) setActive(1)
  }

  function navigate(event: KeyboardEvent<HTMLButtonElement>) {
    const count = tabs.length
    const positions = {
      ArrowLeft: (active + count - 1) % count,
      ArrowRight: (active + 1) % count,
      Home: 0,
      End: count - 1,
    }
    const next = positions[event.key as keyof typeof positions]
    if (typeof next !== 'number') return
    event.preventDefault()
    setActive(next)
    buttons.current[next]?.focus()
  }

  return (
    <section hidden={hidden} className="min-w-0 self-start space-y-4">
      <h1 className="screen-title">Obrázky</h1>
      <div role="tablist" aria-label="Nástroje pro obrázky" className="flex gap-1 overflow-x-auto pb-2">
        {tabs.map(({ label }, index) => (
          <button key={label} ref={(button) => { buttons.current[index] = button }}
            className="nav-item shrink-0 whitespace-nowrap aria-selected:bg-neutral-200 aria-selected:text-neutral-950"
            type="button" id={`${id}-tab-${index}`} role="tab" aria-selected={active === index}
            aria-controls={`${id}-panel-${index}`} tabIndex={active === index ? 0 : -1}
            onClick={() => setActive(index)} onKeyDown={navigate}>
            {label}
          </button>
        ))}
      </div>
      {tabs.map(({ label, description }, index) => (
        <div key={label} id={`${id}-panel-${index}`} role="tabpanel"
          aria-labelledby={`${id}-tab-${index}`} hidden={active !== index} tabIndex={0}
          className="max-h-[70dvh] space-y-4 overflow-auto">
          {index === 0
            ? <PageCapture {...page}>{() => <Images key={imageCapture ?? data?.url} images={images} request={request} onImport={importImages} />}</PageCapture>
            : index === 1 ? <Converter images={converterImages} setImages={setConverterImages} />
              : index === 2 ? <Screenshot port={screenshotPort} selected={page.selected} sourceUrl={url || undefined}
                images={screenshots} setImages={setScreenshots} onImport={(image) => importImages([image], true)} />
                : <div className="widget text-sm text-neutral-600">{description}</div>}
        </div>
      ))}
    </section>
  )
}
