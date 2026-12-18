// Ukázková data galerie. Hodnoty pocházejí z analýz veřejných stránek www.o2.cz v AXO 0.6.36 (18. 12. 2026).
// Kde stav vyžaduje výsledek, který na těchto stránkách nenastal, jsou hodnoty ilustrativní a v galerii označené.

export const pages = {
  hbo: {
    url: 'https://www.o2.cz/osobni/oneplay/hbo-a-max',
    short: 'www.o2.cz/osobni/oneplay/hbo-a-max',
    title: 'O2 | HBO Max k Oneplay na měsíc za 0 Kč',
    headings: 27, links: 190, images: 32, structured: 5, at: '17:44', date: '18. 12.',
  },
  ceniky: {
    url: 'https://www.o2.cz/osobni/ceniky-a-dokumenty',
    short: 'www.o2.cz/osobni/ceniky-a-dokumenty',
    title: 'O2 | O2 ceníky a dokumenty',
    headings: 5, links: 205, images: 3, structured: 2, at: '18:08', date: '18. 12.',
  },
} as const

/** Preflight výsledky ve tvaru dashboardResult (verdict + počty + první dva nálezy). */
export const preflight = {
  warning: { state: 'Varování', title: 'Před publikací projděte varování', errors: 0, warnings: 7, pending: 9, ok: 30,
    top: ['Platnost nabídky · Oneplay tarif Komfort s HBO Max · JSON-LD 3', 'Platnost nabídky · Oneplay tarif Extra Zábava s HBO Max · JSON-LD 3'],
    page: pages.hbo, at: '17:45', sample: false },
  error: { state: 'Chyba', title: 'Před publikací opravte chyby', errors: 2, warnings: 1, pending: 7, ok: 21,
    top: ['Syntaxe JSON-LD', 'Robots'], page: pages.ceniky, at: '18:12', sample: true },
  pending: { state: 'Neověřeno', title: 'Bez chyb · zbývá ověřit', errors: 0, warnings: 0, pending: 7, ok: 24,
    top: [], page: pages.ceniky, at: '18:12', sample: true },
  ready: { state: 'V pořádku', title: 'Připraveno k publikaci', errors: 0, warnings: 0, pending: 0, ok: 31,
    top: [], page: pages.ceniky, at: '18:12', sample: true },
  partial: { state: 'Varování', title: 'Před publikací projděte varování', errors: 0, warnings: 1, pending: 3, ok: 9,
    top: ['Nenalezená kotva'], page: pages.ceniky, at: '18:10', areas: 2, sample: false },
} as const

/** Prvních pět PDF ze stránky Ceníky a dokumenty v pořadí stránky (celkem 51). */
export const pdfs = { total: 51, list: [
  ['Ceník základních služeb', '1019 kB'],
  ['Ceník volitelných služeb', '660 kB'],
  ['Ceník předplacených služeb', '297 kB'],
] as const }

export const xrayLayers = { Universal: 'Univerzální', Assets: 'Assety', Components: 'Komponenty', Headings: 'Nadpisy', Links: 'Odkazy', Images: 'Obrázky' } as const

/** Skutečná hláška rozšíření při vypršení načtení stránky (anglicky, viz poznámky). */
export const captureError = 'The page took too long to load.'
