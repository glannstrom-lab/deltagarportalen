// Röktest efter Mikaels ja 2026-12-28: KU1-frågan, AI-loggen, chefsvyn, rättade guider.
// Medlemskapet i KU1-steget är påhittat i webbläsaren; databasens nej är på riktigt.
// Sparar inget. Kör: node e2e/beslut-2026-12-28-rok.cjs <utkatalog>
const { chromium } = require('playwright')
const fs = require('fs'), path = require('path'), crypto = require('crypto')
const p = path.join(__dirname, '..', '.env.test.local')
if (fs.existsSync(p)) for (const l of fs.readFileSync(p, 'utf8').split(/\r?\n/)) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2] }
const BASE = process.env.PLAYWRIGHT_BASE_URL || 'https://www.jobin.se'
const UT = process.argv[2] || path.join(__dirname, 'screenshots', 'beslut-2026-12-28'); fs.mkdirSync(UT, { recursive: true })
let fel = 0
const steg = async (namn, f) => { try { console.log('OK ', namn, (await f()) ?? '') } catch (e) { fel++; console.log('FEL', namn, String(e.message).slice(0, 400)) } }
const krav = (v, m) => { if (!v) throw new Error(m) }
function totp(b32) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'; let bits = ''
  for (const c of b32.replace(/[\s=]/g, '').toUpperCase()) bits += A.indexOf(c).toString(2).padStart(5, '0')
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))
  const t = Buffer.alloc(8); t.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)))
  const h = crypto.createHmac('sha1', key).update(t).digest(); const o = h[19] & 15
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0')
}
async function login(s, email, pw) {
  await s.goto(BASE + '/#/login')
  const b = s.getByRole('button', { name: 'Endast nödvändiga' }); if (await b.isVisible({ timeout: 2500 }).catch(() => false)) await b.click()
  await s.fill('#email', email); await s.fill('#password', pw); await s.click('button[type="submit"]')
  await s.waitForTimeout(5000)
  const kod = s.locator('#mfa-grind-kod')
  if (await kod.isVisible().catch(() => false)) { await kod.fill(totp(process.env.TEST_CONSULTANT_TOTP_SECRET)); await s.getByRole('button', { name: /fortsätt|continue/i }).click(); await kod.waitFor({ state: 'hidden', timeout: 10000 }) }
  krav(!s.url().includes('/login'), 'kvar på login')
}
const ny = async (br) => (await br.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'sv-SE' })).newPage()

async function deltagare(br) {
  const d = await ny(br)
  await d.route('**/rest/v1/organization_members*', (r) => r.fulfill({ json: [{ id: 'x', org_id: 'x', user_id: 'x', role: 'konsulent', created_at: '2026-12-28', organizations: { id: 'x', name: 'Provkommun', kind: 'kommun', is_demo: false } }] }))
  await steg('KU1: inloggad deltagare', () => login(d, process.env.TEST_USER_EMAIL, process.env.TEST_USER_PASSWORD))
  await steg('KU1: frågan visas, databasen säger nej', async () => {
    await d.goto(BASE + '/#/oversikt')
    await d.getByRole('heading', { name: 'Arbetar du på Provkommun?' }).waitFor({ timeout: 15000 })
    const svar = d.waitForResponse((r) => r.url().includes('/rpc/godkann_konsulentroll'))
    await d.getByRole('button', { name: 'Ja, ge mig konsulentvyn' }).click()
    const kod = (await svar).status(); krav(kod === 403, 'väntade 403, fick ' + kod)
    const text = await d.getByRole('alert').filter({ hasText: 'Kontot är' }).textContent()
    await d.screenshot({ path: UT + '/ku1.png' }); return text
  })
}
async function chef(br) {
  const k = await ny(br); const dbfel = []
  k.on('response', (r) => { if (r.url().includes('/rest/v1/') && r.status() >= 400) dbfel.push(r.status() + ' ' + r.url().split('/rest/v1/')[1].slice(0, 80)) })
  await steg('chef: inloggad med tvåsteg', () => login(k, process.env.TEST_CONSULTANT_EMAIL, process.env.TEST_CONSULTANT_PASSWORD))
  await steg('chef: AI-loggen svarar', async () => {
    const svar = k.waitForResponse((r) => r.url().includes('/rpc/org_ai_logg'), { timeout: 25000 })
    await k.goto(BASE + '/#/consultant/settings')
    const r = await svar; krav(r.status() === 200, 'status ' + r.status())
    const j = await r.json(); krav(Array.isArray(j.anrop) && !JSON.stringify(j).includes('user_id'), 'fel form')
    await k.waitForTimeout(1500); await k.screenshot({ path: UT + '/ai-logg.png', fullPage: true }); return j.anrop.length + ' rader'
  })
  await steg('chef: översikten', async () => { await k.goto(BASE + '/#/consultant'); await k.waitForTimeout(6000); await k.screenshot({ path: UT + '/chef.png', fullPage: true }) })
  await steg('chef: inga databasfel', async () => krav(!dbfel.length, dbfel.join(' | ')))
}
async function guider(br) {
  const g = await ny(br)
  await steg('guiden om resor är rättad', async () => {
    const r = await g.goto(BASE + '/guider/resa-bort-som-arbetslos/'); krav(r.status() === 200, r.status())
    const beskrivning = await g.locator('meta[name="description"]').getAttribute('content'); krav(!/kassakort/i.test(beskrivning), beskrivning); return beskrivning
  })
}
;(async () => {
  const br = await chromium.launch()
  await Promise.all([deltagare(br), chef(br), guider(br)])
  await br.close(); console.log(fel ? fel + ' FEL' : 'ALLT OK'); process.exit(fel ? 1 : 0)
})()
