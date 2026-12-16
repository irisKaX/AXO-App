/**
 * #74 Preflight URL Profile: pure derivations from stored evidence, shared by the Preflight and the
 * Inspector. No UI, no requests. Every result distinguishes absent from unverified; nothing here claims
 * actual indexing, rich results or commercial correctness.
 */

type Pair = { name: string; content: string }

// --- Robots ---------------------------------------------------------------------------------------------

export type RobotsSource = { source: 'meta' | 'header'; agent: string; directives: string[] }
export type RobotsState = {
  /** `unknown` only when the evidence is incomplete and no restrictive directive was observed. */
  index: 'index' | 'noindex' | 'unknown'
  follow: 'follow' | 'nofollow' | 'unknown'
  /** False when the value is the default (no explicit directive in any source). */
  explicitIndex: boolean
  explicitFollow: boolean
  sources: RobotsSource[]
  /** Both values of one pair declared, e.g. `index` in meta and `noindex` in the header. The restrictive one wins. */
  conflicts: ('index' | 'follow')[]
  /** X-Robots-Tag: read and present, read and absent, or not available for this source (live DOM). */
  header: 'present' | 'absent' | 'unavailable'
}

const robotsAgent = /^(robots|googlebot)$/i

function tokens(value: string) {
  return value.toLowerCase().split(/[\s,]+/).filter(Boolean)
}

/** Header lines may scope directives to a user agent (`googlebot: noindex`); other agents are ignored. */
function headerSources(header: string): RobotsSource[] {
  return header.split(/\n|,(?=\s*[a-z-]+\s*:(?!\s*\d))/i).map(part => part.trim()).filter(Boolean).flatMap(part => {
    const scoped = /^([a-z][\w-]*)\s*:\s*(.*)$/i.exec(part)
    if (scoped && !/^(unavailable_after|max-snippet|max-image-preview|max-video-preview)$/i.test(scoped[1])) {
      return robotsAgent.test(scoped[1]) ? [{ source: 'header' as const, agent: scoped[1].toLowerCase(), directives: tokens(scoped[2]) }] : []
    }
    return [{ source: 'header' as const, agent: 'robots', directives: tokens(part) }]
  })
}

/**
 * Index/follow as declared by meta robots/googlebot and, for served HTML, X-Robots-Tag.
 * `header`: undefined = not available, '' = read and absent. `complete`: the robots area was read completely.
 */
export function robotsState(robots: Pair[], header: string | undefined, complete: boolean): RobotsState {
  const sources: RobotsSource[] = [
    ...robots.filter(r => robotsAgent.test(r.name)).map(r => ({ source: 'meta' as const, agent: r.name.toLowerCase(), directives: tokens(r.content) })),
    ...(header ? headerSources(header) : []),
  ]
  const all = sources.flatMap(s => s.directives)
  const has = (...names: string[]) => all.some(d => names.includes(d))
  const noindex = has('noindex', 'none'), index = has('index', 'all')
  const nofollow = has('nofollow', 'none'), follow = has('follow', 'all')
  // #86 F1: without the X-Robots-Tag header (a DOM snapshot) only a restriction is proven. The header can still
  // carry noindex/nofollow, so neither an explicit nor a default allowance is the page's actual state.
  const known = complete && header !== undefined
  return {
    index: noindex ? 'noindex' : header !== undefined && (index || known) ? 'index' : 'unknown',
    follow: nofollow ? 'nofollow' : header !== undefined && (follow || known) ? 'follow' : 'unknown',
    explicitIndex: noindex || index,
    explicitFollow: nofollow || follow,
    sources,
    conflicts: [...(noindex && index ? ['index' as const] : []), ...(nofollow && follow ? ['follow' as const] : [])],
    header: header === undefined ? 'unavailable' : header ? 'present' : 'absent',
  }
}

// --- Offer validity -------------------------------------------------------------------------------------

export const defaultZone = 'Europe/Prague'
const day = 86_400_000

