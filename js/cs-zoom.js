/* Click-to-enlarge images (Amy, 2026-12-12).
   Any <img data-zoom> (optionally data-zoom="path/to/larger.webp") opens in a modal at near full width.
   Tall images scroll inside the modal. Close with the ✕ button, Esc, or a click on the dark area. */
(() => {
  const imgs = document.querySelectorAll('img[data-zoom]');
  if (!imgs.length) return;
  const dlg = document.createElement('dialog');
  dlg.className = 'cs-zoom';
  dlg.innerHTML = '<button type="button" class="cs-zoom-close" aria-label="Close enlarged image">✕</button><div class="cs-zoom-scroll"><img alt=""></div>';
  document.body.append(dlg);
  const big = dlg.querySelector('img'), scroller = dlg.querySelector('.cs-zoom-scroll');
  let opener = null;
  const close = () => dlg.close();
  dlg.querySelector('.cs-zoom-close').addEventListener('click', close);
  // A click anywhere but the image itself closes it.
  dlg.addEventListener('click', e => { if (e.target !== big) close(); });
  dlg.addEventListener('close', () => { document.documentElement.classList.remove('zoom-open'); opener && opener.focus(); });

  imgs.forEach(img => {
    img.tabIndex = 0;
    img.setAttribute('role', 'button');
    img.setAttribute('aria-label', 'Enlarge: ' + img.alt);
    const open = () => {
      opener = img;
      big.src = img.dataset.zoom || img.currentSrc || img.src;
      big.alt = img.alt;
      document.documentElement.classList.add('zoom-open');
      dlg.showModal();
      scroller.scrollTop = 0;
    };
    img.addEventListener('click', open);
    img.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  });
})();
