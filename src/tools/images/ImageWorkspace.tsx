import { createPortal } from 'react-dom'
import { nativeApp, type BridgePort } from '../../core/bridge/bridge'
import { supports } from '../../core/bridge/capabilities'
import { missingOrigins } from '../../core/bridge/siteAccess'
import { AccessNotice } from '../../components/AccessNotice'
import { useImperativeHandle, useMemo, useState, type Ref } from 'react'
import type { PageCaptureProps } from '../../components/PageCapture'
import { webWorkspaceImages, type WorkspaceImage } from '../../core/data/imageWorkspace'
import { Converter } from './Converter'
import { requestWebImage } from '../../core/bridge/webImageTransfer'
import { Images } from './Images'
import type { DashboardTools } from '../../app/dashboardTools'
import { Screenshot } from './Screenshot'
import { Editor } from './Editor'

const tabs = ['Konvertor', 'Screenshot', 'Úpravy'] as const

export type ImageTab = (typeof tabs)[number]

export type ImageWorkspaceHandle = {
  openEditor: (image: WorkspaceImage) => void
}

export function ImageWorkspace({ tools, sourceTab, imageHost, hidden, port, url, ref, active, onSelect, ...page }: PageCaptureProps & {
  tools: DashboardTools
  sourceTab?: number
  imageHost: HTMLDivElement | null
  active: ImageTab | null
  onSelect: (tab: ImageTab) => void
  hidden: boolean
  url: string
  port?: BridgePort
  ref?: Ref<ImageWorkspaceHandle>
}) {
  const data = page.capture && 'data' in page.capture ? page.capture.data : undefined
  const shown = active ?? 'Konvertor'
  // #94 P3: a finding in Page Inspector asks for global occurrences too (data-scope on the host).
  const everywhere = imageHost?.dataset.scope === 'all'
  const images = useMemo(() => data ? webWorkspaceImages(data, everywhere) : [], [data, everywhere])
  // Image files are read by Data Bridge; without access to their site they load only if the site allows it.
  const blocked = useMemo(() => missingOrigins(page.access, data?.images.map(({ url }) => url) ?? []), [page.access, data])

  const [editorImages, setEditorImages] = useState<WorkspaceImage[]>([])
  const [editorId, setEditorId] = useState<string>()
  const { shots: screenshots, setShots: setScreenshots } = tools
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

  return <>
    {imageHost && createPortal(
      <AccessNotice access={page.access} origins={blocked}>Obrázky se bez přístupu načtou, jen pokud to jejich web dovolí. Bez přístupu:</AccessNotice>, imageHost)}
    {/* A change of access loads the previews and file details again. */}
    <Images host={imageHost}
      key={JSON.stringify([imageCapture, data?.url, page.capture && 'capturedAt' in page.capture && page.capture.capturedAt, blocked])}
      images={images} visibilityAvailable={imageVisibility}
      request={request} onImport={importImages} onEdit={openEditor} />
    {/* #103: the dock chooses the image tool; no second tab bar. All three stay mounted, so work survives a switch. */}
    <Converter quick={tools.converter} hidden={hidden || shown !== 'Konvertor'} images={converterImages} setImages={setConverterImages} onEdit={openEditor} />
    <Screenshot quick={tools.screenshot} hidden={hidden || shown !== 'Screenshot'} sourceTab={sourceTab} port={screenshotPort} selected={nativeApp ? Boolean(url) : page.selected} sourceUrl={url || undefined}
      images={screenshots} setImages={setScreenshots} onImport={(image) => importImages([image], true)} onEdit={openEditor} />
    <Editor quick={tools.editor} hidden={hidden || shown !== 'Úpravy'} images={editorImages} image={editorImages.find(({ id }) => id === editorId)}
      onOpen={openEditor} onSelect={setEditorId} onRemove={removeDraft} onConvert={(image) => importImages([image], true)} />
  </>
}
