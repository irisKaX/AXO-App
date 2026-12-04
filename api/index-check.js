export async function GET(request) {
  const unknown = (detail, status, checkedAt = null) =>
    Response.json({ state: 'unknown', detail, checkedAt }, { status })
  const rawUrl = new URL(request.url).searchParams.get('url')
  let target
  try {
    if (!rawUrl || rawUrl.length > 2048) throw new Error()
    target = new URL(rawUrl)
    if (!['http:', 'https:'].includes(target.protocol) || target.username || target.password ||
      !target.hostname.includes('.') || /^\d+(\.\d+){3}$/.test(target.hostname) ||
      /\.(localhost|local|internal|test|invalid|example)\.?$/i.test(target.hostname)) throw new Error()
    target.hash = ''
  } catch {
    return unknown('Enter a public HTTP or HTTPS URL.', 400)
  }

  const key = process.env.SERPAPI_API_KEY
  if (!key) return unknown('Google search check is not configured.', 503)

  const endpoint = new URL('https://serpapi.com/search.json')
  endpoint.search = new URLSearchParams({
    engine: 'google', q: `site:${target.href}`, google_domain: 'google.cz',
    gl: 'cz', hl: 'cs', api_key: key,
  }).toString()

  try {
    const response = await fetch(endpoint, { signal: AbortSignal.timeout(8000), redirect: 'error' })
    const checkedAt = new Date().toISOString()
    if (response.status === 429) return unknown('Search provider quota reached. Try again later.', 429, checkedAt)
    if (!response.ok) return unknown('Search provider is unavailable.', 502, checkedAt)
    const result = await response.json()
    const links = Array.isArray(result.organic_results)
      ? result.organic_results.map((entry) => entry?.link).filter((link) => typeof link === 'string') : []
    const empty = result.search_information?.organic_results_state === 'Fully empty'
    if (result.search_metadata?.status !== 'Success' || (!links.length && !empty) || (result.error && !empty)) {
      return unknown('Search provider returned no usable response.', 502, checkedAt)
    }

    const found = links.some((link) => {
      try {
        const candidate = new URL(link)
        candidate.hash = ''
        return candidate.href === target.href
      } catch {
        return false
      }
    })
    return Response.json({
      state: found ? 'found' : 'not-found',
      detail: found ? 'Exact URL found in the organic results.' : 'Exact URL absent from the returned results. Google may still have indexed it.',
      checkedAt,
    }, { headers: { 'Vercel-CDN-Cache-Control': 'public, s-maxage=3600' } })
  } catch {
    return unknown('Search provider did not respond.', 502, new Date().toISOString())
  }
}
