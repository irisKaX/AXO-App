import { useLayoutEffect, useRef, useState } from 'react'
import { originPattern } from '../../../extension/protocol.js'
import { PageCapture, type PageCaptureProps } from '../../components/PageCapture'
import { Screen } from '../../components/shell/Screen'
import { nativeApp } from '../../core/bridge/bridge'
import type { SiteAccess } from '../../core/bridge/siteAccess'
import { presentTarget } from '../../core/collector/linkContext'
import { downloadImage, downloadZip } from '../../core/services/webp'
import { allowed, archiveLimit, pdfName, readPdf } from './documents'

export function Pdf({ page }: { page: PageCaptureProps }) {
  const capture = page.capture && 'data' in page.capture ? page.capture : undefined
  // #103 template A: one panel; the list scrolls inside it.
  return <Screen title="PDF dokumenty" label="PDF" description="Odkazy na PDF ve vybrané stránce, připravené k výběru a stažení">
    <div className="layout-single"><div className="panel space-y-4">
      {!nativeApp ? <p>Stahování PDF je dostupné v nativním rozšíření AXO.</p> :
        <PageCapture {...page}>{data => <PdfList key={capture?.imageCapture ?? capture?.capturedAt}
          source={data.url} targets={capture?.pdfs ?? []} access={page.access} />}</PageCapture>}
    </div></div>
  </Screen>
}

export function PdfList({ source, targets, access }: { source: string; targets: string[]; access: SiteAccess }) {
  const [selected, select] = useState(new Set<number>())
  const [results, report] = useState<Record<number, string>>({})
  const [status, say] = useState('')
  const [busy, setBusy] = useState(false)
  const active = useRef<AbortController | null>(null)
  const eligible = targets.flatMap((url, i) => allowed(access, source, url) ? [i] : [])
  const chosen = eligible.filter(i => selected.has(i))
  const all = eligible.length > 0 && chosen.length === eligible.length
  const grants = access.grants.map(g => g.pattern).sort().join(' ')
  useLayoutEffect(() => () => active.current?.abort(), [grants, access.managed])

  async function download() {
    if (active.current || !chosen.length) return
    const controller = new AbortController()
    active.current = controller
    const { signal } = controller
    setBusy(true)
    report({})
    const files: { name: string; blob: Blob; index: number }[] = []
    const outcomes: Record<number, string> = {}
    let remaining = archiveLimit
    try {
      for (const [position, index] of chosen.entries()) {
        say('Načítám ' + (position + 1) + ' z ' + chosen.length)
        const address = targets[index]
        const origins = [...new Set([source, address].map(originPattern))]
        const granted = await chrome.permissions.contains({ origins })
        signal.throwIfAborted()
        const result = granted ? await readPdf(address, remaining, signal) : 'Chybí přístup'
        signal.throwIfAborted()
        if (typeof result === 'string') outcomes[index] = result
        else {
          files.push({ name: pdfName(address), blob: result, index })
          remaining -= result.size
        }
      }
      const origins = [...new Set([source, ...files.map(f => targets[f.index])].map(originPattern))]
      if (files.length && !await chrome.permissions.contains({ origins })) throw new Error()
      signal.throwIfAborted()
      if (chosen.length === 1 && files.length) downloadImage(files[0].blob, files[0].name)
      else if (files.length) await downloadZip(files, 'axo-pdf.zip', signal)
      for (const file of files) outcomes[file.index] = chosen.length === 1 ? 'Předáno prohlížeči' : 'Přidáno do ZIPu'
      report(outcomes)
      say('Předáno ke stažení: ' + files.length + ' z ' + chosen.length)
    } catch {
      say(signal.aborted ? 'Stahování zastaveno.' : 'Stažení se nezdařilo. Zkontrolujte přístup a zkuste menší výběr.')
    } finally {
      active.current = null
      setBusy(false)
    }
  }

  if (!targets.length) return <p>Na stránce nebyly nalezeny žádné odkazy na PDF.</p>
  return <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2"><input type="checkbox" checked={all}
        ref={node => { if (node) node.indeterminate = !!chosen.length && !all }}
        disabled={busy || !eligible.length} onChange={() => select(new Set(all ? [] : eligible))} />
        Vybrat všechny dostupné</label>
      <span>Vybráno {chosen.length} z {targets.length}</span>
      {busy ? <button className="ui-button" onClick={() => active.current?.abort()}>Zastavit</button> :
        <button className="ui-button" disabled={!chosen.length} onClick={download}>
          {chosen.length > 1 ? 'Stáhnout ZIP' : 'Stáhnout PDF'}</button>}
    </div>
    <p className="text-sm">Bez přihlášení a přesměrování. Limit 32 MiB na dokument a 96 MiB na výběr.</p>
    <p role="status">{status}</p>
    <ul className="divide-y">
      {targets.map((address, i) => {
        const enabled = allowed(access, source, address)
        return <li key={i}><label className="flex items-start gap-3 py-3">
          <input type="checkbox" className="mt-1" disabled={busy || !enabled}
            checked={enabled && selected.has(i)} onChange={() => {
              const next = new Set(selected)
              if (next.has(i)) next.delete(i)
              else next.add(i)
              select(next)
            }} />
          <span className="min-w-0"><strong>{i + 1}. {pdfName(address)}</strong>
            <span className="block break-all text-sm">{presentTarget(address, source)}</span>
            <span className="block text-sm">{enabled ? results[i] : 'Chybí přístup nebo není povolen externí cíl'}</span>
          </span>
        </label></li>
      })}
    </ul>
  </div>
}
