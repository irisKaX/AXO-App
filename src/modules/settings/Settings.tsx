import { useEffect, useState } from 'react'
import { ArrowUpRight, Check, ChevronDown, FileJson, HardDrive, Keyboard, Trash2 } from 'lucide-react'
import type { BridgeStatus } from '../../core/bridge/bridge'
import { nativeApp } from '../../core/bridge/bridge'
import type { SiteAccess } from '../../core/bridge/siteAccess'
import { savePreference } from '../../core/data/preferences'
import { importArchive } from '../../core/data/transfer'
import { sections, startup, startupKey } from '../../app/routes'
import type { DashboardTools } from '../../app/dashboardTools'
import { bytes } from '../../tools/images/WebpComparison'
import { macColorPickerDisabled } from '../../../extension/colorPickerPlatform.js'
import { categories, removeLocal, usage, type Category } from './storage'
import { Choice, Dialog, Menu } from './Controls'
import { Permissions } from './Permissions'
import './settings.css'

type Close = { close: () => void }
function Shortcuts({ close }: Close) {
  const [commands, setCommands] = useState<chrome.commands.Command[]>()
  useEffect(() => {
    if (nativeApp) void chrome.commands.getAll().then(setCommands, () => setCommands([]))
  }, [])
  const names: Record<string, string> = { '_execute_action': 'Otevřít AXO', 'open-side-panel': 'Otevřít boční panel',
    'start-xray': 'Spustit X-Ray', 'pick-color': 'Spustit kapátko' }
  return <Dialog title="Klávesové zkratky" close={close}>
    <p>{nativeApp ? 'Aktuální přiřazení v Chromu' : 'Zkratky jsou dostupné v nativním rozšíření AXO.'}</p>
    {commands?.map(c => <div className="st-row" key={c.name}>
      {names[c.name!] ?? c.description}
      {c.name === 'pick-color' && macColorPickerDisabled ? <small>Na macOS nedostupné</small> :
        c.shortcut ? <span>{c.shortcut.split('+').map((key,i) => <kbd key={i}>{key}</kbd>)}</span> : <small>Nepřiřazeno</small>}
    </div>)}
    <p className="st-hint">Zkratky můžete změnit v Chromu v části Rozšíření → Klávesové zkratky.</p>
    <footer><button className="ui-button ui-button-primary" onClick={close}>Zavřít</button></footer>
  </Dialog>
}

function TransferDialog({ close, refresh }: Close & { refresh: () => void }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function load(file: File) {
    setBusy(true)
    setMessage('Ověřuji soubor…')
    try {
      setMessage('Přenos ověřen. ' + await importArchive(await file.text()) + '. Pro načtení dat znovu otevřete AXO.')
      refresh()
    } catch (error) { setMessage(String(error)) }
    finally { setBusy(false) }
  }
  return <Dialog title="Přenos dat AXO" close={close} busy={busy}>
    {nativeApp ? <>
      <p>Použijte vlastní ověřený export AXO ve formátu JSON. Použijte čistý cílový profil a zavřete ostatní karty AXO.</p>
      <p className="st-hint">Výběrem souboru se ihned spustí import do nativního rozšíření. Přístup k webům se nepřenáší.</p>
    </> : <p>V záložní kopii profilu porovnejte indexy a připravte export pro nativní AXO.</p>}
    {message && <p role="status">{message}</p>}
    <footer><button className="ui-button" onClick={close} disabled={busy}>Zrušit</button>
      {nativeApp ? <>
        <input hidden id="settings-file" type="file" accept=".json,application/json" onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void load(file)
        }}/>
        <button className="ui-button ui-button-primary" disabled={busy} onClick={() => document.getElementById('settings-file')?.click()}>
          <FileJson size={15}/>Vybrat soubor JSON</button>
      </> : <a className="ui-button ui-button-primary" href="?transfer">Připravit export</a>}
    </footer>
  </Dialog>
}

