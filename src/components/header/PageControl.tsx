import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { AppWindow, Ban, ChevronDown, CircleX, CornerDownLeft, ExternalLink, Globe, Info, LoaderCircle, Search,
  Shield, ShieldCheck, ShieldX, Unplug, type LucideIcon } from 'lucide-react'
import { patternCovers, webOrigin } from '../../../extension/protocol.js'
import { nativeApp, type BridgeStatus, type BrowserTab, type PageSelection } from '../../core/bridge/bridge'
import type { SiteAccess } from '../../core/bridge/siteAccess'
import type { SiteAction } from '../../core/bridge/useSiteAction'
import { pageAddress } from '../../core/data/identity'
import { linkTo } from '../../app/routes'

export type IndexStatus = `${'index' | 'noindex'}/${'follow' | 'nofollow'}` | 'Neznámý stav'

type State = 'none' | 'off' | 'update' | 'closed' | 'blocked' | 'loading' | 'perm' | 'asking' | 'denied' | 'ready'
type Act = { label: string; run: () => void; primary?: boolean; href?: string }
type Info = { chip?: [tone: string, icon: LucideIcon, label: string]; title: string; text: ReactNode; acts: Act[] }

export interface PageControlProps {
  url: string
  tabs: BrowserTab[]
  /** The tab chosen in AXO, also while Chrome no longer lists it. */
  subjectTab?: number
  selectedTab?: BrowserTab
  indexStatus: IndexStatus
  site: SiteAction
  access: SiteAccess
  connection: BridgeStatus
  reading: boolean
  onSelectPage: (source: PageSelection) => void
}

/** Public tab addresses carry no query or fragment; only those are shown, also in titles and tooltips. */
const shown = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '')
const isWeb = (url: string) => /^https?:\/\//i.test(url)

function parseAddress(value: string) {
  const text = value.trim()
  if (!text || /\s/.test(text)) return undefined
  const explicit = /^[a-z][a-z\d+.-]*:\/\//i.test(text)
  try {
    const candidate = new URL(explicit ? text : `https://${text}`)
    if (!['https:', 'http:'].includes(candidate.protocol) || candidate.username || candidate.password) return undefined
    if (!explicit && !candidate.hostname.includes('.') && candidate.hostname !== 'localhost') return undefined
    return candidate.href
  } catch {
    return undefined
  }
}

/** Keeps the host and the end of a long address, where similar pages differ. */
function middle(url: string, max: number) {
  if (url.length <= max) return url
  const host = url.split('/')[0]
  const keep = Math.max(8, max - host.length - 3)
  return host + '/…' + url.slice(-keep)
}

/** The part of the address that differs from another open tab with the same title. */
function Address({ tab, tabs, max }: { tab: { id?: number; title: string; url: string }; tabs: BrowserTab[]; max?: number }) {
  const text = shown(tab.url)
  const twin = tabs.find(t => t.id !== tab.id && t.title && t.title === tab.title && shown(t.url) !== text)
  if (!twin) return <>{max ? middle(text, max) : text}</>
  const other = shown(twin.url)
  let i = 0
  while (i < text.length && i < other.length && text[i] === other[i]) i++
  let j = 0
  while (j < text.length - i && j < other.length - i && text[text.length - 1 - j] === other[other.length - 1 - j]) j++
  while (i > 0 && !'/?&='.includes(text[i - 1])) i--
  return <>{text.slice(0, i)}<mark>{text.slice(i, text.length - j)}</mark>{text.slice(text.length - j)}</>
}

function useDelayed(value: boolean, ms: number) {
  const [late, setLate] = useState(false)
  useEffect(() => {
    if (!value) { setLate(false); return }
    const timer = window.setTimeout(() => setLate(true), ms)
    return () => window.clearTimeout(timer)
  }, [value, ms])
  return value && late
}

