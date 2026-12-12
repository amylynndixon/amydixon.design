/* Scroll-loaded looping videos (Amy, 2026-12-12).
   <video data-src="..."> loads only when it comes near the screen, plays while visible, and pauses when
   scrolled away, so pages with many gameplay clips (Krikey) don't download them all up front.
   Visitors who prefer reduced motion get the poster and play controls instead of autoplay. */
(() => {
  const vids = [...document.querySelectorAll('video[data-src]')];
  if (!vids.length) return;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const load = v => { if (!v.src) { v.src = v.dataset.src; v.load(); } };
  if (calm) { vids.forEach(v => { v.controls = true; v.preload = 'none'; v.addEventListener('play', () => load(v), { once: true }); }); return; }
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    const v = e.target;
    if (e.isIntersecting) { load(v); v.play().catch(() => {}); } else if (v.src) v.pause();
  }), { rootMargin: '200px 0px' });
  vids.forEach(v => { v.muted = true; v.loop = true; v.playsInline = true; io.observe(v); });
})();
