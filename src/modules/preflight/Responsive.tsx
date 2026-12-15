import { Monitor, Smartphone, Tablet } from 'lucide-react'
import type { Diagnostics } from '../../core/collector/diagnostics'

const devices = [
  { label: 'Desktop', Icon: Monitor },
  { label: 'Tablet', Icon: Tablet },
  { label: 'Mobil', Icon: Smartphone },
]

export function Responsive({ diagnostics }: { diagnostics?: Diagnostics }) {
  const layout = diagnostics?.layout
  return <>
    <p>Viewport · {diagnostics?.viewport || 'Nedoložen'}</p>
    <p>{layout ? 'Zachycená šířka ' + layout.width + ' CSS px · šířka obsahu ' + layout.content + ' CSS px'
      : 'Šířka rozložení není v tomto snímku doložena.'}</p>
    <div className="grid gap-3 sm:grid-cols-3">
      {devices.map(({ label, Icon }) => <div key={label} className="flex flex-wrap items-center gap-3 rounded-lg bg-muted p-3">
        <Icon aria-hidden size={24} strokeWidth={1.5} />
        <div><h3 className="font-semibold">{label}</h3><p>Samostatný náhled nedostupný</p></div>
      </div>)}
    </div>
    <p className="text-xs text-muted-foreground">Rozměry jednoho snímku neověřují chování na jiných šířkách.</p>
  </>
}
