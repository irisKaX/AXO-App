import { useRef, useState } from 'react'
import type { ScreenshotMode } from '../core/bridge/screenshot'
import type { Shot } from '../tools/images/screenshotFiles'
import type { Capture } from '../core/bridge/bridge'

export type ShotAction = ScreenshotMode | 'gallery' | 'result' | 'start'
export type PdfAction = { capture: Capture; index?: number }
export function useDashboardTools() {
  const converter = useRef<{ add: (files: FileList) => boolean }>(null)
  const editor = useRef<{ open: (file: File) => void }>(null)
  const screenshot = useRef<{ open: (action: ShotAction) => void }>(null)
  const qr = useRef<{ open: (type: 'URL' | 'Text', value: string) => void }>(null)
  const [shots, setShots] = useState<Shot[]>([])
  const [pdf, setPdf] = useState<PdfAction>()
  return { converter, editor, screenshot, qr, shots, setShots, pdf, setPdf }
}
export type DashboardTools = ReturnType<typeof useDashboardTools>
