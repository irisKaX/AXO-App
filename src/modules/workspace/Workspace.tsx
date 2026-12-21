import { FolderKanban } from 'lucide-react'
import { Screen } from '../../components/shell/Screen'

/** Workspace has no functions yet (#103: the screen exists in the navigation, without invented content). */
export function Workspace() {
  return <Screen title="Workspace">
    <div className="panel astra-rest">
      <FolderKanban size={36}/>
      <h2>Workspace zatím není k dispozici</h2>
      <p>Pro návrat k uloženým analýzám otevřete historii v Page Inspectoru.</p>
      <a className="ui-button" href="#/dashboard">Zpět na Dashboard</a>
    </div>
  </Screen>
}
