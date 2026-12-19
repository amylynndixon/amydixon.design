/* Music (shared by every page): the pixel speaker in the nav plays this page's track.
   Each page names its own track: <button class="sound-toggle" data-src="…mp3" hidden>.
   The homepage plays "Swept Beneath the Tide" (Vandalorum, CC BY 4.0); each case study can have its own
   (Substrate: an original 8-bit arcade loop, tools/chiptune_substrate.py; Amy, 2026-12-18).

   - Off by default; never plays until the visitor turns it on.
   - Turning it on is remembered across pages for a couple of hours (localStorage "ad-music"), so the music
     carries on as you move between pages. Browsers won't start sound on a new page before the visitor
     clicks, taps or presses a key there, so it starts on that first touch.
   - Played through Web Audio so the loop has no gap at the seam. Fades in and out; pauses while the tab is hidden. */
(() => {
  const btn = document.querySelector('.sound-toggle'); if (!btn) return;
  const src = btn.dataset.src; if (!src) return;                     // no track chosen: stay hidden
  btn.hidden = false;
  const KEY = 'ad-music', KEEP_MS = 2 * 60 * 60 * 1000, VOL = +(btn.dataset.volume || .45);
  const wanted = () => { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); return !!(s && s.on && Date.now() - s.at < KEEP_MS); } catch { return false; } };
  const remember = v => { try { localStorage.setItem(KEY, JSON.stringify({ on: v, at: Date.now() })); } catch {} };

  let ctx = null, gain = null, buffer = null, source = null, on = false, pending = false;
  const show = v => { btn.setAttribute('aria-pressed', v); btn.setAttribute('aria-label', v ? 'Mute music' : 'Play music'); };

  async function start() {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination);
    }
    await ctx.resume();
    if (!buffer) buffer = await ctx.decodeAudioData(await (await fetch(src)).arrayBuffer());
    if (!on) return;                                                 // turned off while loading
    if (!source) {
      source = ctx.createBufferSource(); source.buffer = buffer; source.loop = true;
      const loopEnd = +btn.dataset.loop;                             // exact loop length, if the track has one
      if (loopEnd && loopEnd < buffer.duration) { source.loopStart = 0; source.loopEnd = loopEnd; }
      source.connect(gain); source.start();
    }
    const t = ctx.currentTime;
    gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(VOL, t + 1.8);
  }
  function stop() {
    if (!ctx || !source) return;
    const t = ctx.currentTime, s = source;
    gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + .7);
    setTimeout(() => { if (!on && source === s) { s.stop(); source = null; } }, 750);
  }
  function setOn(v) {
    on = v; pending = false; show(v); remember(v);
    if (v) start().catch(() => { on = false; show(false); });
    else stop();
  }

  btn.addEventListener('click', () => setOn(pending ? true : !on));

  // Music was on on the last page: show it as on, and start it with this page's first click, tap or key.
  if (wanted()) {
    on = true; pending = true; show(true);
    const go = e => {
      if (e.target.closest && e.target.closest('.sound-toggle')) return;   // the button handles itself
      ['pointerdown', 'keydown'].forEach(k => removeEventListener(k, go, true));
      if (pending) { pending = false; start().catch(() => { on = false; show(false); }); }
    };
    ['pointerdown', 'keydown'].forEach(k => addEventListener(k, go, true));
  }

  window.__music = () => ({ on, pending, state: ctx && ctx.state, playing: !!source, volume: gain && +gain.gain.value.toFixed(2) });   // for checking

  document.addEventListener('visibilitychange', () => {
    if (!ctx || !on || pending) return;
    if (document.hidden) ctx.suspend(); else ctx.resume();
  });
})();
