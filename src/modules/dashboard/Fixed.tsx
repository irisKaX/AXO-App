import { LockKeyhole, MoreHorizontal } from 'lucide-react'
import { useClock } from '../../components/HeaderClock'
import { position } from './layout'

const office = [new URL('./office-day.svg', import.meta.url).href, new URL('./office-night.svg', import.meta.url).href]
const digits = ['abcdef', 'bc', 'abdeg', 'abcdg', 'bcfg', 'acdfg', 'acdefg', 'abc', 'abcdefg', 'abcdfg']
const segments = [
  '4,2 22,2 19,6 7,6',
  '24,4 24,22 20,19 20,7',
  '24,26 24,44 20,41 20,29',
  '4,46 22,46 19,42 7,42',
  '2,26 2,44 6,41 6,29',
  '2,4 2,22 6,19 6,7',
  '5,24 8,22 18,22 21,24 18,26 8,26',
]

export function Fixed({ editing, open, bridge }: { editing: boolean; open: (el: HTMLElement) => void; bridge: string }) {
  const now = useClock()
  const night = now.getHours() < 6 || now.getHours() >= 18
  const time = now.toTimeString().slice(0, 5)
  const lock = editing && (
    <span className="db-corner" aria-label="Pevný widget">
      <LockKeyhole />
    </span>
  )
  return (
    <>
      <section className="db-fixed dashboard-office" style={position(0, 'M')} aria-label="Axolotl Office" title={bridge}>
        {/* #128: day and night cross-fade on the real artwork. */}
        <img src={office[0]} alt={night ? '' : 'Axolotl u notebooku s výhledem na Brumlovku'} data-hidden={night || undefined} />
        <img src={office[1]} alt={night ? 'Axolotl u notebooku s výhledem na Brumlovku' : ''} data-hidden={!night || undefined} />
        {lock || (
          <button
            className="db-corner"
            aria-label="Přizpůsobit Dashboard"
            aria-haspopup="dialog"
            onClick={(e) => open(e.currentTarget)}
          >
            <MoreHorizontal />
          </button>
        )}
      </section>
      <section className="db-fixed db-clock" style={position(4, 'XS')} data-night={night} aria-label="Čas">
        <time dateTime={time} aria-label={time}>
          <svg viewBox="0 0 156 58" fill="currentColor" aria-hidden="true">
            {[...time].map((n, i) =>
              n === ':' ? (
                <g key={i} className="db-colon">
                  <rect x="75" y="18" width="6" height="6" rx="1" />
                  <rect x="75" y="34" width="6" height="6" rx="1" />
                </g>
              ) : (
                <g key={i} transform={'translate(' + [4, 36, 0, 94, 126][i] + ',5)'}>
                  {segments.map((points, j) => (
                    <polygon key={j} points={points} opacity={digits[+n].includes('abcdefg'[j]) ? 1 : 0.065} />
                  ))}
                </g>
              ),
            )}
          </svg>
        </time>
        {lock}
      </section>
      <section className="db-fixed db-date" style={position(5, 'XS')} aria-label="Datum">
        <strong>{now.toLocaleDateString('cs-CZ', { month: 'long' })}</strong>
        <b key={now.getDate()}>{now.getDate()}</b>
        <span>{now.toLocaleDateString('cs-CZ', { weekday: 'long' })}</span>
        {lock}
      </section>
    </>
  )
}
