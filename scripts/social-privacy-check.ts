// Runs on a synthetic page in the Chrome harness, isolated from the extension's own database.
import { collectMetadata } from '../extension/collect.js'
import { collectRendered, readPage } from '../src/core/collector/collector'
import { database } from '../src/core/data/database'
import { archive, planTransfer } from '../src/core/data/transfer'

export async function inspect() {
  const base = 'https://cdn.example.test/photo.png'
  document.head.innerHTML = `
    <meta property="og:image" content="${base}?field=data#private-fragment">
    <meta property="og:image" content="${base}?w=320&amp;token=private-query">
    <meta property="og:image:secure_url" content="${base}?sig=private-signature">
    <meta name="OG:IMAGE:URL" content="https://private-user:pass@cdn.example.test/photo.png">
    <meta property="og:image" content="${base}?field=private-field">
    <meta property="og:image" content="${base}?w=320&amp;h=180">
    <meta property="og:url" content="  https://example.test/a?token=private-page">
    <meta property="og:image:width" content="320">`
  document.body.innerHTML = `<section class="d3-tariff" id="tariff-a12345">
    <h2 class="d3-tariff__title">Public</h2><div class="d3-tariff__price-block"><strong>349 Kč</strong></div>
    <form><input value="private-input"><div class="d3-tariff__feature__item">private-form</div></form></section>`
  const capture = await collectMetadata(location.href)
  if (!capture) throw new Error('Missing capture')
  const result = await collectRendered(capture, Date.now())
  const db = await database()
  const records = await db.collections.toArray()
  const previous = records.find(r => r.url === capture.url)
  if (!previous?.data) throw new Error('Missing stored evidence')
  const stored = JSON.stringify(records)
  const unsafe = /private-|field=data|w=320/
  // Simulate data already present in an earlier review profile, before export or reading history.
  const legacy = { ...previous.data, openGraph: [
    { name: 'og:image', content: base + '?token=private-old#private-fragment', exact: true },
    { name: 'og:image:url', content: base + '?signature=private-signed' },
  ] }
  await db.collections.put({ ...previous, data: legacy })
  const history = await readPage(capture.url)
  const transfer = await archive(await planTransfer(), [])
  await db.collections.put(previous)
  return {
    active: capture.openGraph.map(tag => [tag.content, 'exact' in tag ? tag.exact : null]),
    publicPrice: capture.offerCards.some(card => card.prices.some(price => price.current === '349 Kč')),
    privateData: JSON.stringify(capture).includes('private-'),
    stored: unsafe.test(stored) || unsafe.test(JSON.stringify(result)),
    history: unsafe.test(JSON.stringify(history)),
    transferred: unsafe.test(transfer),
  }
}
