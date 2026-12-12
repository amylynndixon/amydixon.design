/* Click-to-enlarge images and clips (Amy, 2026-12-12).
   Any <img data-zoom> (optionally data-zoom="path/to/larger.webp") or <video data-zoom> opens in a modal at
   near full width; tall phone shots and clips fit the screen height instead. Clips keep playing, looped.
   Close with the ✕ button, Esc, or a click on the dark area. */
(() => {
  const items = document.querySelectorAll('img[data-zoom], video[data-zoom]');
  if (!items.length) return;
  const dlg = document.createElement('dialog');
  dlg.className = 'cs-zoom';
  dlg.innerHTML = '<button type="button" class="cs-zoom-close" aria-label="Close enlarged view">✕</button>' +
    '<div class="cs-zoom-scroll"><img alt=""><video muted loop playsinline></video></div>';
  document.body.append(dlg);
  const big = dlg.querySelector('img'), clip = dlg.querySelector('video'), scroller = dlg.querySelector('.cs-zoom-scroll');
  let opener = null;
  const close = () => dlg.close();
  dlg.querySelector('.cs-zoom-close').addEventListener('click', close);
  // A click anywhere but the picture itself closes it.
  dlg.addEventListener('click', e => { if (e.target !== big && e.target !== clip) close(); });
  dlg.addEventListener('close', () => {
    clip.pause(); clip.removeAttribute('src'); clip.load();
    document.documentElement.classList.remove('zoom-open'); opener && opener.focus();
  });

  items.forEach(el => {
    const isClip = el.tagName === 'VIDEO';
    el.tabIndex = 0;
    el.setAttribute('role', 'button');
    el.setAttribute('aria-label', 'Enlarge: ' + (el.alt || el.getAttribute('aria-label') || 'image'));
    const open = () => {
      opener = el;
      const w = isClip ? (el.videoWidth || +el.getAttribute('width')) : el.naturalWidth;
      const h = isClip ? (el.videoHeight || +el.getAttribute('height')) : el.naturalHeight;
      dlg.classList.toggle('is-tall', h > w);     // tall phone shots fit the screen height
      dlg.classList.toggle('is-clip', isClip);
      if (isClip) {
        clip.src = el.dataset.zoom || el.currentSrc || el.src || el.dataset.src;
        clip.poster = el.poster || '';
        clip.setAttribute('aria-label', el.getAttribute('aria-label') || '');
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) clip.play().catch(() => {});
        else clip.controls = true;
      } else {
        big.src = el.dataset.zoom || el.currentSrc || el.src;
        big.alt = el.alt;
      }
      document.documentElement.classList.add('zoom-open');
      dlg.showModal();
      scroller.scrollTop = 0;
    };
    el.addEventListener('click', open);
    el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  });
})();
