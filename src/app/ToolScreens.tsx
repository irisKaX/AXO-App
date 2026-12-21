import { Pipette } from 'lucide-react'
import { Screen } from '../components/shell/Screen'
import type { DashboardTools } from './dashboardTools'
import { Pdf } from '../tools/pdf/Pdf'
import type { BridgePort } from '../core/bridge/bridge'
import { useRef, type RefCallback } from 'react'
import type { PageCaptureProps } from '../components/PageCapture'
import { ImageWorkspace, type ImageWorkspaceHandle } from '../tools/images/ImageWorkspace'
import { Qr } from '../tools/qr/Qr'
import type { SearchIndex } from '../tools/search/siteSearch'
import { Search } from '../tools/search/Search'
import { selectImageTab, type Route } from './routes'

export function ToolScreens({ tools, sourceTab, imageHost, route, page, url, port, analyze, colorAction, dashboardSearch, onIndexChange }: {
  tools: DashboardTools
  sourceTab?: number
  imageHost: HTMLDivElement | null
  route: Route
  page: PageCaptureProps
  url: string
  port?: BridgePort
  analyze?: () => void
  colorAction: RefCallback<HTMLDivElement>
  dashboardSearch?: { query: string }
  onIndexChange: (index: SearchIndex) => void
}) {
  const imageWorkspace = useRef<ImageWorkspaceHandle>(null)

  return (
    <>
      <ImageWorkspace tools={tools} sourceTab={sourceTab} imageHost={imageHost} {...page} ref={imageWorkspace} url={url} port={port} hidden={route.tool !== '/tools/images'}
        active={route.imageTab} onSelect={selectImageTab} />
      {route.tool === '/tools/pdf' && <Pdf address={url} request={tools.pdf} consume={()=>tools.setPdf(undefined)} page={page} refresh={analyze} />}
      <Qr quick={tools.qr} url={url} hidden={route.tool !== '/tools/qr'} onEdit={(image) => imageWorkspace.current?.openEditor(image)} />
      <Search hidden={route.tool !== '/tools/search'} port={port} connection={page.connection} access={page.access}
        dashboardSearch={dashboardSearch} onIndexChange={onIndexChange} />
      {route.tool === '/tools/color-picker' && (
        <Screen title="Color Picker">
          <div className="panel astra-rest">
            <Pipette size={36}/>
            <h2>Barvy z obrazovky</h2>
            <p>Uložené odstíny najdete také u pipety v horní liště. Šipkou dolů otevřete historii barev.</p>
            <div className="flex" ref={colorAction} />
          </div>
        </Screen>
      )}
    </>
  )
}
