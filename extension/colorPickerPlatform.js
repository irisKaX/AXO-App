// Workaround for #44, shared by the Chrome worker and the standalone AXO UI.
const client = /** @type {Navigator & {userAgentData?: {platform: string}}} */ (navigator)
export const macColorPickerDisabled = /^mac/i.test(client.platform) ||
  /^mac/i.test(client.userAgentData?.platform ?? '') || /Macintosh/i.test(client.userAgent)
export const macColorPickerMessage = 'Nativní pipeta je na macOS dočasně vypnutá.'
