import { Camera, FileDown, FileImage, PencilLine, QrCode, type LucideIcon } from 'lucide-react'
import type { AppPath, ToolPath } from './routes'
import converterIcon from '../assets/dock/converter.png'
import screenshotIcon from '../assets/dock/screenshot.png'
import editorIcon from '../assets/dock/editor.png'
import qrIcon from '../assets/dock/qr.png'
import pdfIcon from '../assets/dock/pdf.png'

export interface QuickTool {
  id: string
  /** Shown only as the hover/focus tooltip and accessible name; the dock itself is icon-only. */
  label: string
  path: AppPath
  /** Route family that marks the item as current. */
  tool: ToolPath
  icon: LucideIcon
  /** AXO Glossy dock artwork (#128), only in the dock, never repeated in widgets. */
  image: string
}

/**
 * The single list of Quick Tools in the bottom dock (#68, #103), in Iris's order. The colour picker lives in the
 * header only; its route keeps working for saved bookmarks.
 * Add a tool by appending one entry; only list tools whose route already works.
 */
export const quickTools: readonly QuickTool[] = [
  { id: 'converter', label: 'WebP Konvertor', path: '/tools/images/converter', tool: '/tools/images', icon: FileImage, image: converterIcon },
  { id: 'screenshot', label: 'Screenshot', path: '/tools/images/screenshot', tool: '/tools/images', icon: Camera, image: screenshotIcon },
  { id: 'editor', label: 'Editor', path: '/tools/images/editor', tool: '/tools/images', icon: PencilLine, image: editorIcon },
  { id: 'qr', label: 'QR Generátor', path: '/tools/qr', tool: '/tools/qr', icon: QrCode, image: qrIcon },
  { id: 'pdf', label: 'PDF dokumenty', path: '/tools/pdf', tool: '/tools/pdf', icon: FileDown, image: pdfIcon },
]
