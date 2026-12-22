import { hash, type Body, type Center, type Frame } from './qrDesign'

const dot = 'm.04.5a.46.46 0 1 1 .92 0a.46.46 0 1 1-.92 0z'
const tile = 'm.3.02h.4q.28 0 .28.28v.4q0 .28-.28.28h-.4q-.28 0-.28-.28v-.4q0-.28.28-.28z'
const heart = 'm.5 1C.3.85 0 .66 0 .32Q0 0 .27 0Q.4 0 .5.095Q.6 0 .73 0Q1 0 1 .32C1 .66.7.85.5 1Z'
const flower = 'm.5.06C.8-.11 1.11.2.94.5C1.11.8.8 1.11.5.94C.2 1.11-.11.8.06.5C-.11.2.2-.11.5.06Z'

// Each relative subpath starts from the same cell origin. Links extend
// only to shared edges, so a change of ink cannot flood adjacent cells.
export function modulePath(x: number, y: number, body: Body, data: boolean[][]) {
  const start = `M${x} ${y}`
  const seed = hash(x, y)
  switch (body) {
    case 'Oblázky': return start + tile
    case 'Tečky': return start + dot
    case 'Vlny':
    case 'Sloupky':
    case 'Tkanina':
    case 'Tekutý': {
      const both = body === 'Tekutý'
      const across = body === 'Vlny' || (body === 'Tkanina' && (Math.floor(x / 3) + Math.floor(y / 3)) % 2 === 0)
      const h = both || across, v = both || !across
      const center = both ? dot : 'm.12.5a.38.38 0 1 1 .76 0a.38.38 0 1 1-.76 0z'
      return start + center +
        (h && data[y][x+1] ? start+'m.5.12h.5v.76h-.5z' : '') +
        (h && data[y][x-1] ? start+'m0 .12h.5v.76h-.5z' : '') +
        (v && data[y+1]?.[x] ? start+'m.12.5h.76v.5h-.76z' : '') +
        (v && data[y-1]?.[x] ? start+'m.12 0h.76v.5h-.76z' : '')
    }
    case 'Diamanty': return start + 'm.5 0l.5.5-.5.5-.5-.5z'
    case 'Pixely': return start + 'm.07.07h.86v.86h-.86z'
    case 'Lístky': return start + ((x + y) % 2
      ? 'm.05.05h.45q.45 0 .45.45v.45h-.45q-.45 0-.45-.45z'
      : 'm.95.05v.45q0 .45-.45.45h-.45v-.45q0-.45.45-.45z')
    case 'Mozaika': return start + ['m.12.12h.76v.76h-.76z', 'h1v1h-1z', tile][seed % 3]
    case 'Křížky': return start + 'm.25 0h.5v.25h.25v.5h-.25v.25h-.5v-.25h-.25v-.5h.25z'
    case 'Voštiny': return start + 'm.5 0l.44.25v.5l-.44.25-.44-.25v-.5z'
    case 'Srdce': return start + 'm.5.96c-.14-.12-.49-.35-.49-.64q0-.27.25-.27q.14 0 .24.14q.1-.14.24-.14q.25 0 .25.27c0 .29-.35.52-.49.64z'
    case 'Hvězdy': return start + 'm.5 0l.17.26.33.05-.2.27.05.35-.35-.13-.35.13.05-.35-.2-.27.33-.05z'
    case 'Stehy': return start + 'm0 .25l.25-.25.75.75-.25.25z' + start + 'm.75 0l.25.25-.75.75-.25-.25z'
    case 'Bubliny': return start + (seed % 3 === 0 ? 'm.14.5a.36.36 0 1 1 .72 0a.36.36 0 1 1-.72 0z' : dot)
    case 'Kapky': return start + 'm.98.02v.49a.47.47 0 1 1-.47-.49z'
    case 'Labyrint': return start + 'm.16.16h.68v.68h-.68z' +
      (data[y][x+1] ? start+'m.8.16h.2v.68h-.2z' : '') +
      (data[y][x-1] ? start+'m0 .16h.2v.68h-.2z' : '') +
      (data[y+1]?.[x] ? start+'m.16.8h.68v.2h-.68z' : '') +
      (data[y-1]?.[x] ? start+'m.16 0h.68v.2h-.68z' : '')
    case 'Květy': return start + 'm.5.12c.3-.25.63.08.38.38c.25.3-.08.63-.38.38c-.3.25-.63-.08-.38-.38c-.25-.3.08-.63.38-.38z'
    case 'Čtverce': return start + 'h1v1h-1z'
  }
}

// All three targets retain a seven-module footprint and a continuous
// one-module ring. The same geometry draws picker icons and exports.
export function finder(frame: Frame, center: Center, rim: string, core: string) {
  const special = {
    'List': 'M.5 3Q.5.5 3 .5H5.5Q6.5.5 6.5 1.5V4Q6.5 6.5 4 6.5H1.5Q.5 6.5.5 5.5Z',
    'Kapka': 'M.5.5H4Q6.5.5 6.5 3V4Q6.5 6.5 4 6.5H3Q.5 6.5 .5 4Z',
    'Osmiúhelník': 'M1.5.5h4l1 1v4l-1 1h-4l-1-1v-4z',
    'Štít': 'M.5.5H6.5V4.5L5 6.5H2L.5 4.5Z',
  }
  const radius = frame === 'Kruh' ? 3 : frame === 'Polštář' ? 2.3 : frame === 'Zaoblený' ? 1.4 : 0
  const outline = frame in special ? `<path d="${special[frame as keyof typeof special]}"/>` :
    `<rect x=".5" y=".5" width="6" height="6" rx="${radius}"/>`
  const pupils = {
    'Čtverec': '<rect x="2" y="2" width="3" height="3"/>',
    'Zaoblený': '<rect x="2" y="2" width="3" height="3" rx=".8"/>',
    // Compensate for lost area on the diagonals inside a square frame.
    // The disk still occupies only the three central sample points.
    'Kruh': `<circle cx="3.5" cy="3.5" r="${frame === 'Čtverec' ? 1.65 : 1.5}"/>`,
    'List': '<path d="M5 2V3.5Q5 5 3.5 5H2V3.5Q2 2 3.5 2Z"/>',
    'Kapka': '<path d="M2 2H4Q5 2 5 3V4Q5 5 4 5H3Q2 5 2 4Z"/>',
    'Osmiúhelník': '<path d="M2.7 2H4.3L5 2.7V4.3L4.3 5H2.7L2 4.3V2.7Z"/>',
    'Srdce': `<path transform="translate(2 2) scale(3)" d="M0 0${heart}"/>`,
    'Květ': `<path transform="translate(2 2) scale(3)" d="M0 0${flower}"/>`,
  }
  return `<g stroke="${rim}" fill="none">${outline}</g><g fill="${core}">${pupils[center]}</g>`
}
