/**
 * Hämtar fråga × sida (28 dagar, paginerat) för sc-domain:jobin.se.
 * Användning: node docs/gsc/hamta-fragor-sida.mjs docs/gsc
 * Skriver jobin-fragor-sida-<datum>.json och skriver ut totalerna per sida.
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'

const SITE = 'sc-domain:jobin.se'
const PROJEKT = 'claude-analytics-508619'
const UT = process.argv[2] || '.'
const token = execFileSync('gcloud', ['auth', 'application-default', 'print-access-token'], { encoding: 'utf8', shell: true }).trim()

async function fraga(body) {
  const r = await fetch(`https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE)}/searchAnalytics/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'x-goog-user-project': PROJEKT, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const j = await r.json()
  if (!r.ok) throw new Error(`${r.status}: ${JSON.stringify(j).slice(0, 400)}`)
  return j.rows || []
}
const dag = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10)
const BAS = { startDate: dag(30), endDate: dag(3) }
const rader = []
for (let start = 0; ; start += 25000) {
  const r = await fraga({ ...BAS, dimensions: ['query', 'page'], rowLimit: 25000, startRow: start })
  rader.push(...r)
  if (r.length < 25000) break
}
const sidor = await fraga({ ...BAS, dimensions: ['page'], rowLimit: 2000 })
const fil = `${UT}/jobin-fragor-sida-${dag(0)}.json`
fs.writeFileSync(fil, JSON.stringify({ period: BAS, rader, sidor }, null, 1), 'utf8')
const tot = sidor.reduce((a, s) => ({ e: a.e + s.impressions, k: a.k + s.clicks }), { e: 0, k: 0 })
console.log(`${fil}: ${rader.length} fråga×sida, ${sidor.length} sidor, period ${BAS.startDate}..${BAS.endDate}`)
console.log(`Totalt ${tot.e} exponeringar, ${tot.k} klick`)
