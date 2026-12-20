/* Visitor analytics (Amy, 2026-12-19): Contentsquare (formerly Hotjar) session recordings and heatmaps,
   and Google Analytics 4 (property G-TJFNXQW0Z5, the same one the old WordPress site reported to).
   Both load on the live site only, and never for Amy:
   - never on the local preview (localhost / 127.0.0.1);
   - never in a browser Amy has marked as hers: open any page once with ?me (undo with ?me=off).
     Remembered in localStorage "ad-me". Do it once per browser and per phone.
   The fish chat window is masked in recordings (data-cs-mask / data-hj-suppress on the panel, set in
   js/fish-chat.js), so visitors' questions and the fish's answers never reach Contentsquare. */
(() => {
  const TAG = 'https://t.contentsquare.net/uxa/3d9cc59f70f89.js';   // Amy's Contentsquare tag
  const p = new URLSearchParams(location.search);
  try {
    if (p.get('me') === 'off') localStorage.removeItem('ad-me');
    else if (p.has('me')) localStorage.setItem('ad-me', '1');
  } catch {}
  let me = false;
  try { me = localStorage.getItem('ad-me') === '1'; } catch {}
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if (me || local) return;
  const load = src => { const s = document.createElement('script'); s.src = src; s.async = true; document.head.append(s); };
  if (TAG) load(TAG);
  // Google Analytics 4 (the standard gtag.js setup).
  const GA = 'G-TJFNXQW0Z5';
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { dataLayer.push(arguments); };
  gtag('js', new Date());
  gtag('config', GA);
  load('https://www.googletagmanager.com/gtag/js?id=' + GA);
})();
