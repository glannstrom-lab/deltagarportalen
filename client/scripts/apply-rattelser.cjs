#!/usr/bin/env node
/**
 * Skriver exakta textbyten (fore -> efter) till prod-tabellen `articles`.
 *
 * Tar en fil i content/rattelser/: [{ slug, falt, fore, efter, kalla }].
 * Fält: title, summary, content, title_en, summary_en, content_en, checklist
 * (för checklist är fore/efter hela punktens text).
 *
 *   node scripts/apply-rattelser.cjs content/rattelser/<fil>.json                   # torrkörning
 *   node scripts/apply-rattelser.cjs content/rattelser/<fil>.json --skriv --yes     # prod, efter Mikaels ja
 *   node scripts/apply-rattelser.cjs content/rattelser/<fil>.json --rollback --skriv --yes
 *
 * Säkerhet: varje `fore` måste finnas exakt en gång i prod, annars skrivs
 * ingenting. Originalen sparas i content/rattelser/_backup-<fil> före skrivning.
 * Alla UPDATE går i en transaktion och kräver att fälten är oförändrade sedan
 * läsningen. Utfallet läses tillbaka. Efteråt: `npm run content:refresh`.
 */
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { execFileSync } = require('node:child_process')
const { markdownToPlain } = require('./lib/markdown.cjs')

const FALT = ['title', 'summary', 'content', 'title_en', 'summary_en', 'content_en', 'checklist']
const TAGG = '$jobin_ratt$'
const REPO_ROOT = path.join(__dirname, '..', '..')
const arg = process.argv.slice(2)
const fil = arg.find((a) => !a.startsWith('--'))
const skriv = arg.includes('--skriv')
const stopp = (m) => { console.error(m); process.exit(1) }
if (!fil) stopp('Ange en fil i content/rattelser/.')
if (skriv && !arg.includes('--yes')) stopp('Skrivning till prod kräver --yes, och Mikaels ja.')
const BACKUP = path.join(path.dirname(fil), `_backup-${path.basename(fil)}`)

function kor(sql, flaggor) {
  const tmp = path.join(os.tmpdir(), `rattelser-${process.pid}.sql`)
  fs.writeFileSync(tmp, sql, 'utf8')
  try {
    const ut = execFileSync(`npx supabase db query --linked ${flaggor} -f "${tmp}" --output json`, {
      cwd: REPO_ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, shell: true, stdio: ['ignore', 'pipe', 'pipe'],
    })
    const i = ut.indexOf('{')
    return i === -1 ? [] : JSON.parse(ut.slice(i)).rows ?? []
  } finally { fs.unlinkSync(tmp) }
}
const cit = (s) => (String(s).includes(TAGG) ? stopp('Texten innehåller citattaggen.') : `${TAGG}${s}${TAGG}`)
const sqlVarde = (falt, v) => (v == null ? 'NULL' : falt === 'checklist' ? `${cit(JSON.stringify(v))}::jsonb` : cit(v))
const las = (slugs) => new Map(kor(
  `SELECT slug, reading_time, ${FALT.join(', ')} FROM articles WHERE slug IN (${slugs.map(cit).join(',')});`, '--read-only',
).map((r) => [r.slug, r]))
const lika = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)
const radslut = (s, i) => (i.includes('\r\n') ? s.replace(/\r?\n/g, '\r\n') : s)

