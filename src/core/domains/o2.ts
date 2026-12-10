import type { DomainAdapter } from './adapter'

/**
 * O2 Czech Republic, public website www.o2.cz.
 *
 * Verified on public pages (December 2026, served HTML and rendered DOM; no CMS access):
 * - Images: the last path segment `-a<digits>` is the site's object ID of the file; the same ID keeps
 *   its address parameters across pages. `field` names the rendition (data, data2x, image…). Real.
 * - Components: content modules carry `id="…-a<digits>"` (e.g. `m-<slug>-a<digits>`). Real where present; most
 *   `d3-*` components have none and are identified only by their module and position (derived).
 * - Sections: content modules `m-<slug>-a<digits>` without a `d3-*` class are listed as type `module` (live
 *   `/osobni/internet`, 10 Dec 2026: 9 such elements). Other ids that merely contain `-a<digits>` are not.
 * Reference evidence (#30, 10 Dec 2026: known CMS IDs of one public product page compared with its HTML):
 * - Page: `meta name="lbxid"` is a chain of asset tokens; the last one is the page's own CMS ID.
 * - Module IDs sit on outer containers `d3-<type>__container`; an FAQ item `d3-faq__question` and a tariff card
 *   (`tariff-a<digits>`) carry their own ID in `id`.
 * - Buttons: `data-tracking-button-id` of a `d3-btn` equals its own CMS ID. Elsewhere it stays an analytics value.
 * - An update address `…/-a<digits>.xml` names content the element loads, a target `href` another object: both
 *   are references, never the element's own ID. `data-icms-content-id` is not documented and not read.
 *   The same ID may appear in a media address and on its container; each is counted only as its own kind.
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
    ownIdTypeClass: '^d3-[a-z0-9]+(?:-[a-z0-9]+)*__container$|^d3-faq__question$',
    trackingAttribute: 'data-tracking-button-id',
    trackingIdTypes: ['d3-btn'],
    pageIdMeta: 'lbxid',
  },
} satisfies DomainAdapter
