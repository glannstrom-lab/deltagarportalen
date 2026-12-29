// Röktest för tillgänglighetsgenomgången 2026-12-29 (KC18, förarbete).
// Deltagarens huvudväg med tangentbord mot prod. Läser .env.test.local.
// Sparar och skickar inget: alla skrivande anrop mot databasen och /api/ besvaras i webbläsaren.
// Kör: node e2e/a11y-huvudvag-2026-12-29.cjs   (under två minuter; BASE via PLAYWRIGHT_BASE_URL)
// Detta är INTE ett prov med skärmläsare. NVDA och VoiceOver återstår.
const { chromium } = require('playwright')
const fs = require('fs'), path = require('path')
const env = path.join(__dirname, '..', '.env.test.local')
if (fs.existsSync(env)) for (const l of fs.readFileSync(env, 'utf8').split(/\r?\n/)) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m && !process.env[m[1]]) process.env[m[1]] = m[2] }
const BASE = process.env.PLAYWRIGHT_BASE_URL || 'https://www.jobin.se'

let fel = 0
const steg = async (namn, f) => { try { await f(); console.log('OK ', namn) } catch (e) { fel++; console.log('FEL', namn, '—', String(e.message).split('\n')[0].slice(0, 200)) } }
const krav = (v, m) => { if (!v) throw new Error(m) }

async function sida(br, bredd, hojd, lagring, samtycke = true) {
  const ctx = await br.newContext({ viewport: { width: bredd, height: hojd }, locale: 'sv-SE', reducedMotion: 'reduce', storageState: lagring })
  await ctx.route(/supabase\.co\/(rest|storage|functions)\/|\/api\//, (r) => {
    const m = r.request().method()
    if (['GET', 'HEAD', 'OPTIONS'].includes(m) || /\/rpc\/(get_|org_|has_|is_|list_|my_)/.test(r.request().url())) return r.continue()
    return r.fulfill({ status: 200, json: [] })
  })
  await ctx.addInitScript((s) => {
    if (s) localStorage.setItem('jobin_cookie_consent', 'true')
    localStorage.setItem('cv-onboarding-completed', 'true')
  }, samtycke)
  const s = await ctx.newPage()
  s.setDefaultTimeout(9000)
  s.setDefaultNavigationTimeout(45000) // första laddningen mot en dev-server kompilerar
  return s
}
const ga = async (s, rutt, vanta) => {
  await s.goto(BASE + '/#' + rutt)
  await s.reload()
  if (vanta) await s.locator(vanta).filter({ visible: true }).first().waitFor({ timeout: 15000 })
  await s.waitForTimeout(700)
}
const fokus = (s) => s.evaluate(() => { const e = document.activeElement; return !e || e === document.body ? 'BODY' : (e.getAttribute('aria-label') || e.innerText || e.id || e.tagName).trim().slice(0, 40) })
const enter = async (s, l) => { const m = l.filter({ visible: true }).first(); await m.focus(); await s.keyboard.press('Enter'); await s.waitForTimeout(700) }
const sidledes = (s) => s.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)

