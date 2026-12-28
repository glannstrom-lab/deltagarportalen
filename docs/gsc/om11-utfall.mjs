/**
 * OM11-2: utfallet av innehållsomgång 11 (2026-11-04).
 * Hämtar fråga × sida och sidsummor för tre fönster och sparar dem.
 * Användning: node docs/gsc/om11-utfall.mjs docs/gsc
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
async function alla(body) {
  const rader = []
  for (let startRow = 0; ; startRow += 25000) {
    const r = await fraga({ ...body, rowLimit: 25000, startRow })
    rader.push(...r)
    if (r.length < 25000) return rader
  }
}

const FONSTER = {
  fore: { startDate: '2026-10-07', endDate: '2026-11-03' },   // 28 dagar före slipningen
  ren: { startDate: '2026-11-07', endDate: '2026-11-27' },    // 21 dagar efter, före nästa slipvågor
  efter: { startDate: '2026-11-28', endDate: '2026-12-25' },  // senaste 28 dagarna
}
const ut = {}
for (const [namn, f] of Object.entries(FONSTER)) {
  ut[namn] = { period: f, rader: await alla({ ...f, dimensions: ['query', 'page'] }), sidor: await alla({ ...f, dimensions: ['page'] }) }
  console.log(namn, ut[namn].rader.length, ut[namn].sidor.length)
}
fs.writeFileSync(`${UT}/jobin-om11-utfall-2026-12-28.json`, JSON.stringify(ut), 'utf8')