const keys = Object.keys(categories) as Category[]
function ClearDialog({ sizes, close, clear }: Close & { sizes: Record<Category, number>; clear: (selected: Category[]) => Promise<void> }) {
  const [selected, setSelected] = useState<Category[]>(['cache'])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const sum = selected.reduce((total, key) => total + sizes[key], 0)
  async function confirm() {
    setBusy(true)
    try { await clear(selected); close() }
    catch { setError('Mazání nebylo dokončeno. Zkontrolujte úložiště.'); setBusy(false) }
  }
  return <Dialog title="Vymazat místní data" busy={busy} close={close}>
    <p>Vyberte, co chcete odstranit.</p>
    <fieldset disabled={busy}>
      {keys.map(key => <Choice key={key} checked={selected.includes(key)}
        onChange={() => setSelected(selected.includes(key) ? selected.filter(x => x !== key) : [...selected,key])}>
        <span>{categories[key]}<small>{{
          cache: 'Evidence stránek a náhledy, bez indexu Hledání',
          files: 'Galerie, Editor a Konvertor v této kartě AXO',
          preferences: 'Výchozí obrazovka a rozložení Dashboardu',
        }[key]}</small></span><b>{bytes(sizes[key])}</b>
      </Choice>)}
    </fieldset>
    <div className="st-row"><strong>Celkem k vymazání</strong><strong data-total={sum}>{bytes(sum)}</strong></div>
    <p className="st-hint">Vymazání nelze vrátit. Nevybraná data, soubory na disku a povolení webů zůstanou zachována.</p>
    {error && <p role="alert">{error}</p>}
    <footer><button className="ui-button" disabled={busy} onClick={close}>Zrušit</button>
      <button className="ui-button ui-button-primary" disabled={busy || !selected.length} onClick={() => void confirm()}>Vymazat vybrané</button>
    </footer>
  </Dialog>
}

function filesSize(tools: DashboardTools) {
  const files = new Set<Blob | undefined>()
  for (const shot of tools.shots) { files.add(shot.original); files.add(shot.file) }
  for (const item of [...tools.editorImages, ...tools.converterImages]) {
    files.add(item.original.file)
    files.add(item.input?.file)
    files.add(item.output)
  }
  return [...files].reduce((sum, file) => sum + (file?.size ?? 0), 0)
}

export function Settings({ connection, access, origin, tools, clearCache }: {
  connection: BridgeStatus; access: SiteAccess; origin?: string; tools: DashboardTools; clearCache: () => void
}) {
  const [dialog, open] = useState<'clear' | 'shortcuts' | 'transfer'>()
  const [stored, setStored] = useState<Awaited<ReturnType<typeof usage>>>()
  const [revision, update] = useState(0)
  const [error, setError] = useState('')
  const refresh = () => update(n => n + 1)
  const close = () => open(undefined)
  useEffect(() => {
    let current = true
    usage().then(value => { if (current) setStored(value) }, () => {
      if (current) { setStored(undefined); setError('Úložiště nelze načíst.') }
    })
    return () => { current = false }
  }, [revision])
  const sizes = stored && { ...stored, cache: stored.cache + tools.previewSize, files: filesSize(tools) }
  const home = startup()
  const version = nativeApp ? chrome.runtime.getManifest().version : connection.label === 'Connected' ? connection.version : 'Webový náhled'
  return <section aria-label="Settings" className="settings-grid">
    <Permissions connection={connection} access={access} origin={origin}/>
    <div className="st-stack">
      <div className="panel">
        <h2>Obecné</h2>
        <div className="st-row"><div>Výchozí obrazovka<small>Otevře se po spuštění AXO</small></div>
          <Menu label="Výchozí obrazovka" button={<>{home.label}<ChevronDown size={14}/></>}>
            {sections.map(s => <button key={s.path} aria-pressed={s.path === home.path}
              onClick={() => {
                if (!savePreference(startupKey, s.path)) setError('Výchozí obrazovku nelze uložit.')
                else refresh()
              }}>{s.label}{home.path === s.path && <Check size={14}/>}</button>)}
          </Menu>
        </div>
      </div>
      <div className="panel">
        <h2>Data a úložiště</h2>
        <div className="st-row"><div>Využité místo<small>Mezipaměť, snímky, soubory a předvolby · odhad</small></div>
          <strong>{sizes ? bytes(sizes.cache + sizes.files + sizes.preferences) : '—'}</strong></div>
        <div className="st-actions">
          <button className="ui-button" onClick={() => open('transfer')}><HardDrive size={15}/>Přenos dat AXO</button>
          <button className="ui-button" disabled={!sizes} onClick={() => open('clear')}><Trash2 size={15}/>Vymazat data</button>
        </div>
        {error && <p role="alert">{error}</p>}
      </div>
      <div className="panel">
        <h2>O aplikaci</h2>
        <div className="st-row">Verze AXO<strong>{version}</strong></div>
        <div className="st-row">Aktualizace<a href="https://github.com/irisKaX/AXO-App/releases/latest" rel="noreferrer" target="_blank">
          Poslední vydání <ArrowUpRight size={14}/></a></div>
        <div className="st-actions"><button className="ui-button" onClick={() => open('shortcuts')}><Keyboard size={15}/>Klávesové zkratky</button></div>
      </div>
    </div>
    {dialog === 'shortcuts' && <Shortcuts close={close}/>}
    {dialog === 'transfer' && <TransferDialog close={close} refresh={refresh}/>}
    {dialog === 'clear' && sizes && <ClearDialog sizes={sizes} close={close} clear={async selected => {
      await removeLocal(selected)
      if (selected.includes('cache')) clearCache()
      if (selected.includes('files')) tools.clearFiles()
      refresh()
    }}/>}
  </section>
}
