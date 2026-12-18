import { useEffect, useMemo, useRef, useState } from 'react'
import { Accessibility, Camera, Clock3, CalendarDays, FileText, Image, ImagePlus, LayoutGrid, Maximize2, Minimize2, Pause, Play, QrCode, Ruler, Sofa, Sparkles } from 'lucide-react'
import { defOf, defs, dims, Tile, type Def, type Id, type Size } from './widgets'
import { pages } from './data'

const fixedIcons: Partial<Record<Id, typeof Sofa>> = { office: Sofa, clock: Clock3, date: CalendarDays }
const iconOf = (d: Def) => d.icon ?? fixedIcons[d.id]!
const totalStates = defs.reduce((n, d) => n + d.states.length, 0)
const totalSizes = defs.reduce((n, d) => n + d.sizes.length, 0)

export function App() {
  const [view, setView] = useState<'gallery' | 'dashboard'>(() => location.hash === '#dashboard' ? 'dashboard' : 'gallery')
  const [paused, setPaused] = useState(false)
  const [demo, setDemo] = useState(0)
  const reduce = useMemo(() => matchMedia('(prefers-reduced-motion: reduce)'), [])
  const [reduced, setReduced] = useState(reduce.matches)
  const [override, setOverride] = useState(false)
  const [message, say] = useState('')
  const timer = useRef(0)
  // The demo has its own timer, apart from the toast, so a click during it cannot keep it running; pausing keeps the time left.
  const demoTimer = useRef(0)
  const demoEnd = useRef(0)
  const demoLeft = useRef(0)
  useEffect(() => { const f = () => setReduced(reduce.matches); reduce.addEventListener('change', f); return () => reduce.removeEventListener('change', f) }, [reduce])
  useEffect(() => { history.replaceState(null, '', view === 'dashboard' ? '#dashboard' : location.hash === '#dashboard' ? '#' : location.hash) }, [view])
  const act = (label: string) => {
    say('Ukázka akce · ' + label + ' · v galerii se nic nespouští, neodesílá ani neukládá.')
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => say(''), 4200)
  }
  function finishDemo(ms: number) {
    clearTimeout(demoTimer.current)
    demoEnd.current = Date.now() + ms
    demoTimer.current = window.setTimeout(() => { demoEnd.current = 0; demoLeft.current = 0; setDemo(0) }, ms)
  }
  function play() {
    setPaused(false)
    setDemo(0)
    requestAnimationFrame(() => requestAnimationFrame(() => setDemo(n => n + 1)))
    demoLeft.current = 0
    finishDemo(3600)
    clearTimeout(timer.current)
    say('Přehrávám ukázku pohybu všech widgetů. Pohyb běží jen na jejich vlastních ovládacích prvcích.')
    timer.current = window.setTimeout(() => say(''), 3600)
  }
  function togglePause() {
    if (!paused) {
      if (demoEnd.current) { demoLeft.current = Math.max(0, demoEnd.current - Date.now()); demoEnd.current = 0; clearTimeout(demoTimer.current) }
    } else if (demoLeft.current) finishDemo(demoLeft.current)
    setPaused(!paused)
  }
  const motion = reduced && !override ? 'reduced' : paused ? 'paused' : 'on'
  return <div className="app" data-motion={motion} data-demo={demo ? 'on' : undefined}>
    <header className="top">
      <div className="brand">
        <span className="logo">AXO</span><span className="slash" aria-hidden>/</span><h1>Galerie widgetů</h1>
        <span className="badge">O₂ Light</span>
      </div>
      <nav className="seg" aria-label="Zobrazení">
        <button type="button" aria-pressed={view === 'gallery'} onClick={() => setView('gallery')}><Ruler aria-hidden />Velikosti a stavy</button>
        <button type="button" aria-pressed={view === 'dashboard'} onClick={() => setView('dashboard')}><LayoutGrid aria-hidden />Dashboard 1366 × 768</button>
      </nav>
      <div className="controls">
        <button type="button" className="btn primary" onClick={play} disabled={motion === 'reduced'}><Sparkles aria-hidden />Přehrát animace</button>
        <button type="button" className="btn" aria-pressed={paused} onClick={togglePause} disabled={motion === 'reduced'}>
          {paused ? <><Play aria-hidden />Pokračovat</> : <><Pause aria-hidden />Pozastavit animace</>}</button>
      </div>
    </header>
    <p className="sample-note"><b>Ukázková data.</b> Hodnoty pocházejí z analýz veřejných stránek www.o2.cz (HBO Max k Oneplay, Ceníky a dokumenty) z 18. 12. 2026.
      Stavy, které na nich nenastaly, mají ilustrativní hodnoty a jsou tak označené. Galerie nic nespouští, nestahuje ani neukládá a vaše data v AXO nečte ani nemění.</p>
    {reduced && <p className="reduced-note" role="status"><Accessibility aria-hidden />Systém má zapnuté omezení pohybu, animace jsou proto vypnuté.
      <button type="button" className="btn" aria-pressed={override} onClick={() => setOverride(o => !o)}>{override ? 'Znovu omezit pohyb' : 'Přesto zobrazit pohyb'}</button></p>}
    {view === 'gallery' ? <Gallery act={act} /> : <Board act={act} />}
    <output className="toast" aria-live="polite" data-show={!!message}>{message}</output>
  </div>
}

