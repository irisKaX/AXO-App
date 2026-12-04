type TokenResponse = { access_token?: string; expires_in?: number }
type GoogleOAuth = {
  initTokenClient(options: {
    client_id: string
    scope: string
    callback: (response: TokenResponse) => void
    error_callback: () => void
  }): { requestAccessToken(): void }
}
type GoogleWindow = Window & { google?: { accounts: { oauth2: GoogleOAuth } } }
export type SearchConsoleToken = { value: string; expiresAt: number }
export type Inspection = { state: 'indexed' | 'excluded' | 'unknown'; detail: string }

export const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim()
const scope = 'https://www.googleapis.com/auth/webmasters.readonly'
let oauthScript: Promise<GoogleOAuth> | undefined

export function loadGoogleOAuth(): Promise<GoogleOAuth> {
  const available = (window as GoogleWindow).google?.accounts.oauth2
  if (available) return Promise.resolve(available)
  oauthScript ??= new Promise<GoogleOAuth>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://accounts.google.com/gsi/client'
    script.async = true

    function unavailable() {
      script.remove()
      oauthScript = undefined
      reject(new Error('Google authorization is unavailable.'))
    }

    script.onerror = unavailable
    script.onload = () => {
      const oauth = (window as GoogleWindow).google?.accounts.oauth2
      if (oauth) resolve(oauth)
      else unavailable()
    }
    document.head.append(script)
  })
  return oauthScript
}

export function authorizeSearchConsole(oauth: GoogleOAuth): Promise<SearchConsoleToken> {
  return new Promise((resolve, reject) => {
    if (!googleClientId) {
      reject(new Error('Google Search Console is not configured.'))
      return
    }

    oauth.initTokenClient({
      client_id: googleClientId,
      scope,
      callback: (response) => {
        if (response.access_token && response.expires_in) {
          resolve({ value: response.access_token, expiresAt: Date.now() + response.expires_in * 1000 })
        } else {
          reject(new Error('Google Search Console access was not granted.'))
        }
      },
      error_callback: () => reject(new Error('Google authorization could not be completed.')),
    }).requestAccessToken()
  })
}

export class ExpiredSearchConsoleToken extends Error {}

async function googleRequest<T>(url: string, token: SearchConsoleToken, options: RequestInit) {
  if (Date.now() >= token.expiresAt) throw new ExpiredSearchConsoleToken()

  const headers = new Headers(options.headers)
  headers.set('Authorization', `Bearer ${token.value}`)
  const response = await fetch(url, { ...options, headers, cache: 'no-store' })
  if (response.status === 401) throw new ExpiredSearchConsoleToken()
  if (response.status === 403) throw new Error('Google denied access to the Search Console property.')
  if (response.status === 429) throw new Error('Google Search Console quota has been reached. Try again later.')
  if (!response.ok) throw new Error('Google Search Console could not complete the inspection.')
  return await response.json() as T
}

function matchingProperty(properties: { siteUrl: string; permissionLevel: string }[], url: URL) {
  const usable = properties.filter(({ permissionLevel }) => permissionLevel !== 'siteUnverifiedUser')
  const prefixes = usable.map(({ siteUrl }) => siteUrl)
    .filter((site) => /^https?:\/\//i.test(site) && url.href.startsWith(site))
  if (prefixes.length) return prefixes.sort((a, b) => b.length - a.length)[0]

  return usable.map(({ siteUrl }) => siteUrl).filter((site) => {
    if (!site.startsWith('sc-domain:')) return false
    const domain = site.slice('sc-domain:'.length)
    return url.hostname === domain || url.hostname.endsWith(`.${domain}`)
  }).sort((a, b) => b.length - a.length)[0]
}

export async function inspectGoogleIndex(url: string, token: SearchConsoleToken, signal: AbortSignal): Promise<Inspection> {
  const inspectionUrl = new URL(url)
  inspectionUrl.hash = ''
  const sites = await googleRequest<{ siteEntry?: { siteUrl: string; permissionLevel: string }[] }>(
    'https://www.googleapis.com/webmasters/v3/sites', token, { signal },
  )
  const siteUrl = matchingProperty(sites.siteEntry ?? [], inspectionUrl)
  if (!siteUrl) return { state: 'unknown', detail: 'Your Google account has no verified Search Console property for this URL.' }

  const result = await googleRequest<{
    inspectionResult?: { indexStatusResult?: { verdict?: string; coverageState?: string } }
  }>('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', token, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ inspectionUrl: inspectionUrl.href, siteUrl, languageCode: 'en-US' }),
    signal,
  })
  const { verdict, coverageState } = result.inspectionResult?.indexStatusResult ?? {}
  if (verdict === 'PASS') return { state: 'indexed', detail: coverageState || 'Google confirms the URL is indexed.' }
  if (verdict === 'FAIL' || verdict === 'NEUTRAL') {
    return { state: 'excluded', detail: coverageState || 'Google reports the URL as excluded or invalid.' }
  }
  return { state: 'unknown', detail: 'Google did not return a definitive index status for this URL.' }
}
