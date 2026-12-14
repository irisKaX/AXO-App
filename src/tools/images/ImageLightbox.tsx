import { useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

function showDialog(dialog: HTMLDialogElement | null) {
  dialog?.showModal()
}

export function ImageLightbox({ src, label, children }: {
  src: string
  label: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [actualSize, setActualSize] = useState(false)
  const [failed, setFailed] = useState(false)

  return <>
    <button type="button" className="group relative block w-full cursor-zoom-in self-start rounded"
      aria-haspopup="dialog" aria-label={`Zvětšit náhled – ${label}`}
      onClick={() => {
        setActualSize(false)
        setFailed(false)
        setOpen(true)
      }}>
      {children}
      <span className="absolute right-2 bottom-2 rounded bg-white/90 px-2 py-1 text-xs shadow-sm group-hover:underline">Zvětšit</span>
    </button>
    {open && createPortal(
      <dialog ref={showDialog} aria-label={`Náhled – ${label}`}
        className="m-auto w-[94vw] max-w-none rounded-lg bg-white p-3 backdrop:bg-black/70"
        onClose={() => setOpen(false)}
        onClick={event => {
          if (event.target === event.currentTarget) event.currentTarget.close()
        }}>
        <form method="dialog" className="flex items-center gap-2 pb-3 text-sm">
          <span className="min-w-0 flex-1 truncate font-semibold" title={label}>{label}</span>
          {!failed && <button type="button" className="rounded border border-neutral-300 px-3 py-2 hover:bg-neutral-100"
            onClick={() => setActualSize(!actualSize)}>{actualSize ? 'Přizpůsobit' : '1 : 1'}</button>}
          <button type="submit" className="rounded bg-neutral-900 px-3 py-2 text-white">Zavřít</button>
        </form>
        <div className="flex h-[76dvh] overflow-auto overscroll-contain rounded bg-neutral-100">
          {failed ? <p role="status" className="m-auto text-sm">Náhled není dostupný</p>
            : <img src={src} alt={label} referrerPolicy="no-referrer" onError={() => setFailed(true)}
              className={actualSize ? 'm-auto max-w-none shrink-0' : 'm-auto h-full w-full object-contain'} />}
        </div>
      </dialog>, document.body)}
  </>
}
