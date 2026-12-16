import { SlidersHorizontal } from 'lucide-react'
import type { Dispatch, SetStateAction } from 'react'

export const initialSettings = {
  quality: 85, lossless: false, preserveExif: false, transparent: true, background: '#ffffff',
  resizeEnabled: false, resize: { width: 1920, height: 1080, keepRatio: true, noUpscale: true },
}

type Settings = typeof initialSettings

function validSize(resize: Settings['resize']) {
  return [resize.width, resize.height].every(n => Number.isInteger(n) && n > 0 && n <= 16383)
}

export function validSettings({ quality, lossless, resize, resizeEnabled }: Settings) {
  return (lossless || (Number.isInteger(quality) && quality >= 1 && quality <= 100)) &&
    (!resizeEnabled || validSize(resize))
}

export function WebpSettings({ settings, setSettings, busy }: {
  settings: Settings
  setSettings: Dispatch<SetStateAction<Settings>>
  busy: boolean
}) {
  const { quality, lossless, preserveExif, transparent, background, resizeEnabled, resize } = settings
  const change = (patch: Partial<Settings>) => setSettings(current => ({ ...current, ...patch }))
  const size = (patch: Partial<typeof resize>) => change({ resize: { ...resize, ...patch } })
  const check = 'flex items-center gap-2 font-medium'
  return <fieldset disabled={busy} className="widget min-w-0 space-y-3 self-start text-sm">
    <h3 className="flex items-center gap-2 font-semibold"><SlidersHorizontal size={16} />Nastavení převodu</h3>
    <div className="space-y-2 border-y border-border py-3">
      <fieldset disabled={lossless} className="min-w-0 space-y-2 disabled:opacity-50">
        <div className="flex items-center gap-3">
          <label htmlFor="webp-quality">Kvalita</label>
          <input type="range" min="1" max="100" aria-label="Kvalita převodu" className="w-0 min-w-0 flex-1"
            value={quality || 1} onChange={event => change({ quality: event.target.valueAsNumber })} />
          <div className="flex items-center gap-1">
            <input id="webp-quality" type="number" min="1" max="100" className="ui-field w-16" value={quality || ''}
              onChange={event => change({ quality: event.target.valueAsNumber })} />%
          </div>
        </div>
        <div className="grid grid-cols-4 gap-1">
          {[75,82,92,100].map(value => <button key={value} type="button" className="ui-button ui-button-sm px-1"
            aria-pressed={quality === value} onClick={() => change({ quality: value })}>{value} %</button>)}
        </div>
        {!lossless && (!Number.isInteger(quality) || quality < 1 || quality > 100) &&
          <p role="alert">Zadejte celé číslo od 1 do 100.</p>}
      </fieldset>
      <label className={check}><input type="checkbox" checked={lossless}
        onChange={event => change({ lossless: event.target.checked })} />Bezztrátová komprese</label>
      <p className="text-xs text-muted-foreground">{lossless ? 'Bez další ztráty po změně rozměrů a pozadí. Soubor může být větší.' :
        'Vyšší kvalita zachová více detailů, ale obvykle zvětší soubor.'}</p>
    </div>
    <div className="space-y-1">
      <label className={check}><input type="checkbox" checked={preserveExif}
        onChange={event => change({ preserveExif: event.target.checked })} />Zachovat metadata</label>
      <p className="text-xs text-muted-foreground">Pouze EXIF z JPG, PNG a WebP. Může obsahovat polohu i vložený náhled.</p>
    </div>
    <label className={check}><input type="checkbox" checked={transparent}
      onChange={event => change({ transparent: event.target.checked })} />Zachovat průhlednost</label>
    {!transparent && <label className="flex items-center gap-2">Pozadí
      <input type="color" value={background} onChange={event => change({ background: event.target.value })} />{background}
    </label>}
    <div className="space-y-2 border-t border-border pt-3">
      <label className={check}><input type="checkbox" checked={resizeEnabled}
        onChange={event => change({ resizeEnabled: event.target.checked })} />Změnit rozměry</label>
      {resizeEnabled ? <>
        <div className="grid grid-cols-2 gap-2">
          {(['width', 'height'] as const).map(key => <label key={key} className="grid min-w-0 gap-1 text-xs">
            {key === 'width' ? 'Šířka' : 'Výška'} (px)
            <input type="number" name={key} className="ui-field w-full" min="1" max="16383" value={resize[key] || ''}
              onChange={event => size({ [key]: event.target.valueAsNumber })} />
          </label>)}
        </div>
        <button type="button" className="ui-button ui-button-sm" onClick={() => size({ width: 1920, height: 1080 })}>1920 × 1080 px</button>
        <label className={check}><input type="checkbox" checked={resize.keepRatio}
          onChange={event => size({ keepRatio: event.target.checked })} />Zachovat poměr stran</label>
        <label className={check}><input type="checkbox" checked={resize.noUpscale}
          onChange={event => size({ noUpscale: event.target.checked })} />Nezvětšovat menší obrázky</label>
        <p className="text-xs text-muted-foreground">{resize.keepRatio ? 'Každý obrázek se vejde do zadaných mezí bez deformace.' :
          'Šířka a výška se mění nezávisle. Obrázek se může deformovat.'}</p>
        {!validSize(resize) &&
          <p role="alert">Zadejte celé rozměry od 1 do 16 383 px.</p>}
      </> : <p className="text-xs text-muted-foreground">Bez změny rozměrů vstupu.</p>}
    </div>
    <p className="border-t border-border pt-3 text-xs text-muted-foreground">Převod probíhá v prohlížeči. U animací se převede jen první snímek.</p>
  </fieldset>
}
