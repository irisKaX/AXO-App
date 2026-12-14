/**
 * Indicative metadata lengths and the o2.cz title rule for Page Inspector (#55).
 * The ranges are working guidance, not search-engine limits: results are cut by pixel width, not characters.
 */

export type LengthGuide = { min: number; max: number; scale: number }

/** Working proposal approved for Polish & Fixes 2: title 30–60, description 120–160 characters. */
export const guides = {
  title: { min: 30, max: 60, scale: 80 },
  description: { min: 120, max: 160, scale: 200 },
} as const satisfies Record<string, LengthGuide>

/** Characters as a reader counts them (code points, not UTF-16 units). */
export const characters = (value: string) => Array.from(value).length

export type LengthBand = 'missing' | 'short' | 'within' | 'long'

export function lengthBand(length: number, guide: LengthGuide): LengthBand {
  if (length === 0) return 'missing'
  if (length < guide.min) return 'short'
  return length > guide.max ? 'long' : 'within'
}

/** The o2.cz title rule applies to O2 sites only, never globally. */
export function isO2(url: string) {
  try {
    const host = new URL(url).hostname.toLowerCase()
    return host === 'o2.cz' || host.endsWith('.o2.cz')
  } catch { return false }
}

export type O2TitleResult = 'ok' | 'missing' | 'missing-prefix' | 'suffix-only' | 'duplicate'

/** `O2 |` at the start, and no second O2 label at the end. */
export function o2Title(title: string): O2TitleResult {
  const value = title.trim()
  if (!value) return 'missing'
  const prefix = /^O2\s*\|/.test(value)
  const suffix = /[|–—-]\s*O2$/.test(value)
  if (prefix) return suffix ? 'duplicate' : 'ok'
  return suffix ? 'suffix-only' : 'missing-prefix'
}
