import type { SiteAction } from '../../core/bridge/useSiteAction'
import type { BrowserTab } from '../../core/bridge/bridge'
import { nativeApp } from '../../core/bridge/bridge'
import { Screen } from '../../components/shell/Screen'
import { XRayLauncher } from './XRayLauncher'

/** #103 Q1: X-Ray from the header opens this screen; X-Ray itself starts only on the user's explicit action. */
export function XRayScreen({ site, tab }: { site: SiteAction; tab?: BrowserTab }) {
  return <Screen title="X-Ray" description="Zvýraznění nadpisů, odkazů, obrázků a komponent přímo na vybrané stránce">
    <div className="layout-single">
      <div className="panel space-y-3 text-sm">
        {!nativeApp ? <p>X-Ray je dostupný v nativním rozšíření AXO.</p> : <>
          <p>{tab ? <>Vybraná karta · <span className="[overflow-wrap:anywhere]">{tab.title || tab.url}</span></> : 'Nejprve vyberte živou kartu v horní URL liště.'}</p>
          <XRayLauncher site={site} key={tab?.id} tab={tab} />
          <p className="text-muted-foreground">Na vybrané stránce najeďte na prvek a kliknutím připněte jeho údaje. Klávesou Esc X-Ray ukončíte.</p>
        </>}
      </div>
    </div>
  </Screen>
}