function Gallery({ act }: { act: (l: string) => void }) {
  const groups = ['Pevný widget', 'Modul', 'Quick Tool'] as const
  return <div className="gallery">
    <aside className="side" aria-label="Widgety">
      <p className="count"><b>{defs.length}</b> widgetů · <b>{totalSizes}</b> velikostí · <b>{totalStates}</b> stavů</p>
      {groups.map(g => <div key={g}><h2>{g === 'Pevný widget' ? 'Pevné widgety' : g === 'Modul' ? 'Moduly' : 'Quick Tools'}</h2>
        <ul>{defs.filter(d => d.kind === g).map(d => { const Icon = iconOf(d)
          return <li key={d.id}><a href={'#w-' + d.id}><Icon aria-hidden /><span>{d.name}</span><small>{d.sizes.join(' ')}</small></a></li> })}</ul></div>)}
    </aside>
    <main className="sections">{defs.map(d => <Section key={d.id} def={d} act={act} />)}</main>
  </div>
}

function Section({ def, act }: { def: Def; act: (l: string) => void }) {
  const [state, setState] = useState(def.states[0].key)
  const [all, setAll] = useState(false)
  const current = def.states.find(s => s.key === state)!
  const Icon = iconOf(def)
  const sizes = (key: string) => <div className="sizes">{def.sizes.map(size => <Figure key={size} id={def.id} size={size} state={key} act={act} />)}</div>
  return <section id={'w-' + def.id} className="wsec" aria-labelledby={'t-' + def.id}>
    <div className="wsec-head">
      <div className="wsec-title"><span className="wsec-icon"><Icon aria-hidden /></span>
        <div><p className="kind">{def.kind} · {def.sizes.join(', ')}</p><h2 id={'t-' + def.id}>{def.name}</h2></div></div>
      {def.states.length > 1 && <div className="seg small" role="group" aria-label={'Zobrazení stavů · ' + def.name}>
        <button type="button" aria-pressed={!all} onClick={() => setAll(false)}>Jeden stav</button>
        <button type="button" aria-pressed={all} onClick={() => setAll(true)}>Všechny stavy · {def.states.length}</button></div>}
    </div>
    <p className="wsec-note">{def.note}</p>
    <p className="wsec-motion"><Sparkles aria-hidden /><span><b>Pohyb</b> · {def.motion}</span></p>
    {all ? def.states.map(s => <div className="state-row" key={s.key}>
      <h3>{s.label}<span>{s.hint}</span>{s.sample && <em className="badge sample">Ilustrativní hodnoty</em>}</h3>{sizes(s.key)}</div>)
      : <>
        {def.states.length > 1 && <div className="chips" role="radiogroup" aria-label={'Stav · ' + def.name}>{def.states.map(s =>
          <button type="button" role="radio" key={s.key} aria-checked={s.key === state} onClick={() => setState(s.key)}>{s.label}</button>)}</div>}
        <p className="state-hint">{current.hint}{current.sample && <em className="badge sample">Ilustrativní hodnoty</em>}</p>
        {sizes(state)}
      </>}
  </section>
}

function Figure({ id, size, state, act }: { id: Id; size: Size; state: string; act: (l: string) => void }) {
  const [w, h, cells] = dims[size]
  return <figure className="fig"><figcaption><b>{size}</b><span>{cells} · {w} × {h} px</span></figcaption>
    <Tile key={id + size + state} id={id} size={size} state={state} act={act} /></figure>
}

