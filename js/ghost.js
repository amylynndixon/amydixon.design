/* Ghost mode (Amy, 2026-12-17): hide the name in the top bar when working on the site in public.
   Type the word "ghost" anywhere on a page to switch it on or off. Or add ?ghost to any URL
   (?ghost=off to undo), which is handy on a phone. It's remembered in this browser only, on
   every page, until switched off. Visitors never see it unless they type it themselves.
   Loaded in <head> without defer so the name never flashes before it hides. */
(() => {
  const KEY = 'ad-ghost', root = document.documentElement;
  const set = on => {
    root.classList.toggle('ghost', on);
    try { on ? localStorage.setItem(KEY, '1') : localStorage.removeItem(KEY); } catch (e) {}
  };
  let on = false;
  try { on = localStorage.getItem(KEY) === '1'; } catch (e) {}
  const q = new URLSearchParams(location.search);
  if (q.has('ghost')) {
    on = q.get('ghost') !== 'off';
    q.delete('ghost');
    history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
  }
  set(on);

  let typed = '';
  addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
    if (e.target.closest && e.target.closest('input, textarea, [contenteditable]')) return;
    typed = (typed + e.key.toLowerCase()).slice(-5);
    if (typed === 'ghost') { typed = ''; set(!root.classList.contains('ghost')); }
  });
})();
