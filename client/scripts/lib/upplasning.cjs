/**
 * Förinspelade uppläsningsklipp på byggsidan (AIX30).
 *
 * Samma villkor som i appen (src/data/upplasningar.ts): klippet används bara
 * om hashen av texten är den som gällde vid inspelningen. Ändras texten
 * faller sidan tillbaka på webbläsarens röst i stället för att läsa gammal text.
 */
const data = require('../../src/data/upplasningar.json')

/** FNV-1a, 32 bitar. Radslut och yttre blanksteg räknas inte. */
function kallhash(text) {
  const s = String(text || '').replace(/\r\n/g, '\n').trim()
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

function hittaKlipp(nyckel, kalltext) {
  const klipp = data.klipp[nyckel]
  return klipp && klipp.hash === kallhash(kalltext) ? klipp : null
}

module.exports = { kallhash, hittaKlipp }
