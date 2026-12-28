/*
 * Förinspelad uppläsning på guidesidorna (AIX30). Används i stället för
 * lyssna.js på de sidor som har ett aktuellt klipp. Samma knappar.
 *
 * Skrivs till dist/guider/lyssna-klipp.js av prerender-guides.cjs.
 */
(function () {
  var ruta = document.getElementById('lyssna')
  var knapp = document.getElementById('lyssna-knapp')
  var stopp = document.getElementById('lyssna-stopp')
  if (!ruta || !knapp || !stopp || !window.Audio) return
  var status = ruta.querySelector('.lyssna-status')
  var ljud = new Audio()
  ljud.preload = 'none'
  ljud.src = ruta.getAttribute('data-klipp')

  ruta.hidden = false
  var lage = 'stopp'

  function satt(nytt, meddelande) {
    lage = nytt
    knapp.textContent = nytt === 'spelar' ? 'Pausa' : nytt === 'pausad' ? 'Fortsätt' : 'Lyssna på texten'
    stopp.hidden = nytt === 'stopp'
    status.textContent = meddelande || ''
  }

  function fel() {
    satt('stopp', 'Uppläsningen kunde inte startas.')
  }

  knapp.addEventListener('click', function () {
    if (lage === 'spelar') {
      ljud.pause()
      satt('pausad', 'Pausad.')
      return
    }
    satt('spelar', 'Läser upp texten. Datorröst.')
    var p = ljud.play()
    if (p && p.catch) p.catch(fel)
  })

  stopp.addEventListener('click', function () {
    ljud.pause()
    ljud.currentTime = 0
    satt('stopp')
  })

  ljud.addEventListener('ended', function () { satt('stopp') })
  ljud.addEventListener('error', fel)
})()
