import type { DomainAdapter } from './adapter'

/**
 * O2 Czech Republic, public website www.o2.cz.
 *
 * Verified on public pages (December 2026, served HTML and rendered DOM; no CMS access):
 * - Images: the last path segment `-a<digits>` is the site's object ID of the file; the same ID keeps
 *   its address parameters across pages. `field` names the rendition (data, data2x, image…). Real.
 * - Components: content modules carry `id="…-a<digits>"` (e.g. `m-<slug>-a<digits>`), and updatable
 *   page elements an address `…/-a<digits>.xml?result_mode=page_element`. Real where present; most
 *   `d3-*` components have neither and are identified only by their module and position (derived).
 * - Sections: content modules `m-<slug>-a<digits>` without a `d3-*` class are listed as type `module` (live
 *   `/osobni/internet`, 10 Dec 2026: 9 such elements). Other ids that merely contain `-a<digits>` are not.
 * - `data-tracking-button-id` (104 on `/osobni/internet`) is an analytics identifier: shown apart, never an ID.
 * - Not identities (live relations, 10 Dec 2026): `meta[lbxid]` and `data-icms-content-id` match no element,
 *   update address or image of their page, and `/-a<N>` of them does not lead back to it. Their meaning is not
 *   documented, so they are not read; a page has no real CMS ID on the public website.
 * Only these patterns are recorded here; no page content is stored in the repository.
 */
const privatePath = /^\/(o2service|osobni\/ccc|telefony-a-zarizeni\/(basket|api)|kosik|objednavka|prihlaseni|login|moje-o2)(\/|$)/i

export const o2 = {
  id: 'o2',
  hosts: ['www.o2.cz'],
  isPublicUrl(url: URL) {
    return url.protocol === 'https:' && url.hostname === 'www.o2.cz' && !url.username && !url.password &&
      !privatePath.test(url.pathname)
  },
  crawl: { robots: 'https://www.o2.cz/robots.txt', sitemap: 'https://www.o2.cz/sitemap.xml' },
  assetIdentity(url: URL) {
    if (url.hostname !== 'www.o2.cz') return undefined
    const id = url.pathname.split('/').pop()?.match(/^-a(\d{1,12})$/)
    if (!id) return undefined
    const field = url.searchParams.get('field')
    return { key: `a${id[1]}`, source: 'url-path', ...(field && /^[A-Za-z0-9]{1,32}$/.test(field) ? { variant: field } : {}) }
  },
  componentRules: {
    typeClass: '^d3-[a-z0-9]+(?:-[a-z0-9]+)*$',
    idPattern: '-a(\\d{1,12})(?:-|$)',
    updateAttribute: 'data-d3update-url',
    updatePattern: '/-a(\\d{1,12})\\.xml(?:\\?|$)',
    idPrefix: 'a',
    moduleIdPattern: '^m-[\\w-]+?-a\\d{1,12}(?:-|$)',
    trackingAttribute: 'data-tracking-button-id',
  },
} satisfies DomainAdapter
