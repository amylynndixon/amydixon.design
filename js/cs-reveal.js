/* Case-study hero reveal (Amy, 2026-12-11).
   Click the hero and the text, cards and dark overlays blow away like sand, leaving the image clear.
   Clicking again or moving off reverses it from wherever it is. Mouse/trackpad only; phones keep the hero as is.
   Visitors who prefer reduced motion get a plain fade instead of the sand. */
(() => {
  const cover = document.querySelector('.cs-cover');
  if (!cover || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const inner = cover.querySelector('.cs-cover-inner');
  const parts = [...inner.children];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const OUT = 1100, BACK = 750;

  // One sand filter per part, so each can be at its own stage (eyebrow goes first, metrics last).
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('aria-hidden', 'true');
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  const sands = parts.map((el, i) => {
    const id = 'cs-sand-' + i;
    const f = document.createElementNS(NS, 'filter');
    f.id = id;
    ['x', 'y', 'width', 'height'].forEach((k, j) => f.setAttribute(k, ['-15%', '-60%', '140%', '220%'][j]));
    f.setAttribute('color-interpolation-filters', 'sRGB');
    f.innerHTML =
      `<feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="${7 + i}" result="noise"/>` +
      `<feDisplacementMap in="SourceGraphic" in2="noise" scale="0" xChannelSelector="R" yChannelSelector="G" result="moved"/>` +
      `<feColorMatrix in="noise" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  24 0 0 0 0" result="grain"/>` +
      `<feComposite in="moved" in2="grain" operator="in"/>`;
    svg.append(f);
    return { el, id, disp: f.querySelector('feDisplacementMap'), grain: f.querySelector('feColorMatrix') };
  });
  document.body.append(svg);

  let p = 0, target = 0, raf = 0, last = 0;
  const ease = t => t * t * (3 - 2 * t);
  const draw = () => {
    cover.style.setProperty('--reveal', ease(p).toFixed(3));
    sands.forEach((s, i) => {
      // Stagger: each part starts a little after the one above it.
      const k = Math.min(1, Math.max(0, (p - i * 0.1) / (1 - (sands.length - 1) * 0.1)));
      if (k <= 0) { s.el.style.filter = ''; s.el.style.transform = ''; s.el.style.opacity = ''; return; }
      if (calm) { s.el.style.opacity = (1 - k).toFixed(3); return; }
      // Grains drop out in a random order as the threshold climbs, scatter, and drift on the wind.
      const t = 0.22 + 0.62 * k;
      s.grain.setAttribute('values', `0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  24 0 0 0 ${(-24 * t).toFixed(2)}`);
      s.disp.setAttribute('scale', (70 * k * k).toFixed(1));
      s.el.style.filter = `url(#${s.id})`;
      s.el.style.transform = `translate(${(36 * k * k).toFixed(1)}px, ${(-10 * k * k).toFixed(1)}px)`;
      s.el.style.opacity = k > .9 ? ((1 - k) * 10).toFixed(3) : '';
    });
    cover.classList.toggle('is-revealed', p > .5);
  };
  const tick = now => {
    const dt = now - last; last = now;
    const step = dt / (target > p ? OUT : BACK);
    p = target > p ? Math.min(target, p + step) : Math.max(target, p - step);
    draw();
    raf = p !== target ? requestAnimationFrame(tick) : 0;
  };
  const go = to => { target = to; if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); } };

  // Click the hero to blow the text away; click again, or move off the hero, to bring it back.
  cover.classList.add('can-reveal');
  cover.addEventListener('click', e => {
    if (e.target.closest('a, button')) return;
    go(target === 1 ? 0 : 1);
  });
  cover.addEventListener('pointerleave', () => go(0));
})();