/* ---------- Dashboard 1366 × 768 ---------- */
type Placed = { id: Id; cell: number; size: Size }
const layout: Placed[] = [
  { id: 'office', cell: 0, size: 'M' }, { id: 'inspector', cell: 2, size: 'M' }, { id: 'clock', cell: 4, size: 'XS' }, { id: 'date', cell: 5, size: 'XS' },
  { id: 'xray', cell: 10, size: 'S' }, { id: 'preflight', cell: 12, size: 'M' }, { id: 'screenshot', cell: 14, size: 'S' }, { id: 'pdf', cell: 16, size: 'S' },
  { id: 'converter', cell: 20, size: 'S' }, { id: 'editor', cell: 22, size: 'XS' }, { id: 'qr', cell: 23, size: 'XS' },
]
const scenarios = {
  first: { label: 'První otevření', url: '', states: { office: 'auto', clock: 'live', date: 'live', inspector: 'first', preflight: 'first', xray: 'none', screenshot: 'none', pdf: 'none', converter: 'idle', editor: 'idle', qr: 'none' } },
  page: { label: 'Práce se stránkou', url: pages.hbo.url, states: { office: 'auto', clock: 'live', date: 'live', inspector: 'done', preflight: 'warning', xray: 'ready', screenshot: 'last', pdf: 'before', converter: 'idle', editor: 'shot', qr: 'url' } },
  edit: { label: 'Úpravy rozložení', url: pages.hbo.url, states: { office: 'edit', clock: 'live', date: 'edit', inspector: 'done', preflight: 'warning', xray: 'ready', screenshot: 'live', pdf: 'before', converter: 'idle', editor: 'idle', qr: 'url' } },
} as const

function Board({ act }: { act: (l: string) => void }) {
  const [scenario, setScenario] = useState<keyof typeof scenarios>('page')
  const [fit, setFit] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const measure = () => setScale(fit ? Math.min(1, (el.clientWidth - 2) / 1366) : 1)
    measure()
    const o = new ResizeObserver(measure)
    o.observe(el)
    return () => o.disconnect()
  }, [fit])
  const s = scenarios[scenario]
  const night = new Date().getHours() < 6 || new Date().getHours() >= 18
  return <div className="board">
    <div className="board-bar">
      <div className="seg" role="group" aria-label="Scénář">{(Object.keys(scenarios) as (keyof typeof scenarios)[]).map(k =>
        <button type="button" key={k} aria-pressed={k === scenario} onClick={() => setScenario(k)}>{scenarios[k].label}</button>)}</div>
      <p className="muted">Výchozí sestava 6 × 4 podle #105 · mezery 16 px · {fit ? `zmenšeno na ${Math.round(scale * 100)} %` : 'skutečné měřítko 1 : 1'}</p>
      <button type="button" className="btn" aria-pressed={fit} onClick={() => setFit(f => !f)}>{fit ? <><Maximize2 aria-hidden />Skutečné měřítko</> : <><Minimize2 aria-hidden />Přizpůsobit oknu</>}</button>
    </div>
    <div className="board-scroll" ref={box}>
      <div className="board-size" style={{ width: 1366 * scale, height: 768 * scale }}>
        <div className="screen" style={{ transform: `scale(${scale})` }} data-edit={scenario === 'edit'} aria-label="Dashboard při 1366 × 768">
          <div className="mock-head" aria-hidden>
            <span className="logo">AXO</span>
            <span className="mock-nav"><b>Dashboard</b><span>Inspector</span><span>Preflight</span><span>X-Ray</span><span>Workspace</span></span>
            <span className="mock-url">{s.url ? <><span className="tech">{s.url.replace('https://', '')}</span><i className="ok" />Přístup povolen</> : 'Vyberte stránku nebo zadejte URL'}</span>
            <span className="mock-clock"><b>{new Date().toTimeString().slice(0, 5)}</b><small>{new Date().toLocaleDateString('cs-CZ', { weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric' })}</small></span>
          </div>
          {layout.map(t => { const [w, h] = dims[t.size]
            const state = s.states[t.id] === 'auto' ? (night ? 'night' : 'day') : s.states[t.id]
            return <div key={t.id} className="placed" style={{ left: 40 + (t.cell % 6) * 217, top: 84 + Math.floor(t.cell / 6) * 140, width: w, height: h }}>
              <Tile id={t.id} size={t.size} state={state} act={act} key={t.id + state} />
              {scenario === 'edit' && !['office', 'clock', 'date'].includes(t.id) && <span className="grip" aria-hidden>⋮⋮</span>}
            </div> })}
          <div className="mock-dock" aria-label="Quick Tools dock (pro kontext)">
            {scenario === 'edit' ? <><span>Přidat widget</span><span>Zrušit</span><b>Uložit změny</b></>
              : [Image, Camera, ImagePlus, QrCode, FileText].map((I, i) => <i key={i}><I aria-hidden /></i>)}
          </div>
        </div>
      </div>
    </div>
    <p className="muted board-foot">Záhlaví a dock jsou jen pro kontext a nereagují. Widgety se ovládají stejně jako v galerii. {defOf('office').name}, {defOf('clock').name} a {defOf('date').name} se řídí časem tohoto počítače.</p>
  </div>
}
