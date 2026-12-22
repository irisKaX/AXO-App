import { Camera, FileText, Image, ImagePlus, ListChecks, QrCode, Scan, Search } from 'lucide-react'
import { quickTools } from '../../app/quickTools'
import type { ReactNode } from 'react'
import { catalog, type Tile } from './layout'

export const icons = {
  inspector: Search,
  preflight: ListChecks,
  xray: Scan,
  converter: Image,
  screenshot: Camera,
  editor: ImagePlus,
  qr: QrCode,
  pdf: FileText,
}

export function Card({ tile, action, children }: { tile: Tile; action?: ReactNode; children?: ReactNode }) {
  const Icon = icons[tile.id]
  const image = quickTools.find(t => t.id === tile.id)?.image
  return (
    <>
      <header>
        <h2>
          {image ? <img className="astra-tile-icon" src={image} alt="" width="22" height="22" /> : <Icon aria-hidden />}
          {catalog[tile.id][0]}
        </h2>
        {tile.size !== 'XS' && action}
      </header>
      {children}
      {tile.size === 'XS' && action}
    </>
  )
}
