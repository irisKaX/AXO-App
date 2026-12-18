import { useState } from 'react'
import { Check, Ellipsis, Globe, Plus, ShieldCheck, Trash2 } from 'lucide-react'
import type { BridgeStatus } from '../../core/bridge/bridge'
import { nativeApp } from '../../core/bridge/bridge'
import { covers, patternLabel, type SiteAccess } from '../../core/bridge/siteAccess'
import { Choice, Dialog, Menu } from './Controls'
import { changeSites, scopes } from './sites'

type Props = { connection: BridgeStatus; access: SiteAccess; origin?: string }
const period = (persistent: boolean) => persistent ? 'Trvale' : 'Jen pro tuto relaci'

function AddSite({ origin, access, close }: Pick<Props, 'access' | 'origin'> & { close: () => void }) {
  const [domain, setDomain] = useState(origin && !covers(access, origin) ? origin.replace(/^https:\/\//, '') : '')
  const [extra, setExtra] = useState('')
  const [include, setInclude] = useState(false)
  const [persistent, setPersistent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const origins = scopes(domain, include ? extra : undefined)
  const missing = origins.filter(o => !covers(access, o))
  async function submit() {
    if (!missing.length || busy) return
    setBusy(true)
    try {
      if (await changeSites(missing, persistent)) return close()
      setError('Přístup nebyl povolen.')
    } catch { setError('Přístup se nepodařilo nastavit. Zkontrolujte oprávnění v Chromu.') }
    finally { setBusy(false) }
  }
  return <Dialog title="Přidat web" busy={busy} close={close}>
    <form onSubmit={event => { event.preventDefault(); void submit() }}>
      <fieldset disabled={busy} className="grid gap-3">
        <label>Doména<input className="ui-field" value={domain} placeholder="např. o2.cz" autoComplete="off"
          onChange={e => { setDomain(e.target.value); setError('') }}/></label>
        <Choice checked={include} onChange={() => setInclude(!include)}>Zahrnout i subdomény</Choice>
        {include && <label>Konkrétní subdomény oddělené čárkou
          <input className="ui-field" value={extra} placeholder="www.o2.cz, moje.o2.cz" onChange={e => setExtra(e.target.value)}/></label>}
        <p className="st-hint">{origins.length ? missing.length ?
          'Přístup pro všechny cesty a porty pouze na ' + missing.join(', ') + '.'
          : 'Tyto weby již mají přístup. Platnost změníte v přehledu.'
          : 'Zadejte doménu bez cesty, portu a hvězdiček. Výchozí je HTTPS.' +
            (include ? ' Uveďte i vybrané subdomény tohoto webu, nejvýše 20 webů celkem.' : '')}</p>
        <h3>Doba platnosti</h3>
        {[false,true].map(value => <Choice radio key={String(value)} checked={persistent === value} onChange={() => setPersistent(value)}>
          <span>{period(value)}<small>{value ? 'Web zůstane povolený i po restartu.' : 'Přístup vyprší po zavření prohlížeče.'}</small></span>
        </Choice>)}
        <p className="st-hint">Chrome může následně vyžádat potvrzení přístupu. Již udělená povolení se nezmění.</p>
        {error && <p role="alert">{error}</p>}
        <footer><button type="button" className="ui-button" onClick={close}>Zrušit</button>
          <button type="submit" className="ui-button ui-button-primary" disabled={!missing.length}>Povolit přístup</button></footer>
      </fieldset>
    </form>
  </Dialog>
}

export function Permissions({ connection, access, origin }: Props) {
  const [add, setAdd] = useState(false)
  const [error, setError] = useState('')
  const connected = connection.label === 'Connected'
  async function change(pattern: string, persistent: boolean) {
    setError('')
    if (!await changeSites([new URL(pattern).origin], persistent, true).catch(() => false))
      setError('Platnost se nepodařilo změnit. Zkontrolujte přístup v Chromu.')
  }
  return <div className="panel st-sites">
    <div className="st-head">
      <div><h2>Povolení</h2><small>Povolení pro web platí napříč nástroji AXO.</small></div>
      {nativeApp && access.managed && <button className="ui-button ui-button-primary" onClick={() => setAdd(true)}><Plus size={15}/>Přidat web</button>}
    </div>
    {!connected ? <p>Data Bridge není připojen. Přístup k webům spravuje rozšíření AXO Data Bridge.</p> :
      !access.managed ? <p>Připojený Data Bridge má přístup ke všem webům. Přístup na vyžádání podporuje verze 0.6.0 a novější.</p> :
      <div className="st-table" data-access-grants={access.grants.length}>
        <table><thead><tr><th>Povolený web</th><th>Rozsah</th><th>Doba platnosti</th><th>Akce</th></tr></thead>
          <tbody>{access.grants.map(({ pattern, persistent }) => {
            const name = patternLabel(pattern)
            const wild = pattern.includes('*://') || pattern.includes('//*')
            return <tr key={pattern} data-pattern={pattern}>
              <td><span><Globe size={15}/>{name}</span></td>
              <td>{wild ? pattern : 'Pouze tato doména'}</td>
              <td><span className="st-badge" data-persistent={persistent}>{period(persistent)}</span></td>
              <td><Menu label={'Spravovat ' + name} button={<><Ellipsis size={16}/><span className="header-tip">Spravovat web</span></>}>
                {nativeApp && !wild && <><small>Změnit platnost</small>
                  {[true, false].map(value => <button key={String(value)} aria-pressed={persistent === value}
                    onClick={() => { if (persistent !== value) void change(pattern, value) }}>
                    {period(value)}{value === persistent && <Check size={14}/>}</button>)}</>}
                <button className="st-remove" onClick={() => access.revoke(pattern)}><Trash2 size={14}/>Odebrat přístup</button>
              </Menu></td>
            </tr>
          })}
          {!access.grants.length && <tr><td colSpan={4}>AXO nemá přístup k žádnému webu.</td></tr>}
          </tbody>
        </table>
      </div>}
    {error && <p role="alert">{error}</p>}
    <div className="st-note"><ShieldCheck size={16}/><p>Povolení určuje, na kterých webech může AXO číst obsah. Názvy a adresy otevřených karet může zobrazit i bez něj.</p></div>
    {add && <AddSite access={access} origin={origin} close={() => setAdd(false)}/>}
  </div>
}
