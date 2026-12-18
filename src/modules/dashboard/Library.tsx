import { useState } from 'react'
import { Check, Info, X } from 'lucide-react'
import { catalog, choices, ids, placement, sizes, type Id, type Size, type Tile } from './layout'
import { icons } from './Card'

const examples: Record<Id, [string, string]> = {
  inspector: ['Prozkoumejte obsah stránky', 'Spustit analýzu'],
  preflight: ['Kontrola stránky před publikací', 'Spustit kontrolu'],
  xray: ['Inspekce prvků na stránce', 'Otevřít X-Ray'],
  pdf: ['Vyhledat dokumenty na stránce', 'Najít PDF'],
  converter: ['Přetáhněte obrázky sem', 'Vybrat obrázky'],
  editor: ['Přetáhněte sem obrázek', 'Vybrat obrázek'],
  screenshot: ['Vyberte stránku v záhlaví', 'Vybrat stránku'],
  qr: ['Vlastní URL nebo text', 'Otevřít generátor'],
}

export function Library({
  layout,
  target,
  preferred,
  close,
  apply,
}: {
  layout: Tile[]
  target?: Tile
  preferred?: number
  close: () => void
  apply: (tile: Tile) => void
}) {
  const added = (id: Id) => layout.some((t) => t.id === id)
  const [id, select] = useState(target?.id ?? ids.find((i) => !added(i)) ?? ids[0])
  const [choice, choose] = useState<Size>()
  const Icon = icons[id]
  const available = (s: Size) => placement(layout, id, s, preferred)
  const size =
    choice ??
    target?.size ??
    layout.find((t) => t.id === id)?.size ??
    (available('S') ? 'S' : choices(id).find(available))
  const selected = size && available(size)
  const disabled = !target && added(id)
  const missing = choices(id).find((s) => !available(s))
  return (
    <>
      <header>
        <div>
          <h2>{target ? 'Změnit velikost widgetu' : 'Knihovna widgetů'}</h2>
          <p>
            {target
              ? catalog[id][0] + ' · aktuální velikost ' + target.size + ' (' + sizes[target.size].join(' × ') + ')'
              : 'Vyberte widget a velikost pro volné místo na Dashboardu.'}
          </p>
        </div>
        <button aria-label="Zavřít" onClick={close}>
          <X />
        </button>
      </header>
      <div className="db-library">
        {!target && (
          <aside>
            {ids.map((item, i) => (
              <div key={item}>
                {(i === 0 || i === 3) && <h3>{i ? 'Quick Tools' : 'Moduly'}</h3>}
                <button
                  aria-pressed={id === item}
                  onClick={() => {
                    select(item)
                    choose(undefined)
                  }}
                >
                  {catalog[item][0]}
                  {added(item) && <small>Přidáno</small>}
                </button>
              </div>
            ))}
          </aside>
        )}
        <div className="db-options">
          {!target && (
            <>
              <div>
                <b>{catalog[id][0]}</b>
                <p>{catalog[id][1]}</p>
              </div>
              <div className="db-preview">
                <div data-size={size}>
                  <b>
                    <Icon />
                    {catalog[id][0]}
                  </b>
                  <div>
                    {examples[id][0]}
                    <span>{examples[id][1]}</span>
                  </div>
                </div>
              </div>
              <b>Velikost widgetu</b>
            </>
          )}
          <div className="db-sizes">
            {choices(id).map((s) => {
              const [w, h] = sizes[s]
              const current = target?.size === s
              const possible = !!available(s)
              return (
                <button
                  key={s}
                  aria-pressed={s === size}
                  disabled={!possible || current || disabled}
                  onClick={() => {
                    if (target) apply(available(s)!)
                    else choose(s)
                  }}
                >
                  {target && <i style={{ width: w * 13, height: h * 10 }} />}
                  <div>
                    {s} ({w} × {h})
                    <p>
                      {[0, 201, 417, 634][w]} × {h * 140 - 16} px
                    </p>
                  </div>
                  {target ? (
                    <small>{current ? 'Aktuální' : possible ? 'Dostupné' : 'Nedostupné'}</small>
                  ) : !possible ? (
                    <small>
                      Vyžaduje volné místo {w} × {h}
                    </small>
                  ) : (
                    size === s && <Check />
                  )}
                </button>
              )
            })}
          </div>
          {target && missing && (
            <p className="db-line">
              <Info />
              Pro velikost {missing} potřebujete volné místo {sizes[missing].join(' × ')}. Zmenšete nebo odeberte jiný
              widget.
            </p>
          )}
          {disabled && <p>Widget už je na Dashboardu. Velikost změníte v jeho nabídce při úpravách.</p>}
        </div>
      </div>
      <footer>
        <button onClick={close}>{target ? 'Zpět k úpravám' : 'Zrušit'}</button>
        {!target && (
          <button className="db-primary" disabled={disabled || !selected} onClick={() => selected && apply(selected)}>
            Přidat widget
          </button>
        )}
      </footer>
    </>
  )
}
