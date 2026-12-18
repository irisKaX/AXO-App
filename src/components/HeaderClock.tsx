import { useEffect, useState } from 'react'

export function useClock() {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    let timer: number
    function update() {
      window.clearTimeout(timer)
      const current = new Date()
      setNow(current)
      timer = window.setTimeout(update, 60_000 - (current.getTime() % 60_000))
    }

    update()
    document.addEventListener('visibilitychange', update)
    window.addEventListener('focus', update)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', update)
      window.removeEventListener('focus', update)
    }
  }, [])

  return now
}

export function HeaderClock() {
  const now = useClock()
  const time = new Intl.DateTimeFormat('cs-CZ', {
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(now)
  const weekday = new Intl.DateTimeFormat('cs-CZ', { weekday: 'short' }).format(now)
  const date = new Intl.DateTimeFormat('cs-CZ', {
    day: 'numeric', month: 'numeric', year: 'numeric',
  }).format(now)

  return (
    <time className="header-clock" dateTime={now.toISOString()} lang="cs-CZ">
      <span>{time}</span>
      <span>{weekday.charAt(0).toLocaleUpperCase('cs-CZ') + weekday.slice(1)}, {date}</span>
    </time>
  )
}
