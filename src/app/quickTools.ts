import { Camera, FileImage, PencilLine, Pipette, QrCode, type LucideIcon } from 'lucide-react'
import type { AppPath, ToolPath } from './routes'

export interface QuickTool {
  id: string
  /** Shown only as the hover/focus tooltip and accessible name; the dock itself is icon-only. */
  label: string
  path: AppPath
  /** Route family that marks the item as current. */
  tool: ToolPath
  icon: LucideIcon
}

/**
 * The single list of Quick Tools in the bottom dock (#68), in Iris's order.
 * Add a tool by appending one entry; only list tools whose route already works.
 */
export const quickTools: readonly QuickTool[] = [
  { id: 'converter', label: 'Konvertor WebP', path: '/tools/images/converter', tool: '/tools/images', icon: FileImage },
  { id: 'screenshot', label: 'Screenshot', path: '/tools/images/screenshot', tool: '/tools/images', icon: Camera },
  { id: 'editor', label: 'Edit', path: '/tools/images/editor', tool: '/tools/images', icon: PencilLine },
  { id: 'qr', label: 'QR generátor', path: '/tools/qr', tool: '/tools/qr', icon: QrCode },
  { id: 'color', label: 'Kapátko', path: '/tools/color-picker', tool: '/tools/color-picker', icon: Pipette },
  // PDF (#42, Codex): enable together with the '/tools/pdf' route, e.g.
  // { id: 'pdf', label: 'PDF', path: '/tools/pdf', tool: '/tools/pdf', icon: FileDown },
]