;(async () => {
  const br = await chromium.launch()

  // Utloggad
  const ut = await sida(br, 375, 740, undefined, false)
  await steg('startsidan 375: stängd mobilmeny går inte att tabba in i', async () => {
    await ut.goto(BASE + '/')
    await ut.getByRole('button', { name: /öppna meny/i }).focus()
    await ut.keyboard.press('Tab')
    const osynlig = await ut.evaluate(() => { let e = document.activeElement; while (e) { if (+getComputedStyle(e).opacity === 0) return true; e = e.parentElement } return false })
    krav(!osynlig, 'fokus på osynlig länk: ' + (await fokus(ut)))
  })
  await steg('startsidan: har ett main-landmärke', async () => krav((await ut.locator('main').count()) === 1, 'saknar <main>'))
  await steg('inloggningen: kakbannern skymmer inte fokus (scroll-padding)', async () => {
    await ga(ut, '/login', '#email')
    await ut.locator('[data-cookie-banner]').waitFor()
    krav(await ut.evaluate(() => !!document.documentElement.style.scrollPaddingBottom), 'ingen scroll-padding medan bannern syns')
  })

  // Inloggad
  const inl = await sida(br, 1440, 900)
  await inl.goto(BASE + '/#/login')
  await inl.fill('#email', process.env.TEST_USER_EMAIL)
  await inl.fill('#password', process.env.TEST_USER_PASSWORD)
  await inl.press('#password', 'Enter')
  await inl.waitForFunction(() => !location.hash.includes('/login'), null, { timeout: 20000 })
  await inl.waitForTimeout(2500)
  const lagring = await inl.context().storageState()
  const s = inl

  await steg('krisstöd: fokus in i dialogen, Escape tillbaka till knappen', async () => {
    await ga(s, '/oversikt', 'h1')
    await enter(s, s.getByRole('button', { name: /öppna stöd och hjälp/i }))
    krav(await s.evaluate(() => !!document.activeElement.closest('[role=dialog]')), 'fokus utanför dialogen')
    await s.keyboard.press('Escape'); await s.waitForTimeout(500)
    krav(/stöd och hjälp/i.test(await fokus(s)), 'fokus hamnade på ' + (await fokus(s)))
  })
  await steg('profilmenyn: Escape stänger och ger fokus tillbaka', async () => {
    await enter(s, s.getByRole('button', { name: /min profil/i }))
    await s.keyboard.press('Tab'); await s.keyboard.press('Escape'); await s.waitForTimeout(400)
    krav((await s.getByRole('link', { name: /visa profil/i }).count()) === 0, 'menyn står kvar')
    krav(/min profil/i.test(await fokus(s)), 'fokus på ' + (await fokus(s)))
  })
  await steg('min vecka: fokus kvar efter veckobyte', async () => {
    await ga(s, '/min-vecka', '#min-vecka-remsa')
    await enter(s, s.getByRole('button', { name: 'Nästa vecka' }))
    await s.locator('#min-vecka-remsa').waitFor(); await s.waitForTimeout(600)
    krav((await fokus(s)) === 'Nästa vecka', 'fokus på ' + (await fokus(s)))
  })
  await steg('cv: fokus tillbaka efter stängd bekräftelse', async () => {
    await ga(s, '/cv', 'h1')
    await enter(s, s.getByRole('button', { name: /fyll i med exempeldata/i }))
    await s.getByRole('dialog').waitFor()
    await s.keyboard.press('Escape'); await s.waitForTimeout(500)
    krav(/exempeldata/i.test(await fokus(s)), 'fokus på ' + (await fokus(s)))
  })
  await steg('sök jobb: Escape stänger sökförslagen', async () => {
    await ga(s, '/job-search', '#job-search-input')
    await s.fill('#job-search-input', 'lager')
    await s.locator('#job-search-suggestions').waitFor()
    await s.keyboard.press('Escape'); await s.waitForTimeout(400)
    krav((await s.locator('#job-search-suggestions').count()) === 0, 'listan står kvar')
  })
  await steg('sök jobb: öppna annons med tangentbord, stäng, fokus tillbaka', async () => {
    const titel = s.locator('h3 button').first()
    const namn = (await titel.innerText()).trim().slice(0, 40)
    await enter(s, s.locator('h3 button'))
    await s.getByRole('dialog').waitFor()
    await s.keyboard.press('Escape'); await s.waitForTimeout(500)
    krav((await fokus(s)) === namn, 'fokus på ' + (await fokus(s)))
  })
  await steg('ansökningar: "Ny ansökan" öppnas, Escape tillbaka', async () => {
    await ga(s, '/applications', 'h1')
    await enter(s, s.getByRole('button', { name: /ny ansökan/i }))
    await s.getByRole('dialog').waitFor()
    await s.keyboard.press('Escape'); await s.waitForTimeout(500)
    krav(/ny ansökan/i.test(await fokus(s)), 'fokus på ' + (await fokus(s)))
  })
  await steg('min konsulent: meddelandefältet nås från "Skriv"', async () => {
    await ga(s, '/my-consultant', 'textarea')
    await enter(s, s.getByRole('button', { name: 'Skriv', exact: true }))
    krav(await s.evaluate(() => document.activeElement.tagName === 'TEXTAREA'), 'fokus på ' + (await fokus(s)))
  })
  await steg('hjälp: "Gå till …" säger vart länken går', async () => {
    await ga(s, '/help', 'h1')
    const par = await s.locator('main a', { hasText: /^Gå till / }).evaluateAll((a) => a.map((x) => [x.textContent.trim(), x.getAttribute('href')]))
    const namn = new Map()
    for (const [n, h] of par) { krav((namn.get(n) ?? h) === h, `"${n}" går till både ${namn.get(n)} och ${h}`); namn.set(n, h) }
    krav(par.length > 0, 'inga länkar hittades')
  })

  // Smal skärm: 375 (mobil) och 320 (400 % zoom)
  for (const [bredd, hojd] of [[375, 740], [320, 640]]) {
    const m = await sida(br, bredd, hojd, lagring)
    await steg(`${bredd} px: ingen sidledsscroll på huvudvägen`, async () => {
      const breda = []
      for (const r of ['/oversikt', '/cv', '/job-search', '/applications', '/my-consultant', '/help']) {
        await ga(m, r, 'h1'); await m.waitForTimeout(1500)
        const o = await sidledes(m); if (o > 0) breda.push(`${r} +${o}`)
      }
      krav(!breda.length, breda.join(', '))
    })
    await m.context().close()
  }

  await br.close()
  console.log(fel ? `${fel} FEL` : 'ALLT OK')
  process.exit(fel ? 1 : 0)
})().catch((e) => { console.log('FEL', String(e.message).slice(0, 200)); process.exit(1) })
