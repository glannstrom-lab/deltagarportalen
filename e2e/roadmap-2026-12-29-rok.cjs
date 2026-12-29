// Röktest för roadmap-passet 2026-12-29: driftstatus, CV utan konto, uppläsning på guider,
// och konsulentens journal, presentation och månadsunderlag.
// Sparar inget: skrivande databasanrop besvaras i webbläsaren.
// Kör: node e2e/roadmap-2026-12-29-rok.cjs <utkatalog>   (BASE via PLAYWRIGHT_BASE_URL)
const { chromium } = require('playwright')
const fs = require('fs'), path = require('path')
const p = path.join(__dirname, '..', '.env.test.local')
if (fs.existsSync(p)) for (const l of fs.readFileSync(p, 'utf8').split(/\r?\n/)) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2] }
const BASE = process.env.PLAYWRIGHT_BASE_URL || 'https://www.jobin.se'
const UT = process.argv[2] || path.join(__dirname, 'screenshots', 'roadmap-2026-12-29'); fs.mkdirSync(UT, { recursive: true })
let fel = 0
const steg = async (namn, f) => { try { console.log('OK ', namn, (await f()) ?? '') } catch (e) { fel++; console.log('FEL', namn, String(e.message).slice(0, 400)) } }
const krav = (v, m) => { if (!v) throw new Error(m) }
const sidledes = (s) => s.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
async function ny(br, bredd, hojd, colorScheme = 'light') {
  const ctx = await br.newContext({ viewport: { width: bredd, height: hojd }, locale: 'sv-SE', colorScheme })
  await ctx.route(/supabase\.co\/rest\//, (r) => ['GET', 'HEAD', 'OPTIONS'].includes(r.request().method()) || r.request().url().includes('/rpc/') ? r.continue() : r.fulfill({ status: 200, json: [] }))
  await ctx.addInitScript((m) => { localStorage.setItem('jobin_cookie_consent', 'true'); if (m) document.addEventListener('DOMContentLoaded', () => document.documentElement.classList.add('dark')) }, colorScheme === 'dark')
  const s = await ctx.newPage(); s.krascher = []; s.on('pageerror', (e) => { if (!(BASE.includes('localhost') && e.message.includes("token '<'"))) s.krascher.push(e.message) }); return s
}

async function publikt(br, namn, bredd, hojd, tema) {
  const s = await ny(br, bredd, hojd, tema)
  await steg(namn + ' driftstatus', async () => {
    await s.goto(BASE + '/#/driftstatus'); await s.locator('h1').waitFor(); await s.waitForTimeout(3500)
    await s.screenshot({ path: `${UT}/drift-${namn}.png`, fullPage: true })
    krav((await sidledes(s)) <= 0, 'sidledsscroll'); return (await s.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 220)
  })
  await steg(namn + ' CV utan konto', async () => {
    await s.goto(BASE + '/#/prova-cv')
    await s.getByLabel('Förnamn').fill('Test'); await s.getByLabel('Efternamn').fill('Testsson')
    await s.screenshot({ path: `${UT}/cv1-${namn}.png`, fullPage: true })
    const nasta = s.getByRole('button', { name: 'Nästa', exact: true })
    await nasta.click(); await s.getByLabel('Jobb eller yrkesroll').fill('Lagerarbetare'); await nasta.click()
    await s.getByRole('button', { name: 'Lägg till ett jobb' }).click(); await s.getByLabel('Jobbtitel').fill('Plockare'); await nasta.click()
    await s.getByRole('button', { name: 'Visa mitt CV' }).click()
    await s.getByRole('button', { name: 'Skriv ut' }).waitFor(); await s.waitForTimeout(1200)
    await s.screenshot({ path: `${UT}/cv2-${namn}.png`, fullPage: true })
    krav((await sidledes(s)) <= 0, 'sidledsscroll'); krav((await s.locator('main').innerText()).includes('Plockare'), 'jobbet syns inte')
    await s.reload(); await s.waitForTimeout(1500); krav(/Testsson/.test(await s.locator('main').innerHTML()) || (await s.getByLabel('Efternamn').inputValue().catch(() => '')) === 'Testsson', 'utkastet försvann vid omladdning')
  })
  await steg(namn + ' inga krascher', async () => krav(!s.krascher.length, s.krascher.join(' | ')))
}

async function guide(br) {
  const s = await ny(br, 1280, 900)
  await steg('guide: klippet spelas', async () => {
    const r = await s.goto(BASE + '/guider/lattsvenska-vad-ar-cv/'); krav(r.status() === 200, r.status())
    const url = (await s.content()).match(/upplasning\/lattsvenska-vad-ar-cv-sv\.mp3[^"']*/)?.[0]; krav(url, 'inget klipp på sidan')
    const m = await s.request.get(BASE + '/' + url); krav(m.status() === 200 && /audio/.test(m.headers()['content-type']), m.status() + ' ' + m.headers()['content-type'])
    return url
  })
  await steg('guide: knappen går till CV utan konto', async () => { await s.goto(BASE + '/guider/cv-grunder/'); krav(await s.locator('a[href*="prova-cv"]').count(), 'ingen länk') })
}

async function konsulent(br) {
  const k = await ny(br, 1440, 1000); const dbfel = []
  k.on('response', (r) => { if (r.url().includes('/rest/v1/') && r.status() >= 400) dbfel.push(r.status() + ' ' + r.url().split('/rest/v1/')[1].slice(0, 90)) })
  await steg('konsulent: inloggad', async () => {
    await k.goto(BASE + '/#/login'); await k.fill('#email', process.env.DEMO_CONSULTANT_EMAIL); await k.fill('#password', process.env.DEMO_CONSULTANT_PASSWORD); await k.click('button[type="submit"]')
    await k.waitForURL((u) => !String(u).includes('/login'), { timeout: 20000 })
  })
  let lank
  await steg('konsulent: deltagarlistan', async () => {
    await k.goto(BASE + '/#/consultant/participants'); await k.getByText('Anna Exempel').filter({ visible: true }).first().click({ timeout: 20000 }); await k.waitForURL(/participants\/[0-9a-f-]{36}/); lank = k.url().split('?')[0]
  })
  await steg('konsulent: journalen med sökning', async () => {
    await k.goto(lank + '?flik=journal'); await k.reload()
    const falt = k.getByLabel('Sök i journalen'); await falt.waitFor({ timeout: 20000 }); await falt.fill('och'); await falt.press('Enter')
    await k.getByRole('status').filter({ hasText: /träff/i }).waitFor({ timeout: 15000 }); await k.screenshot({ path: UT + '/journal.png', fullPage: true })
  })
  await steg('konsulent: månadsunderlaget', async () => { await k.goto(BASE + '/#/consultant/analytics'); const val = k.getByLabel('Deltagare', { exact: true }); await val.waitFor({ timeout: 20000 }); await val.selectOption({ label: await val.locator('option', { hasText: 'Anna Exempel' }).first().innerText() }); await k.waitForTimeout(4000); await k.screenshot({ path: UT + '/underlag.png' }) })
  await steg('konsulent: inga databasfel eller krascher', async () => krav(!dbfel.length && !k.krascher.length, [...dbfel, ...k.krascher].join(' | ')))
}

;(async () => {
  const br = await chromium.launch()
  await Promise.all([publikt(br, 'mobil', 375, 740, 'light'), publikt(br, 'mork', 1280, 900, 'dark'), guide(br), konsulent(br)])
  await br.close(); console.log(fel ? fel + ' FEL' : 'ALLT OK'); process.exit(fel ? 1 : 0)
})()