/** Offset of a time zone from UTC at an instant, in ms. */
function zoneOffset(at: number, zone: string) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(at).map(p => [p.type, p.value]))
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second) - Math.floor(at / 1000) * 1000
}

/** The instant of a wall-clock time in a zone (DST-aware). */
function zonedInstant(year: number, month: number, date: number, hour: number, minute: number, second: number, zone: string) {
  const wall = Date.UTC(year, month - 1, date, hour, minute, second)
  let at = wall - zoneOffset(wall, zone)
  at = wall - zoneOffset(at, zone)
  return at
}

/** Calendar date (YYYY-MM-DD) of an instant in a zone. */
export function zoneDate(at: number, zone = defaultZone) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
}

export type Bound = { raw: string; at: number; dateOnly: boolean; zoned: boolean }

/**
 * An ISO 8601 date or date-time as an instant. A date without time covers the whole day in `zone`: a start
 * begins at 00:00, an end lasts until the next midnight. A time without an offset is read in `zone` (`zoned`).
 */
export function parseBound(raw: string, edge: 'start' | 'end', zone = defaultZone): Bound | undefined {
  const value = raw.trim()
  const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (date) {
    const [y, m, d] = [+date[1], +date[2], +date[3]]
    const check = new Date(Date.UTC(y, m - 1, d))
    if (check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return undefined
    const start = zonedInstant(y, m, d, 0, 0, 0, zone)
    return { raw: value, at: edge === 'start' ? start : zonedInstant(y, m, d + 1, 0, 0, 0, zone), dateOnly: true, zoned: true }
  }
  const time = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/.exec(value)
  if (!time) return undefined
  const [y,m,d,h,min,sec] = [+time[1],+time[2],+time[3],+time[4],+time[5],+(time[6] ?? 0)]
  const check = new Date(Date.UTC(y,m-1,d))
  if (check.getUTCMonth() !== m-1 || check.getUTCDate() !== d || h > 23 || min > 59 || sec > 59) return undefined
  if (time[7]) {
    const at = Date.parse(value.replace(' ', 'T'))
    return Number.isNaN(at) ? undefined : { raw: value, at, dateOnly: false, zoned: false }
  }
  const at = zonedInstant(y,m,d,h,min,sec,zone)
  const wall = Date.UTC(y,m-1,d,h,min,sec)
  // Missing or repeated local hour during a clock change needs an explicit offset.
  if ([-3600000,0,3600000].filter(delta => at + delta + zoneOffset(at + delta,zone) === wall).length !== 1) return
  const fraction = Number('0.' + (value.split('.')[1] ?? '0'))
  return { raw:value, at:at + Math.floor(fraction*1000), dateOnly:false, zoned:true }
}

export type Validity = {
  state: 'future' | 'active' | 'ended' | 'unknown'
  starts?: Bound
  ends?: Bound
  /** Whole calendar days in the zone until the last valid day (0 = ends today); only for an active offer with an end. */
  daysLeft?: number
  /** When the state changes next; a view open across that instant recomputes. */
  nextChange?: number
  /** `invalid-start`/`invalid-end`: not ISO 8601; `order`: the end is not after the start. */
  problems: ('invalid-start' | 'invalid-end' | 'order')[]
}

/** Future/active/ended at `now`, from documented bounds only. Missing or unreadable bounds never yield a verdict they cannot support. */
export function offerValidity(from: string | undefined, to: string | undefined, now: number, zone = defaultZone): Validity {
  const problems: Validity['problems'] = []
  const starts = from ? parseBound(from, 'start', zone) : undefined
  const ends = to ? parseBound(to, 'end', zone) : undefined
  if (from && !starts) problems.push('invalid-start')
  if (to && !ends) problems.push('invalid-end')
  const result = { ...(starts ? { starts } : {}), ...(ends ? { ends } : {}), problems }
  if (starts && ends && ends.at <= starts.at) return { state: 'unknown', ...result, problems: [...problems, 'order'] }
  if (starts && now < starts.at) return { state: 'future', ...result, nextChange: starts.at }
  if (ends && now >= ends.at) return { state: 'ended', ...result }
  // An unreadable bound on the open side leaves the state undecided.
  if ((from && !starts) || (to && !ends) || (!starts && !ends)) return { state: 'unknown', ...result }
  const daysLeft = ends ? Math.round((Date.parse(zoneDate(ends.at - 1, zone)) - Date.parse(zoneDate(now, zone))) / day) : undefined
  return { state: 'active', ...result, ...(ends ? { nextChange: ends.at, daysLeft } : {}) }
}

const months: Record<string, number> = {
  ledna: 1, února: 2, března: 3, dubna: 4, května: 5, června: 6, července: 7, srpna: 8, září: 9, října: 10, listopadu: 11, prosince: 12,
}
const dateText = String.raw`(\d{1,2})\.\s*(?:(\d{1,2})\.|(ledna|února|března|dubna|května|června|července|srpna|září|října|listopadu|prosince))\s*(\d{4})?`

export type VisibleBound = { text: string; date?: string; missingYear?: true }
export type VisibleValidity = { from?: VisibleBound; to?: VisibleBound; text: string }

function visibleBound(match: string[], offset: number, year?: string): VisibleBound {
  const d = +match[offset], m = match[offset + 1] ? +match[offset + 1] : months[match[offset + 2]]
  const y = match[offset + 3] ?? year
  const text = match[0]
  if (!y) return { text, missingYear: true }
  const check = new Date(Date.UTC(+y, m - 1, d))
  if (check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return { text }
  return { text, date: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` }
}

/**
 * Validity stated in visible Czech text: a range (`1. 12. – 31. 12. 2026`), `od …` or `do …`. A date without a
 * year stays without `date` and is marked `missingYear`: AXO never guesses the year. Returns undefined when the
 * text states no period.
 */
export function visibleValidity(text: string): VisibleValidity | undefined {
  const value = text.replace(/\s+/g, ' ').toLowerCase()
  const range = new RegExp(`${dateText}\\s*[–—-]\\s*${dateText}`, 'u').exec(value)
  if (range) {
    const to = visibleBound(range, 5)
    const from = visibleBound(range, 1, range[4] ?? range[8])
    return { from: { ...from, text: range[0] }, to: { ...to, text: range[0] }, text: range[0] }
  }
  const from = new RegExp(`\\bod\\s+${dateText}`, 'u').exec(value)
  const to = new RegExp(`(?:\\bdo|\\baž do|\\bplatí do|\\bplatnost do)\\s+${dateText}`, 'u').exec(value)
  if (!from && !to) return undefined
  return {
    ...(from ? { from: visibleBound(from, 1) } : {}),
    ...(to ? { to: visibleBound(to, 1) } : {}),
    text: [from?.[0], to?.[0]].filter(Boolean).join(' · '),
  }
}

// --- Images ---------------------------------------------------------------------------------------------

/** `declared`: stated by a data URI; `guess`: from the file name or a format parameter, never proof of the served bytes. */
export function imageFormat(url: string): { format?: string; certainty: 'declared' | 'guess' | 'unknown' } {
  const data = /^data:image\/([a-z0-9.+-]+)[;,]/i.exec(url)
  if (data) return { format: data[1].toLowerCase().replace('svg+xml', 'svg').replace('jpeg', 'jpg'), certainty: 'declared' }
  try {
    const address = new URL(url)
    const extension = /\.(jpe?g|png|webp|avif|gif|svg)$/i.exec(address.pathname)?.[1]
    const parameter = ['fm', 'format', 'f'].map(name => address.searchParams.get(name)).find(v => v && /^(jpe?g|png|webp|avif|gif)$/i.test(v))
    const format = (extension ?? parameter)?.toLowerCase().replace('jpeg', 'jpg')
    return format ? { format, certainty: 'guess' } : { certainty: 'unknown' }
  } catch {
    return { certainty: 'unknown' }
  }
}
