import { useState } from 'react'
import { archive, importArchive, planTransfer, type Choice, type Plan } from '../../core/data/transfer'
import { nativeApp } from '../../core/bridge/bridge'

export function Transfer() {
  const [plan, setPlan] = useState<Plan>()
  const [choices, setChoices] = useState<Choice[]>([])
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [index, setIndex] = useState(0)
  async function run(task: () => Promise<void>) {
    setBusy(true)
    setMessage('')
    try { await task() } catch (error) { setMessage(String(error)) } finally { setBusy(false) }
  }
  const diff = plan?.differences[index]
  const resolved = plan?.differences.every((_, i) => choices[i])
  let kept = plan?.snapshot.tables.pages.length ?? 0
  let excluded = 0
  if (plan && resolved) {
    for (const [i, difference] of plan.differences.entries()) {
      if (difference.sitemap) continue
      if (difference[choices[i]] === undefined) {
        excluded++
        if (difference.core !== undefined) kept--
      } else if (difference.core === undefined) kept++
    }
  }
  return <main className="mx-auto max-w-3xl space-y-4 p-6">
    <h1 className="text-xl font-semibold">Přenos dat AXO</h1>
    <p>{nativeApp ? 'Vyberte vlastní ověřený export. Použijte čistý cílový profil a zavřete ostatní karty AXO.' :
      'Pracujte v záložní kopii ukončeného profilu. Původní profil ponechte uzavřený. V kopii zavřete ostatní karty AXO a ponechte je zavřené až do dokončení exportu.'}</p>
    <p>Ze starších sběrů zůstanou dostupné bezpečné adresy. Pro hledání textu a kontrolu stránky spusťte nový sběr.</p>
    <fieldset disabled={busy} className="space-y-3">
      {nativeApp ? <label>Importovat místní soubor <input type="file" accept=".json" onChange={event => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (file) void run(async () => setMessage('Přenos ověřen. ' + await importArchive(await file.text())))
      }} /></label> : <>
        <button onClick={() => void run(async () => {
          setPlan(await planTransfer()); setChoices([]); setIndex(0)
        })}>Porovnat indexy</button>
        {plan && <><p>Rozdíly v indexu a stavu sitemap: {plan.differences.length}</p>
          {plan.omitted > 0 && <p role="status">Záznamy vynechané kvůli nepovolené adrese · {plan.omitted}. Zdrojový profil zůstává zachovaný.</p>}
          {diff && <section>
            <p>Výchozí volbu pro všechny rozdíly můžete před exportem jednotlivě změnit.</p>
            <button onClick={() => setChoices(plan.differences.map(() => 'legacy'))}>Vše podle 0.1</button>{' '}
            <button onClick={() => setChoices(plan.differences.map(() => 'core'))}>Vše podle 0.2</button>
            <p>{index + 1} / {plan.differences.length} · {diff.key}</p>
            {(['legacy', 'core'] as const).map(side => <label key={side} className="block p-2">
              <input type="radio" name="choice" checked={choices[index] === side} onChange={() => {
                const next = choices.slice(); next[index] = side; setChoices(next)
              }} /> {side === 'legacy' ? 'AXO 0.1' : 'AXO 0.2'}
              <pre className="max-h-40 overflow-auto whitespace-pre-wrap">{JSON.stringify(diff[side], null, 2) ?? 'Záznam chybí – ponechat smazaný'}</pre>
            </label>)}
            <button disabled={!index} onClick={() => setIndex(index - 1)}>Předchozí</button>{' '}
            <button disabled={index + 1 === plan.differences.length} onClick={() => setIndex(index + 1)}>Další</button>
          </section>}
          {resolved && <p aria-live="polite">Stránky v exportu: {kept} · Vyřazené stránky: {excluded}</p>}
          <button disabled={!resolved} onClick={() => void run(async () => {
            const file = new Blob([await archive(plan, choices)], { type: 'application/json' })
            const link = document.createElement('a')
            link.href = URL.createObjectURL(file); link.download = 'axo-transfer.json'; link.click()
            setTimeout(() => URL.revokeObjectURL(link.href), 60000)
          })}>Uložit export</button>
        </>}
      </>}
    </fieldset>
    <p role="status">{message}</p>
  </main>
}
