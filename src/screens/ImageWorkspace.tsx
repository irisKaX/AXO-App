import { useId, useImperativeHandle, useMemo, useRef, useState, type KeyboardEvent, type Ref } from 'react'
import { PageCapture, type PageCaptureProps } from '../components/PageCapture'
import { webWorkspaceImages, type WorkspaceImage } from '../lib/imageWorkspace'
import { Converter } from './Converter'
import { requestWebImage } from '../lib/webImageTransfer'
import { Images } from './Images'
import { Screenshot } from './Screenshot'
import { Editor } from './Editor'

const tabs = ['Obrázky z webu', 'Konvertor', 'Screenshot', 'Úpravy']

export type ImageWorkspaceHandle = {
  importToConverter: (image: WorkspaceImage) => void
  openEditor: (image: WorkspaceImage) => void
}

export function ImageWorkspace({ hidden, port, url, ref, ...page }: PageCaptureProps & {
  hidden: boolean
  url: string
  port?: chrome.runtime.Port
  ref?: Ref<ImageWorkspaceHandle>
}) {
  const [active, setActive] = useState(0)
  const id = useId()
  const buttons = useRef<Array<HTMLButtonElement | null>>([])
  const data = page.capture && 'data' in page.capture ? page.capture.data : undefined
  const images = useMemo(() => data ? webWorkspaceImages(data) : [], [data])

  const [editorImages, setEditorImages] = useState<WorkspaceImage[]>([])
  const [editorId, setEditorId] = useState<string>()
  const [screenshots, setScreenshots] = useState<WorkspaceImage[]>([])
  const screenshotPort = page.connection.label === 'Connected' &&
    page.connection.version.localeCompare('0.4.3', undefined, { numeric: true }) >= 0 ? port : undefined
  const [converterImages, setConverterImages] = useState<WorkspaceImage[]>([])
  const imageVisibility = Boolean(data && (data.images.length > 0
    ? data.images.some(({ visible }) => typeof visible === 'boolean')
    : data.imageVisibility === true ||
      page.connection.label === 'Connected' && page.connection.version === '0.4.4'))
  const imageCapture = page.capture && 'data' in page.capture ? page.capture.imageCapture : undefined
  const request = useMemo(() => port && imageCapture
    ? (index: number, mode: 'metadata' | 'file', signal: AbortSignal) => requestWebImage(port, imageCapture, index, mode, signal)
    : undefined, [port, imageCapture])

  function importImages(imported: WorkspaceImage[], activate: boolean) {
    setConverterImages((current) => [...current, ...imported])
    if (activate) setActive(1)
  }

  function openEditor(image: WorkspaceImage) {
    const draft = { ...image, id: crypto.randomUUID() }
    setEditorImages((current) => [...current, draft])
    setEditorId(draft.id)
    setActive(3)
  }

  useImperativeHandle(ref, () => ({ importToConverter: (image) => importImages([image], true), openEditor }))

  function removeDraft(id: string) {
    const next = editorImages.filter((image) => image.id !== id)
    setEditorImages(next)
    if (id === editorId) setEditorId(next.at(-1)?.id)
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
        {tabs.map((label, index) => (
          <button key={label} ref={(button) => { buttons.current[index] = button }}
            className="nav-item shrink-0 whitespace-nowrap aria-selected:bg-neutral-200 aria-selected:text-neutral-950"
            type="button" id={`${id}-tab-${index}`} role="tab" aria-selected={active === index}
            aria-controls={`${id}-panel-${index}`} tabIndex={active === index ? 0 : -1}
            onClick={() => setActive(index)} onKeyDown={navigate}>
            {label}
          </button>
        ))}
      </div>
      {tabs.map((label, index) => (
        <div key={label} id={`${id}-panel-${index}`} role="tabpanel"
          aria-labelledby={`${id}-tab-${index}`} hidden={active !== index} tabIndex={0}
          className="max-h-[70dvh] space-y-4 overflow-auto">
          {index === 0
            ? <PageCapture {...page}>{() => <Images key={imageCapture ?? data?.url} images={images} visibilityAvailable={imageVisibility} request={request} onImport={importImages} onEdit={openEditor} />}</PageCapture>
            : index === 1 ? <Converter images={converterImages} setImages={setConverterImages} onEdit={openEditor} />
              : index === 2 ? <Screenshot port={screenshotPort} selected={page.selected} sourceUrl={url || undefined}
                images={screenshots} setImages={setScreenshots} onImport={(image) => importImages([image], true)} onEdit={openEditor} />
                : <Editor images={editorImages} image={editorImages.find(({ id }) => id === editorId)}
                  onOpen={openEditor} onSelect={setEditorId} onRemove={removeDraft}
                  onConvert={(image) => importImages([image], true)} />}
        </div>
      ))}
    </section>
  )
}
