/**
 * TT5: förhämta appens startpaket från de publika sidorna.
 *
 * Guiden väger ~27 kB, appen ~500 kB. När sidan är klar och webbläsaren ledig
 * hämtas startpaketet i förväg, så att klicket till formuläret går fortare.
 * Aldrig vid Save-Data eller 2g — datamängden är läsarens pengar.
 *
 * Filnamnen är hashade och läses därför ur det byggda index.html. CSP:n tillåter
 * skriptet ('unsafe-inline') och hämtningen ('self'), se client/vercel.json.
 */

/** Skript, modulepreload och stylesheet från det egna /assets/. */
function startpaket(indexHtml) {
  const urls = []
  for (const [tagg] of String(indexHtml).matchAll(/<(?:script|link)\b[^>]*>/g)) {
    const arPaket = /^<script[^>]*type="module"/.test(tagg) || /rel="(?:modulepreload|stylesheet)"/.test(tagg)
    const m = /(?:src|href)="(\/assets\/[^"]+\.(?:js|css))"/.exec(tagg)
    if (arPaket && m && !urls.includes(m[1])) urls.push(m[1])
  }
  return urls
}

/** Inline-skriptet. Tom sträng utan filer — hellre inget än en gissad adress. */
function forhamtningsskript(urls) {
  if (!urls.length) return ''
  return `<script>(function(){
var c=navigator.connection;
if(c&&(c.saveData||/2g$/.test(c.effectiveType||'')))return;
function hamta(){${JSON.stringify(urls)}.forEach(function(u){
var l=document.createElement('link');l.rel='prefetch';l.href=u;document.head.appendChild(l);});}
window.addEventListener('load',function(){
if(window.requestIdleCallback)requestIdleCallback(hamta);else setTimeout(hamta,2000);});
})();</script>
`
}

module.exports = { startpaket, forhamtningsskript }
