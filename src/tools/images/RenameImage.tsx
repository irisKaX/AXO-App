import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Pencil } from 'lucide-react'
import { safeFilename } from '../../core/services/webp'

function stem(value: string) {
  // A pasted image filename may include its extension. Keep dots in the name itself.
  return value.trim().replace(/(\.(png|jpe?g|webp|gif|bmp|avif|ico|svg|tiff?|heic))+$/i, '').trim()
}

function openDialog(dialog: HTMLDialogElement | null) {
  dialog?.showModal()
  dialog?.querySelector('input')?.select()
}

export function RenameImage({ name, disabled, save }: {
  name: string; disabled: boolean; save: (name: string) => void
}) {
  const [draft, setDraft] = useState<string>()
  const value = stem(draft ?? '')
  const valid = /[^.\s]/.test(value)
  const clean = safeFilename(value)

  return <>
    <button className="ui-button" type="button" aria-label="Přejmenovat obrázek" title="Přejmenovat obrázek"
      aria-haspopup="dialog" disabled={disabled} onClick={() => setDraft(name)}>
      <Pencil size={15} />
    </button>
    {draft !== undefined && createPortal(<dialog ref={openDialog} onClose={() => setDraft(undefined)} aria-label="Přejmenovat obrázek"
      className="m-auto w-[min(520px,90vw)] whitespace-normal rounded-lg border border-border bg-card p-5 text-foreground backdrop:bg-black/25">
      <form method="dialog" className="grid gap-4" onSubmit={event => {
        if (!valid) event.preventDefault()
        else if (clean !== name) save(clean)
      }}>
        <h2 className="font-semibold">Přejmenovat obrázek</h2>
        <label className="grid min-w-0 gap-1.5 text-sm">Název bez přípony
          <input className="ui-field w-full" required value={draft} aria-invalid={!valid}
            onChange={event => setDraft(event.target.value)} />
        </label>
        {valid ? <p className="wrap-anywhere text-xs text-muted-foreground">{clean === name ? 'Příponu určí výstupní formát.' : `${clean}.png · ${clean}.webp`}</p> :
          <p role="alert" className="text-sm text-destructive">Zadejte název obrázku.</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="ui-button" onClick={event => event.currentTarget.closest('dialog')?.close()}>Zrušit</button>
          <button type="submit" className="ui-button ui-button-primary" disabled={!valid}>Přejmenovat</button>
        </div>
      </form>
    </dialog>, document.body)}
  </>
}
