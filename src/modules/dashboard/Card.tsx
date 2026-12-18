import { Camera, FileText, Image, ImagePlus, ListChecks, QrCode, Scan, Search } from 'lucide-react'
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
  return (
    <>
      <header>
        <h2>
          <Icon />
          {catalog[tile.id][0]}
        </h2>
        {tile.size !== 'XS' && action}
      </header>
      {children}
      {tile.size === 'XS' && action}
    </>
  )
}