export function PageControl(props: PageControlProps) {
  const { url, tabs, subjectTab, selectedTab, indexStatus, site, access, connection, reading, onSelectPage } = props
  const [open, setOpen] = useState<'picker' | 'info' | 'index' | null>(null)
  const [windowId, setWindowId] = useState<number>()
  const known = useRef(new Map<number, { title: string; url: string }>())
  for (const t of tabs) known.current.set(t.id, { title: t.title, url: t.url })
  useEffect(() => {
    if (nativeApp) chrome.windows?.getCurrent().then(w => setWindowId(w.id)).catch(() => {})
  }, [])

  const off = useDelayed(connection.label !== 'Connected', 1200)
  const remembered = subjectTab !== undefined && !selectedTab ? known.current.get(subjectTab) : undefined
  // Only the selection sent to the Bridge needs the exact manual URL.
  const manual = !selectedTab && !remembered && url ? pageAddress(url) : undefined
  const page = selectedTab ? { id: selectedTab.id, title: selectedTab.title || shown(selectedTab.url), url: selectedTab.url }
    : remembered ? { id: subjectTab, title: remembered.title || shown(remembered.url), url: remembered.url }
    : manual ? { id: undefined, title: manual.host, url: manual.href } : undefined
  const origin = page && webOrigin(page.url)

  const state: State = !page ? 'none'
    : off ? (connection.label === 'Update required' ? 'update' : 'off')
    : remembered ? 'closed'
    : !isWeb(page.url) ? 'blocked'
    : reading ? 'loading'
    : site.allowed || !site.managed ? 'ready'
    : site.status === 'asking' ? 'asking'
    : site.status === 'denied' ? 'denied' : 'perm'

  // A new page in the control flashes once, also when the same tab moves to another address.
  const [flash, setFlash] = useState(false)
  const last = useRef(page?.url)
  useEffect(() => {
    if (!page?.url || last.current === page.url) return
    const first = last.current === undefined
    last.current = page.url
    if (first) return
    setFlash(true)
    const timer = window.setTimeout(() => setFlash(false), 1600)
    return () => window.clearTimeout(timer)
  }, [page?.url])

  // A typed address keeps the existing reading path (#132): a temporary background tab that AXO closes again,
  // so the query and fragment never reach a lasting tab or the result.
  function openAddress(href: string) {
    setOpen(null)
    onSelectPage({ kind: 'url', url: href })
  }
  const pick = () => setOpen('picker')
  const grant = access.grants.find(g => page && patternCovers(g.pattern, page.url))
  const host = origin ? new URL(origin).host : ''
  const infos: Record<State, Info> = {
    none: { title: 'Není vybraná stránka', text: 'Vyberte otevřenou kartu nebo zadejte adresu. Inspector, Preflight a X-Ray pak pracují s touto stránkou.',
      acts: [{ label: 'Vybrat stránku', run: pick, primary: true }] },
    off: { chip: ['warn', Unplug, 'AXO odpojeno'], title: 'AXO se nemůže spojit s prohlížečem',
      text: 'Rozšíření neodpovídá, typicky po aktualizaci nebo uspání prohlížeče. Výběr stránky ani uložené výsledky se neztratí.',
      acts: [{ label: 'Znovu připojit', run: () => location.reload(), primary: true }] },
    update: { chip: ['warn', Unplug, 'Aktualizujte AXO'], title: 'Rozšíření AXO potřebuje aktualizaci',
      text: 'Tato verze aplikace vyžaduje novější rozšíření. Aktualizujte AXO v Chromu a aplikaci načtěte znovu.',
      acts: [{ label: 'Načíst znovu', run: () => location.reload(), primary: true }] },
    closed: { chip: ['warn', CircleX, 'Karta zavřena'], title: 'Karta se stránkou je zavřená',
      text: 'Poslední výsledky zůstávají v AXO. Pro novou analýzu stránku znovu otevřete, nebo vyberte jinou.',
      acts: [{ label: 'Znovu otevřít', run: () => page && void openAddress(page.url), primary: true }, { label: 'Vybrat jinou', run: pick }] },
    blocked: { chip: ['mut', Ban, 'Nelze analyzovat'], title: 'Tuto stránku AXO neanalyzuje',
      text: 'Interní stránky prohlížeče (nová karta, nastavení) Chrome rozšířením nezpřístupní.',
      acts: [{ label: 'Vybrat jinou stránku', run: pick, primary: true }] },
    loading: { chip: ['mut', LoaderCircle, 'Načítání…'], title: 'Stránka se načítá',
      text: 'AXO počká, až se stránka v kartě načte. Teprve potom ověří indexaci.', acts: [] },
    perm: { chip: ['need', Shield, 'Povolit přístup'], title: 'AXO potřebuje přístup k webu',
      text: <>Aby mohl AXO stránku číst, musíte mu v Chromu povolit přístup k <b>{host}</b>. Platí pro všechny stránky tohoto webu. AXO na stránce nic nemění ani neodesílá.</>,
      acts: [{ label: 'Povolit přístup', run: () => { setOpen(null); void site.ask() }, primary: true }, { label: 'Vybrat jinou stránku', run: pick }] },
    asking: { chip: ['mut', LoaderCircle, 'Čekám na souhlas…'], title: 'Čekám na váš souhlas',
      text: <>Potvrďte přístup k <b>{host}</b> v okně, které AXO otevřelo.</>, acts: [] },
    denied: { chip: ['err', ShieldX, 'Přístup zamítnut'], title: 'Přístup k webu je zamítnutý',
      text: <>Přístup k <b>{host}</b> nebyl povolen. Bez něj nejde stránku analyzovat. Můžete o přístup požádat znovu, nebo ho spravovat v Nastavení.</>,
      acts: [{ label: 'Požádat znovu', run: () => { setOpen(null); void site.ask() }, primary: true },
        { label: 'Nastavení', run: () => setOpen(null), href: linkTo('/settings') }] },
    ready: { chip: ['ok', ShieldCheck, 'Přístup povolen'], title: 'AXO může číst tuto stránku',
      text: site.managed ? <>Přístup platí pro celý web <b>{host}</b>. Odebrat ho můžete kdykoli.</> : 'Toto rozšíření má přístup ke všem webům.',
      acts: grant ? [{ label: 'Odebrat přístup', run: () => { setOpen(null); access.revoke(grant.pattern) } }] : [] },
  }
  const info = infos[state]
  const needsAccess = state === 'perm' || state === 'asking' || state === 'denied'

  const trigger = useRef<HTMLButtonElement>(null)
  const [max, setMax] = useState(58)
  useLayoutEffect(() => {
    const el = trigger.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => setMax(Math.max(18, Math.floor((el.clientWidth - 90) / 7))))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const Lead = state === 'loading' || state === 'asking' ? LoaderCircle : state === 'closed' || state === 'blocked' ? AppWindow
    : state === 'off' || state === 'update' ? Unplug : Globe
  const leadTone = state === 'off' || state === 'update' ? 'warn' : state === 'closed' || state === 'blocked' || state === 'loading' ? 'mut' : ''
  const Chip = info.chip?.[1]
  return <>
    <div className={`page-control ${state}${flash ? ' flash' : ''}`} data-page-state={state}
      data-bridge-version={connection.label === 'Connected' ? connection.version : undefined}>
      <button ref={trigger} type="button" className="url-trigger" title={page?.url}
        aria-haspopup="dialog" aria-expanded={open === 'picker'} onClick={() => setOpen(open === 'picker' ? null : 'picker')}
        aria-label={page ? `Vybraná stránka: ${page.title}, ${shown(page.url)}. Změnit` : 'Vyberte stránku'}>
        <span className={`page-lead ${leadTone}`} aria-hidden="true"><Lead size={16} className={Lead === LoaderCircle ? 'spin' : undefined} /></span>
        <span className="page-text">
          <span className="page-title">{page ? page.title : 'Vyberte stránku'}</span>
          <span className="page-url">{page ? <Address tab={page} tabs={tabs} max={max} /> : 'Otevřená karta nebo adresa'}</span>
        </span>
        <ChevronDown size={18} className="page-chevron" aria-hidden="true" />
      </button>
      {info.chip && Chip && <div className="site-status" data-status={state === 'ready' ? 'allowed' : state}
        {...(needsAccess && origin ? { 'data-site-access': origin } : {})}>
        <button type="button" className={`access-chip ${info.chip[0]}`} aria-haspopup="dialog" aria-expanded={open === 'info'}
          data-tip={info.chip[2]} data-tip-note={state === 'perm' ? 'Kliknutím zobrazíte, k čemu AXO přístup potřebuje' : 'Podrobnosti a další krok'}
          onClick={() => setOpen(open === 'info' ? null : 'info')}>
          <Chip size={17} className={Chip === LoaderCircle ? 'spin' : undefined} aria-hidden="true" />
          <span className="chip-label">{info.chip[2]}</span>
        </button>
      </div>}
      {open === 'picker' && <Picker {...{ tabs, windowId, subjectTab: page?.id, access, onClose: () => setOpen(null), onOpen: openAddress,
        onPick: (id: number) => { setOpen(null); onSelectPage({ kind: 'tab', tabId: id }) } }} restore={() => trigger.current?.focus()} />}
      {open === 'info' && <Popover className="page-info" label={info.title} onClose={() => setOpen(null)}
        restore={() => trigger.current?.parentElement?.querySelector<HTMLElement>('.access-chip')?.focus()}>
        <h4>{Chip && <Chip size={18} className={Chip === LoaderCircle ? 'spin' : undefined} aria-hidden="true" />}{info.title}</h4>
        {page && <p className="page-info-url">{shown(page.url)}</p>}
        <p>{info.text}</p>
        {info.acts.length > 0 && <div className="page-info-actions">{info.acts.map(a => a.href
          ? <a key={a.label} className={`ui-button ${a.primary ? 'ui-button-primary' : 'ui-button-secondary'} ui-button-sm`} href={a.href} onClick={a.run}>{a.label}</a>
          : <button key={a.label} type="button" className={`ui-button ${a.primary ? 'ui-button-primary' : 'ui-button-secondary'} ui-button-sm`} onClick={a.run}>{a.label}</button>)}</div>}
      </Popover>}
    </div>
    {page && state === 'ready' && <IndexChip status={indexStatus} open={open === 'index'} toggle={() => setOpen(open === 'index' ? null : 'index')}
      close={() => setOpen(null)} inspector={linkTo('/inspector') + (page.id !== undefined ? '?tab=' + page.id : '')} />}
  </>
}

/** Closes on Escape and on a click outside; returns focus to the control that opened it. */
function Popover({ className, label, onClose, restore, children }: { className: string; label: string; onClose: () => void; restore: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    box.current?.querySelector<HTMLElement>('button, a')?.focus({ preventScroll: true })
    function outside(event: PointerEvent) {
      const control = box.current?.parentElement
      if (control && !control.contains(event.target as Node)) onClose()
    }
    function key(event: globalThis.KeyboardEvent) {
      if (event.key === 'Escape') { onClose(); restore() }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', key) }
  }, [])
  return <div ref={box} className={`header-pop ${className}`} role="dialog" aria-label={label}>{children}</div>
}

function IndexChip({ status, open, toggle, close, inspector }: { status: IndexStatus; open: boolean; toggle: () => void; close: () => void; inspector: string }) {
  const tone = status.startsWith('index/') ? 'ok' : status.startsWith('noindex/') ? 'no' : 'unk'
  const label = tone === 'ok' ? 'Indexovatelná' : tone === 'no' ? 'Noindex' : 'Neznámá'
  const ref = useRef<HTMLButtonElement>(null)
  return <div className="index-control">
    <button ref={ref} type="button" className="index-chip" aria-haspopup="dialog" aria-expanded={open} onClick={toggle}
      aria-label={'Indexace: ' + label} data-tip={'Indexace: ' + label.toLowerCase()} data-tip-note="Pro vyhledávače · nesouvisí s přístupem AXO">
      <span className="index-dot" data-index-status={status} title={status} />
      <span className="chip-label"><span className="index-key">Indexace: </span>{label}</span>
    </button>
    {open && <Popover className="index-info" label="Indexace" onClose={close} restore={() => ref.current?.focus()}>
      <h4><span className="index-dot" data-index-status={status} />{tone === 'ok' ? 'Stránka je indexovatelná' : tone === 'no' ? 'Stránka má noindex' : 'Indexaci zatím neznáme'}</h4>
      <p>{tone === 'ok' ? 'Vyhledávače smí stránku zařadit do výsledků. Nijak to nesouvisí s přístupem AXO.'
        : tone === 'no' ? 'Meta robots nebo hlavička X-Robots-Tag vyhledávačům zakazuje stránku zařadit. Pokud to není záměr, Preflight to označí.'
        : 'AXO pozná indexaci, až stránku přečte. Spusťte analýzu v Inspectoru.'}</p>
      <div className="page-info-actions"><a className="ui-button ui-button-secondary ui-button-sm" href={inspector} onClick={close}>Detail v Inspectoru</a></div>
    </Popover>}
  </div>
}

type Row = { kind: 'url'; href: string } | { kind: 'tab'; tab: BrowserTab } | { kind: 'head'; label: string } | { kind: 'hint' }

function Picker({ tabs, windowId, subjectTab, access, onClose, onOpen, onPick, restore }: {
  tabs: BrowserTab[]; windowId?: number; subjectTab?: number; access: SiteAccess
  onClose: () => void; onOpen: (href: string) => void; onPick: (id: number) => void; restore: () => void
}) {
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const [error, setError] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    input.current?.focus({ preventScroll: true })
    function outside(event: PointerEvent) {
      const control = box.current?.parentElement
      if (control && !control.contains(event.target as Node)) onClose()
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [])
  const rows = useMemo<Row[]>(() => {
    const href = parseAddress(query)
    if (href) return [{ kind: 'url', href }]
    const q = query.trim().toLowerCase()
    const matching = tabs.filter(t => !q || (t.title + ' ' + t.url).toLowerCase().includes(q))
    const list: Row[] = []
    if (q.length > 2 && !matching.length) list.push({ kind: 'hint' })
    const groups = windowId === undefined || !tabs.some(t => t.windowId !== undefined)
      ? [['Otevřené karty', matching]] as const
      : [['Toto okno', matching.filter(t => t.windowId === windowId)], ['Jiná okna', matching.filter(t => t.windowId !== windowId)]] as const
    for (const [label, group] of groups) {
      if (!group.length) continue
      list.push({ kind: 'head', label })
      for (const tab of group) list.push({ kind: 'tab', tab })
    }
    return list
  }, [query, tabs, windowId])
  const choices = rows.filter(r => r.kind === 'url' || r.kind === 'tab')
  const current = Math.min(active, Math.max(0, choices.length - 1))

  function choose(row: Row | undefined) {
    if (row?.kind === 'url') onOpen(row.href)
    else if (row?.kind === 'tab' && isWeb(row.tab.url)) onPick(row.tab.id)
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    // The field may also be filled without typing; read its value as it is now.
    const href = parseAddress(input.current?.value ?? '')
    if (href) return onOpen(href)
    if ((input.current?.value ?? '') !== query) return setError('Zadejte platnou adresu HTTP nebo HTTPS.')
    if (choices[current]) return choose(choices[current])
    setError('Zadejte platnou adresu HTTP nebo HTTPS.')
  }
  function keys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') { event.preventDefault(); onClose(); restore() }
    if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && choices.length) {
      event.preventDefault()
      setActive((current + (event.key === 'ArrowDown' ? 1 : -1) + choices.length) % choices.length)
    }
  }
  useEffect(() => { box.current?.querySelector('.picker-row.active')?.scrollIntoView({ block: 'nearest' }) }, [current])

  let index = -1
  return <dialog ref={box} open className="url-dialog header-pop" aria-labelledby="url-picker-title">
    <h2 id="url-picker-title" className="sr-only">Výběr stránky</h2>
    <form onSubmit={submit}>
      <label className="picker-input">
        <Search size={18} aria-hidden="true" />
        <input id="manual-url" ref={input} type="text" inputMode="url" spellCheck={false} autoComplete="off"
          placeholder="Hledat v kartách nebo vložit adresu" aria-label="Hledat v otevřených kartách nebo vložit adresu"
          role="combobox" aria-expanded="true" aria-controls="picker-list" aria-invalid={Boolean(error)}
          aria-activedescendant={choices.length ? 'picker-row-' + current : undefined}
          value={query} onKeyDown={keys} onChange={e => { setQuery(e.target.value); setActive(0); setError('') }} />
      </label>
      {error && <p className="picker-error" role="alert">{error}</p>}
    </form>
    <div className="picker-list" id="picker-list" role="listbox" aria-label="Otevřené karty">
      {rows.map((row, i) => {
        if (row.kind === 'head') return <div key={'h' + i} className="picker-head" role="presentation">{row.label}</div>
        if (row.kind === 'hint') return <div key="hint" className="picker-row" aria-disabled="true" role="presentation">
          <span className="picker-fav na"><Info size={16} aria-hidden="true" /></span>
          <span className="picker-main"><span className="picker-title">Žádná karta neodpovídá</span>
            <span className="picker-sub plain">Pro otevření zadejte celou adresu, např. www.o2.cz/osobni</span></span></div>
        index++
        const at = index
        const selected = at === current
        if (row.kind === 'url') return <button key="url" id={'picker-row-' + at} type="button" role="option" aria-selected={selected}
          className={`picker-row${selected ? ' active' : ''}`} onMouseEnter={() => setActive(at)} onClick={() => choose(row)}>
          <span className="picker-fav"><ExternalLink size={16} aria-hidden="true" /></span>
          <span className="picker-main"><span className="picker-title">Otevřít adresu</span>
            <span className="picker-sub">{shown(pageAddress(row.href)?.href ?? '')}</span></span>
          <span className="picker-access"><CornerDownLeft size={14} aria-hidden="true" />Enter</span>
        </button>
        const { tab } = row
        const web = isWeb(tab.url)
        const allowed = web && (!access.managed || access.grants.some(g => patternCovers(g.pattern, tab.url)))
        const external = web && windowId !== undefined && tab.windowId !== windowId
        return <button key={tab.id} id={'picker-row-' + at} type="button" role="option" aria-selected={selected} aria-disabled={!web}
          className={`picker-row${selected ? ' active' : ''}`} onMouseEnter={() => setActive(at)} onClick={() => choose(row)}>
          <span className={`picker-fav${!web ? ' na' : external ? ' ext' : ''}`}>{web ? <Globe size={16} aria-hidden="true" /> : <AppWindow size={16} aria-hidden="true" />}</span>
          <span className="picker-main">
            <span className="picker-title"><span>{tab.title || shown(tab.url)}</span>{tab.id === subjectTab && <span className="picker-current">✓<span className="sr-only"> vybráno</span></span>}</span>
            <span className="picker-sub"><Address tab={tab} tabs={tabs} /></span>
          </span>
          <span className="picker-access">{!web ? <><Ban size={15} aria-hidden="true" />Nelze analyzovat</>
            : allowed ? <><ShieldCheck size={15} className="ok" aria-hidden="true" />Přístup</>
            : <><Shield size={15} aria-hidden="true" />Bez přístupu</>}</span>
        </button>
      })}
      {!rows.length && <p className="picker-empty">{tabs.length ? 'Nic nenalezeno.' : 'Žádné otevřené karty. Zadejte adresu.'}</p>}
    </div>
    <div className="picker-foot" aria-hidden="true"><span><kbd>↑↓</kbd> výběr</span><span><kbd>Enter</kbd> potvrdit</span><span><kbd>Esc</kbd> zavřít</span></div>
  </dialog>
}
