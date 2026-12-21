import { useState } from 'react'
import { Boxes, Heading, Image, Link2, MousePointer2, Tags, Check } from 'lucide-react'
import type { SiteAction } from '../../core/bridge/useSiteAction'
import { nativeApp, type BrowserTab } from '../../core/bridge/bridge'
import { Screen } from '../../components/shell/Screen'
import { XRayLauncher } from './XRayLauncher'
import { colors, names, type Mode } from './layers'

const modes = [
  ['Universal', MousePointer2, 'Prvek pod kurzorem'],
  ['Headings', Heading, 'Úrovně a text nadpisů'],
  ['Links', Link2, 'Odkazy a tlačítka'],
  ['Images', Image, 'Rozměry, formát a ALT'],
  ['Components', Boxes, 'Typ komponenty a ID'],
  ['Assets', Tags, 'Identifikátory a použití'],
] as const

export function XRayScreen({ site, tab }: { site: SiteAction; tab?: BrowserTab }) {
  const [mode, choose] = useState<Mode>('Universal')
  return <Screen title="X-Ray" description="Prozkoumejte prvky přímo na otevřené stránce">
    <div className="layout-single"><div className="panel astra-xray">
      <section>
        <div className="astra-x-scope"><span/> {tab ? 'Vybraná karta' : 'Živá stránka'}</div>
        <h2>{tab ? tab.title || tab.url : 'Vyberte otevřenou kartu'}</h2>
        {tab && <p className="font-mono">{tab.url}</p>}
        <div className="astra-x-start">
          {!nativeApp ? <p>X-Ray je dostupný v nativním rozšíření AXO.</p> :
          tab ? <XRayLauncher site={site} key={tab.id} tab={tab} layer={mode} /> :
            <button type="button" className="ui-button" onClick={() => document.querySelector<HTMLButtonElement>('.url-trigger')?.click()}>Vybrat kartu</button>}
        </div>
        <ol><li>Najeďte na prvek na stránce.</li><li>Kliknutím připněte jeho údaje.</li>
          <li>Režim kdykoliv změníte na liště. Klávesou <kbd>Esc</kbd> X-Ray ukončíte.</li></ol>
      </section>
      <section>
        <h3>Co chcete zvýraznit?</h3>
        <div role="group" aria-label="Výchozí režim X-Ray">
          {modes.map(([key,Icon,note]) => <button key={key} type="button" aria-pressed={mode===key} onClick={() => choose(key)}>
            <Icon size={24} color={key==='Universal' ? 'var(--primary)' : colors[key]}/>
            <strong>{names[key]}</strong><span>{note}</span>
            {key===mode && <Check size={18}/>}
          </button>)}
        </div>
      </section>
    </div></div>
  </Screen>
}
