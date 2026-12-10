import type { BridgePort } from '../core/bridge/bridge'
import { useRef, type RefCallback } from 'react'
import type { PageCaptureProps } from '../components/PageCapture'
import { ImageWorkspace, type ImageWorkspaceHandle } from '../tools/images/ImageWorkspace'
import { Qr } from '../tools/qr/Qr'
import type { SearchIndex } from '../tools/search/siteSearch'
import { Search } from '../tools/search/Search'
import { PageDataView } from '../tools/seo/PageDataView'
import { linkTo, selectImageTab, selectSeoTab, tools, type Route } from './routes'

export function ToolScreens({ imageHost, route, page, url, port, colorAction, dashboardSearch, onIndexChange }: {
  imageHost: HTMLDivElement | null
  route: Route
  page: PageCaptureProps
  url: string
  port?: BridgePort
  colorAction: RefCallback<HTMLDivElement>
  dashboardSearch?: { query: string }
  onIndexChange: (index: SearchIndex) => void
}) {
  const imageWorkspace = useRef<ImageWorkspaceHandle>(null)

  return (
    <>
      {route.section === '/tools' && (
        <nav className="tools-navigation flex items-center gap-1 overflow-x-auto pb-2" aria-label="Tools">
          {tools.map(({ path, label }) => (
            <a key={path} className="nav-item shrink-0 whitespace-nowrap" href={linkTo(path)}
              aria-current={route.tool === path ? 'page' : undefined}>{label}</a>
          ))}
        </nav>
      )}
      <PageDataView {...page} hidden={route.tool !== '/tools/seo'} active={route.seoTab} onSelect={selectSeoTab} />
      <ImageWorkspace imageHost={imageHost} {...page} ref={imageWorkspace} url={url} port={port} hidden={route.tool !== '/tools/images'}
        active={route.imageTab} onSelect={selectImageTab} />
      <Qr url={url} hidden={route.tool !== '/tools/qr'} onEdit={(image) => imageWorkspace.current?.openEditor(image)} />
      <Search hidden={route.tool !== '/tools/search'} port={port} connection={page.connection} access={page.access}
        dashboardSearch={dashboardSearch} onIndexChange={onIndexChange} />
      {route.tool === '/tools/color-picker' && (
        <section aria-label="Color Picker" className="self-start">
          <div className="flex" ref={colorAction} />
        </section>
      )}
    </>
  )
}
