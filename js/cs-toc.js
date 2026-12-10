/* Case-study contents rail: a small floating nav down the right side with anchor links to each
   main section (every .cs-section h2; its data-toc gives the short label).
   - Opens pinned on wide screens, collapsed elsewhere.
   - Collapse button folds it to a rail of stars; hovering the rail opens it, leaving folds it again.
   - X removes it until the page is reloaded.
   - The star and link for the section being read light up as you scroll. */
(() => {
  const heads = [...document.querySelectorAll('.cs-section h2')];
  if (heads.length < 3) return;
  const slug = t => t.toLowerCase().replace(/&[^;]+;/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const items = heads.map(h => {
    const label = h.dataset.toc || h.textContent.trim();
    // A section that already has an anchor (e.g. #results) keeps it; otherwise the heading gets one.
    const sec = h.closest('section');
    const target = sec && sec.id ? sec : h;
    if (!target.id) target.id = slug(label);
    return { h, label, id: target.id };
  });

  const nav = document.createElement('nav');
  nav.className = 'cs-toc';
  nav.setAttribute('aria-label', 'On this page');
  nav.innerHTML = `
    <div class="cs-toc-bar">
      <span class="cs-toc-title">On this page</span>
      <button type="button" class="cs-toc-btn cs-toc-fold" aria-label="Collapse contents" title="Collapse">
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M4 2l4 4-4 4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button>
      <button type="button" class="cs-toc-btn cs-toc-close" aria-label="Close contents" title="Close">
        <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button>
    </div>
    <button type="button" class="cs-toc-fab" aria-label="Open contents">✰</button>
    <ol>${items.map(i => `<li><a href="#${i.id}"><i aria-hidden="true">✰</i><span>${i.label}</span></a></li>`).join('')}</ol>`;
  document.body.append(nav);

  // Pinned open on screens wide enough that the panel clears the 1000px wide visuals.
  const WIDE = 1480;
  const phone = matchMedia('(max-width: 1080px)');   // phones/tablets: a floating ✰ button instead of the side rail
  let folded = innerWidth < WIDE, hold = false;
  const render = () => nav.classList.toggle('is-folded', folded);
  render();

  nav.querySelector('.cs-toc-fold').addEventListener('click', () => { folded = true; hold = true; nav.classList.remove('is-peek'); render(); });
  nav.querySelector('.cs-toc-close').addEventListener('click', () => nav.remove());
  // Folded: hover (or keyboard focus) opens it; leaving folds it again. hold stops the
  // collapse click from instantly reopening it while the pointer is still over the panel.
  nav.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch' && !phone.matches && folded && !hold) nav.classList.add('is-peek'); });
  nav.addEventListener('pointerleave', e => { if (e.pointerType === 'touch') return; hold = false; nav.classList.remove('is-peek'); });
  nav.addEventListener('focusin', () => { if (folded) nav.classList.add('is-peek'); });
  nav.addEventListener('focusout', e => { if (!phone.matches && !nav.contains(e.relatedTarget)) nav.classList.remove('is-peek'); });
  // Phones: the ✰ button opens the list; a tap anywhere outside closes it.
  nav.querySelector('.cs-toc-fab').addEventListener('click', e => { e.stopPropagation(); nav.classList.add('is-peek'); });
  document.addEventListener('click', e => { if (folded && nav.classList.contains('is-peek') && !nav.contains(e.target)) nav.classList.remove('is-peek'); });
  // Touch: tapping the folded rail opens it; tapping a link folds it back.
  nav.addEventListener('click', e => {
    if (folded && !nav.classList.contains('is-peek') && !e.target.closest('button')) { e.preventDefault(); nav.classList.add('is-peek'); return; }
    if (folded && e.target.closest('a')) nav.classList.remove('is-peek');
  });

  // Placement: the top starts level with the first thing below the hero (the intro), scrolls up
  // with the page, then holds just under the sticky header for the rest of the read.
  const anchor = document.querySelector('.cs-hero + *, .cs-intro') || heads[0];
  const header = document.querySelector('header.top');
  let praf = 0;
  const place = () => { praf = 0;
    if (phone.matches) { nav.style.top = ''; return; }   // phones: a floating button, bottom-right (CSS)
    const stick = (header ? header.getBoundingClientRect().bottom : 0) + 24;
    nav.style.top = Math.max(stick, anchor.getBoundingClientRect().top) + 'px';
  };
  const queue = () => { if (!praf) praf = requestAnimationFrame(place); };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  place();

  // Highlight the section currently being read (the last heading above ~a third of the screen).
  const links = [...nav.querySelectorAll('a')];
  let raf = 0;
  const spy = () => { raf = 0;
    let cur = -1;
    items.forEach((i, n) => { if (i.h.getBoundingClientRect().top < innerHeight * .35) cur = n; });
    links.forEach((a, n) => a.toggleAttribute('aria-current', n === cur));
  };
  addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(spy); }, { passive: true });
  spy();
})();
