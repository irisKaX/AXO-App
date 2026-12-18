import { Columns2, Download, FileWarning, PencilLine, RefreshCw, Trash2, type LucideIcon } from 'lucide-react'
import type { WorkspaceImage } from '../../core/data/imageWorkspace'
import { downloadImage, maxWebpInput, webpName } from '../../core/services/webp'
import { ImagePreview } from './ImagePreview'
import { bytes, dimensions, format, Savings } from './WebpComparison'

function Action({ label, icon: Icon, onClick, disabled, primary, text }: {
  label: string; icon: LucideIcon; onClick: () => void; disabled?: boolean; primary?: boolean; text?: string
}) {
  return <button type="button" className={'ui-button ui-button-sm group relative min-h-8 shrink-0 gap-1 px-1.5 ' + (primary ? 'ui-button-primary' : '')}
    aria-label={label} disabled={disabled} onClick={onClick}>
    <Icon size={15} aria-hidden />{text}
    <span role="tooltip" className="pointer-events-none absolute bottom-full z-10 mb-1 hidden w-max max-w-36 rounded bg-primary px-2 py-1 text-xs text-primary-foreground group-first:left-0 group-last:right-0 group-nth-2:right-0 group-nth-3:right-0 group-hover:block group-focus-visible:block">{label}</span>
  </button>
}

export type ConversionImage = WorkspaceImage & { failure?: string; exif?: boolean }

export function WebpCard({ image, busy, pending, valid, onConvert, onRemove, onRename, onEdit, onCompare }: {
  image: ConversionImage
  busy: boolean
  pending?: 'waiting' | 'converting'
  valid: boolean
  onConvert: () => void
  onRemove: () => void
  onRename: (name: string) => void
  onEdit: (image: WorkspaceImage) => void
  onCompare: () => void
}) {
  const { original, output, currentMetadata, outputName, status, failure, exif } = image
  const input = image.input ?? original
  const file = input.file
  const error = !file ? 'Chybí vstupní soubor.' : file.size > maxWebpInput ? 'Soubor překračuje limit 40 MB.' : failure
  const preview = output ?? (status !== 'processing' && (!error || (input.metadata.width && file && file.size <= maxWebpInput)) ? file : undefined)
  const name = image.input?.file instanceof File ? image.input.file.name : original.name ?? outputName ?? 'Obrázek'
  const convertLabel = error ? 'Zkusit znovu' : output ? 'Znovu převést' : 'Převést'
  const state = pending === 'waiting' ? 'Čeká' : pending === 'converting' ? 'Převádí se…' :
    status === 'processing' ? 'Načítání…' : error ? 'Chyba' : output ? 'Převedeno' : 'Připraveno'
  const editSource = () => onEdit({ ...image, output: undefined, currentMetadata: input.metadata, status: 'ready' })
  return <article className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-card p-3 text-xs">
    <div className="flex items-center justify-between gap-2">
      <h3 title={name} className="truncate text-sm font-semibold">{name}</h3>
      <span role="status" className={'shrink-0 rounded bg-muted px-1.5 py-0.5 ' +
        (error ? 'text-destructive' : output && !pending ? 'text-success' : '')}>{state}</span>
    </div>
    {preview ? <ImagePreview file={preview} label={name} /> :
      <div className="grid h-36 place-items-center rounded bg-muted text-muted-foreground">
        {error ? <FileWarning size={28}/> : 'Načítání…'}
      </div>}
    <div className="space-y-1 tabular-nums">
      <div className="flex flex-wrap justify-between gap-1 wrap-anywhere">
        <span>{format(input.metadata)} · {dimensions(input.metadata)}</span>
        {file && <span>{bytes(file.size)}</span>}
      </div>
      {output && file && <>
        <div className="flex flex-wrap justify-between gap-1 font-medium">
          <span>WebP · {dimensions(currentMetadata)}</span><span>{bytes(output.size)}</span>
        </div>
        <Savings before={file.size} after={output.size} compact />
        {exif !== undefined && <p className="text-muted-foreground">{exif ? 'Výstup obsahuje EXIF' : 'EXIF se nepodařilo najít nebo převzít'}</p>}
      </>}
    </div>
    {error && !pending && <p role="alert" className="text-destructive">{error}{output && ' Zachován předchozí výsledek.'}</p>}
    <div className="mt-auto space-y-2">
      {output && <label className="flex items-center gap-1 text-muted-foreground">
        <input aria-label="Výstupní název" className="ui-field min-h-8 min-w-0 flex-1 text-xs" disabled={busy}
          value={outputName?.replace(/\.webp$/i, '') ?? ''} placeholder="obrazek"
          onChange={event => onRename(event.target.value.replace(/\.webp$/i, '') + '.webp')}
          onBlur={() => onRename(webpName(outputName))} />.webp
      </label>}
      <div className={'grid gap-1.5 ' + (output ? 'grid-cols-2' : 'grid-cols-[1fr_2.25rem_2.25rem]')}>
        {output && <>
          <Action icon={Download} primary text="Stáhnout" label="Stáhnout WebP" disabled={busy}
            onClick={() => downloadImage(output, webpName(outputName))} />
          <Action icon={Columns2} label="Porovnat" text="Porovnat" disabled={busy} onClick={onCompare}/>
        </>}
        {!output && <button className="ui-button ui-button-primary min-h-8 px-1 text-xs"
          disabled={busy || !valid || !file} onClick={onConvert}>{convertLabel}</button>}
        {!output && <Action icon={PencilLine} label="Otevřít v AXO Editoru" onClick={editSource} disabled={busy || !preview}/>}
        {!output && <Action icon={Trash2} label="Odstranit" onClick={onRemove} disabled={busy}/>}
      </div>
      {output && <div className="grid grid-cols-[1fr_1fr_2rem_2rem] gap-1">
        <Action icon={PencilLine} label="Otevřít původní obrázek v AXO Editoru" text="Vstup" disabled={busy} onClick={editSource}/>
        <Action icon={PencilLine} label="Otevřít WebP v AXO Editoru" text="WebP" disabled={busy} onClick={() => onEdit(image)}/>
        <Action icon={RefreshCw} label={convertLabel} disabled={busy || !valid} onClick={onConvert}/>
        <Action icon={Trash2} label="Odstranit" onClick={onRemove} disabled={busy}/>
      </div>}
    </div>
  </article>
}
