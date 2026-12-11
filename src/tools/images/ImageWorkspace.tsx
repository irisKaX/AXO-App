import { createPortal } from 'react-dom'
import { nativeApp, type BridgePort } from '../../core/bridge/bridge'
import { supports } from '../../core/bridge/capabilities'
import { missingOrigins } from '../../core/bridge/siteAccess'
import { AccessNotice } from '../../components/AccessNotice'
import { useImperativeHandle, useMemo, useState, type Ref } from 'react'
import { CategoryTabs } from '../../components/CategoryTabs'
import { PageCapture, type PageCaptureProps } from '../../components/PageCapture'
import { webWorkspaceImages, type WorkspaceImage } from '../../core/data/imageWorkspace'
import { Converter } from './Converter'
import { requestWebImage } from '../../core/bridge/webImageTransfer'
import { Images } from './Images'
import { Screenshot } from './Screenshot'
import { Editor } from './Editor'

const tabs = ['Obrázky z webu', 'Konvertor', 'Screenshot', 'Úpravy'] as const

export type ImageTab = (typeof tabs)[number]

export type ImageWorkspaceHandle = {
  openEditor: (image: WorkspaceImage) => void
}

export function ImageWorkspace({ imageHost, hidden, port, url, ref, active, onSelect, ...page }: PageCaptureProps & {
  imageHost: HTMLDivElement | null
  active: ImageTab | null
  onSelect: (tab: ImageTab) => void
  hidden: boolean
  url: string
  port?: BridgePort
  ref?: Ref<ImageWorkspaceHandle>
}) {
  const data = page.capture && 'data' in page.capture ? page.capture.data : undefined
  const images = useMemo(() => data ? webWorkspaceImages(data) : [], [data])
  // Image files are read by Data Bridge; without access to their site they load only if the site allows it.
  const blocked = useMemo(() => missingOrigins(page.access, data?.images.map(({ url }) => url) ?? []), [page.access, data])

  const [editorImages, setEditorImages] = useState<WorkspaceImage[]>([])
  const [editorId, setEditorId] = useState<string>()
  const [screenshots, setScreenshots] = useState<WorkspaceImage[]>([])
  const screenshotPort = supports(page.connection, 'screenshots') ? port : undefined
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
    if (activate) onSelect('Konvertor')
  }

  function openEditor(image: WorkspaceImage) {
    const draft = { ...image, id: crypto.randomUUID() }
    setEditorImages((current) => [...current, draft])
    setEditorId(draft.id)
    onSelect('Úpravy')
  }

  useImperativeHandle(ref, () => ({ openEditor }))

  function removeDraft(id: string) {
    const next = editorImages.filter((image) => image.id !== id)
    setEditorImages(next)
    if (id === editorId) setEditorId(next.at(-1)?.id)
  }

  const webImages = <>
    <AccessNotice access={page.access} origins={blocked}>Obrázky se bez přístupu načtou, jen pokud to jejich web dovolí. Bez přístupu:</AccessNotice>
    {/* A change of access loads the previews and file details again. */}
    <Images key={`${imageCapture ?? data?.url} ${blocked.join(' ')}`} images={images} visibilityAvailable={imageVisibility}
      request={request} onImport={importImages} onEdit={openEditor} />
  </>
  return <>
    {imageHost && createPortal(webImages, imageHost)}
    <CategoryTabs title="Obrázky" tabs={tabs} active={active} onSelect={onSelect} hidden={hidden}
      renderPanel={(tab) => {
        switch (tab) {
          case 'Obrázky z webu':
            return <PageCapture {...page}>{() => imageHost ? null : webImages}</PageCapture>
          case 'Konvertor':
            return <Converter images={converterImages} setImages={setConverterImages} onEdit={openEditor} />
          case 'Screenshot':
            return <Screenshot port={screenshotPort} selected={nativeApp ? Boolean(url) : page.selected} sourceUrl={url || undefined}
              images={screenshots} setImages={setScreenshots} onImport={(image) => importImages([image], true)} onEdit={openEditor} />
          case 'Úpravy':
            return <Editor images={editorImages} image={editorImages.find(({ id }) => id === editorId)}
              onOpen={openEditor} onSelect={setEditorId} onRemove={removeDraft} onConvert={(image) => importImages([image], true)} />
        }
      }} />
  </>
}