function uppdatera(slug, fran, till) {
  const andrat = [...FALT, 'reading_time'].filter((f) => !lika(fran[f], till[f]))
  if (!andrat.length) return ''
  const v = (f, o) => (f === 'reading_time' ? o[f] ?? 'NULL' : sqlVarde(f, o[f]))
  return `UPDATE articles SET ${andrat.map((f) => `${f} = ${v(f, till)}`).join(', ')}, updated_at = now() WHERE slug = ${cit(slug)} AND ${andrat.map((f) => `${f} IS NOT DISTINCT FROM ${v(f, fran)}`).join(' AND ')};
GET DIAGNOSTICS n = ROW_COUNT; IF n <> 1 THEN RAISE EXCEPTION 'raden har ändrats sedan läsningen'; END IF;`
}
function skrivOchLasTillbaka(par) {
  const satser = par.map(([s, a, b]) => uppdatera(s, a, b)).filter(Boolean)
  if (!satser.length) return console.log('Inget att skriva.')
  kor(`DO $jobin_block$ DECLARE n int; BEGIN\n${satser.join('\n')}\nEND $jobin_block$;`, '--yes')
  const nu = las(par.map(([s]) => s))
  const fel = par.flatMap(([s, , b]) => FALT.filter((f) => !lika(nu.get(s)?.[f], b[f])).map((f) => `${s}.${f}`))
  if (fel.length) stopp(`Prod stämmer inte efter skrivning: ${fel.join(', ')}`)
  console.log(`Skrivet och läst tillbaka: ${satser.length} artiklar. Kör npm run content:refresh.`)
}

if (arg.includes('--rollback')) {
  if (!fs.existsSync(BACKUP)) stopp('Ingen backup.')
  const b = JSON.parse(fs.readFileSync(BACKUP, 'utf8'))
  if (!skriv) { console.log(`Skulle återställa ${b.length} artiklar.`); process.exit(0) }
  const nu = las(b.map((a) => a.slug))
  skrivOchLasTillbaka(b.map((a) => [a.slug, nu.get(a.slug), a]))
  process.exit(0)
}

const rader = JSON.parse(fs.readFileSync(fil, 'utf8'))
const slugs = [...new Set(rader.map((r) => r.slug))]
const prod = las(slugs)
const nytt = new Map([...prod].map(([s, r]) => [s, structuredClone(r)]))
const problem = []
for (const [i, r] of rader.entries()) {
  const a = nytt.get(r.slug)
  const vid = `#${i} ${r.slug} [${r.falt}]`
  if (!a) { problem.push(`${vid}: finns inte i prod`); continue }
  if (!FALT.includes(r.falt)) { problem.push(`${vid}: okänt fält`); continue }
  if (r.falt === 'checklist') {
    const traff = (a.checklist ?? []).filter((p) => (p.text ?? p) === r.fore)
    if (traff.length !== 1) { problem.push(`${vid}: punkten finns ${traff.length} gånger`); continue }
    a.checklist = a.checklist.map((p) => ((p.text ?? p) !== r.fore ? p : typeof p === 'string' ? r.efter : { ...p, text: r.efter }))
    continue
  }
  const fore = radslut(r.fore, a[r.falt] ?? '')
  const n = (a[r.falt] ?? '').split(fore).length - 1
  if (n !== 1) { problem.push(`${vid}: "fore" finns ${n} gånger`); continue }
  a[r.falt] = a[r.falt].replace(fore, () => radslut(r.efter, a[r.falt]))
}
if (problem.length) stopp(`Inget skrivet:\n  ${problem.join('\n  ')}`)
for (const [s, a] of nytt) {
  if (lika(a.content, prod.get(s).content) && lika(a.checklist, prod.get(s).checklist)) continue
  const text = `${markdownToPlain(a.content)} ${(a.checklist ?? []).map((p) => p.text ?? p).join(' ')}`
  a.reading_time = Math.max(1, Math.round(text.split(/\s+/).filter(Boolean).length / 200))
}
for (const s of slugs) {
  const a = prod.get(s), b = nytt.get(s)
  console.log(`${s}: ${[...FALT, 'reading_time'].filter((f) => !lika(a[f], b[f])).map((f) => (f === 'reading_time' ? `lästid ${a[f]}→${b[f]}` : /title|summary/.test(f) ? `${f} (${b[f].length} tecken)` : f)).join(', ')}`)
}
console.log(`${rader.length} rättelser i ${slugs.length} artiklar stämmer mot prod.`)
if (!skriv) { console.log('Torrkörning.'); process.exit(0) }
if (!fs.existsSync(BACKUP)) fs.writeFileSync(BACKUP, JSON.stringify([...prod.values()], null, 2) + '\n')
skrivOchLasTillbaka(slugs.map((s) => [s, prod.get(s), nytt.get(s)]))
