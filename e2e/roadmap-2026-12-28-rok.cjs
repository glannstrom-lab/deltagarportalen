// Röktest för roadmap-passet 2026-12-28: gästtestet, uppläsningen i krisstödet och på guiderna,
// chefsvyn och lägesbilden. Läser bara, sparar inget på kontona.
// Kör: PLAYWRIGHT_BASE_URL=http://localhost:3000 node e2e/roadmap-2026-12-28-rok.cjs <utkatalog>
const { chromium } = require('playwright')
const fs = require('fs'), path = require('path'), crypto = require('crypto')
const p = path.join(__dirname, '..', '.env.test.local')
if (fs.existsSync(p)) for (const l of fs.readFileSync(p, 'utf8').split(/\r?\n/)) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2] }
const BASE = process.env.PLAYWRIGHT_BASE_URL || 'https://www.jobin.se'
const UT = process.argv[2] || path.join(__dirname, 'screenshots', 'roadmap-2026-12-28'); fs.mkdirSync(UT, { recursive: true })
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
const kakor = async (s) => { const b = s.getByRole('button', { name: 'Endast nödvändiga' }); if (await b.isVisible({ timeout: 2500 }).catch(() => false)) await b.click() }
async function login(s, email, pw) {
  await s.goto(BASE + '/#/login'); await kakor(s)
  await s.fill('#email', email); await s.fill('#password', pw); await s.click('button[type="submit"]')
  await s.waitForTimeout(5000)
  const kod = s.locator('#mfa-grind-kod')
  if (await kod.isVisible().catch(() => false)) { await kod.fill(totp(process.env.TEST_CONSULTANT_TOTP_SECRET)); await s.getByRole('button', { name: /fortsätt|continue/i }).click(); await kod.waitFor({ state: 'hidden', timeout: 10000 }); console.log('    tvåstegskod godtagen') }
  krav(!s.url().includes('/login'), 'kvar på login')
}
const ny = async (br, mobil) => { const c = await br.newContext({ viewport: mobil ? { width: 375, height: 812 } : { width: 1440, height: 1000 }, locale: 'sv-SE' }); const s = await c.newPage(); s.konsol = []; s.on('pageerror', (e) => { if (!(BASE.includes('localhost') && e.message.includes("token '<'"))) s.konsol.push(e.message) }); return s }
;(async () => {
  const br = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] })
  const g = await ny(br, true); const poster = []
  g.on('request', (r) => { if (r.method() === 'POST' || r.method() === 'PATCH') poster.push(r.url()) })
  await steg('gäst: startsida', async () => { await g.goto(BASE + '/#/prova-yrkestest'); await kakor(g); await g.getByRole('button', { name: /Starta|Börja/ }).click() })
  await steg('gäst: alla frågor', async () => {
    let n = 0
    for (; n < 120; n++) {
      if (!(await g.getByRole('radiogroup').isVisible().catch(() => false))) break
      const r = g.getByRole('radio'); const antal = await r.count(); await r.nth(n % antal).click()
      if (n === 3) await g.reload()
      const nr = await g.locator('#gast-fraga').textContent()
      await g.locator('main button').last().click()
      await g.waitForFunction((x) => document.querySelector('#gast-fraga')?.textContent !== x, nr, { timeout: 5000 })
    }
    await g.getByRole('heading', { name: 'Yrken nära dina svar' }).waitFor({ timeout: 5000 }); await g.screenshot({ path: UT + '/gast-resultat.png', fullPage: true }); return n + ' frågor'
  })
  await steg('gäst: inga svar skickade', async () => { const x = poster.filter((u) => !/sentry|analytics|vitals|insights/i.test(u)); krav(!x.length, x.join(' ')) })
  await steg('gäst: spara leder till registrering', async () => { await g.getByRole('link', { name: /Spara ditt resultat/ }).click(); await g.waitForURL(/register/); krav(/prova-yrkestest/.test(decodeURIComponent(g.url())), g.url()); await g.waitForTimeout(1500); await g.screenshot({ path: UT + '/gast-registrera.png' }) })
  await steg('gäst: fel på sidan', async () => krav(!g.konsol.length, g.konsol.join('|')))

  for (const [sida, lank] of [['/verktyg/yrkestest/', true], ['/guider/a-kassa-lattlast/', false]]) await steg('publik ' + sida, async () => {
    const r = await g.goto(BASE + sida); krav(r.status() === 200, r.status()); if (lank) krav(await g.locator('a[href*="prova-yrkestest"]').count(), 'länk saknas')
  })

  const d = await ny(br, true)
  await steg('deltagare: inloggad', () => login(d, process.env.TEST_USER_EMAIL, process.env.TEST_USER_PASSWORD))
  await steg('krisstöd: klippet spelas', async () => {
    const h = []; d.on('response', (r) => { if (r.url().includes('/upplasning/')) h.push(r.status() + ' ' + r.url().split('/').pop()) })
    await d.goto(BASE + '/#/wellness/crisis'); await d.waitForTimeout(4000); await d.screenshot({ path: UT + '/kris.png', fullPage: true })
    await d.getByRole('button', { name: /Lyssna/ }).first().click(); await d.waitForTimeout(3000); await d.screenshot({ path: UT + '/kris-spelar.png' })
    krav(h.length, 'inget klipp hämtades'); krav(!(await d.getByRole('button', { name: /Pausa/ }).count() > 1), 'två röster samtidigt'); return h.join(', ')
  })
  await steg('deltagare: fel på sidan', async () => krav(!d.konsol.length, d.konsol.join('|')))

  const k = await ny(br, false); const aiAnrop = []
  k.on('request', (r) => { if (r.url().includes('/api/ai')) aiAnrop.push(r.postData()) }); const db = []
  k.on('response', async (r) => { if (r.url().includes('/rest/v1/') && r.status() >= 400) db.push(r.status() + ' ' + r.url().split('/rest/v1/')[1].slice(0, 160) + ' ' + (await r.text().catch(() => '')).slice(0, 160)) })
  await steg('konsulent: inloggad', () => login(k, process.env.TEST_CONSULTANT_EMAIL, process.env.TEST_CONSULTANT_PASSWORD))
  await kakor(k)
  await steg('chefsvyn', async () => { await k.goto(BASE + '/#/consultant'); await k.waitForTimeout(6000); await k.screenshot({ path: UT + '/chef.png', fullPage: true }); krav(!(await k.getByText('utan tvåstegsinloggning').count()), 'gammalt aal1-svar kvar efter tvåstegskoden'); return (await k.locator('h2,h3').allTextContents()).join(' | ').slice(0, 600) })
  await steg('deltagarsidan + visa vad som skickas', async () => {
    await k.goto(BASE + '/#/consultant/participants'); await k.waitForTimeout(4000)
    await k.getByRole('button', { name: /^Öppna/ }).first().click()
    await k.waitForTimeout(5000); await k.screenshot({ path: UT + '/deltagare.png', fullPage: true })
    await k.getByRole('button', { name: /vad som skickas/i }).first().click(); await k.waitForTimeout(2500); await k.screenshot({ path: UT + '/skickas.png', fullPage: true })
    krav(!aiAnrop.length, 'AI anropades av förhandsvisningen')
  })
  for (const f of ['settings', 'platser']) await steg('konsulent ' + f, async () => { await k.goto(BASE + '/#/consultant/' + f); await k.waitForTimeout(4000); await k.screenshot({ path: UT + '/' + f + '.png', fullPage: true }) })
  await steg('konsulent: databasfel', async () => krav(!db.length, [...new Set(db)].join('\n')))
  await steg('konsulent: fel på sidan', async () => krav(!k.konsol.length, k.konsol.join('|')))
  await br.close(); console.log(fel ? fel + ' FEL' : 'ALLT OK'); process.exit(fel ? 1 : 0)
})()
