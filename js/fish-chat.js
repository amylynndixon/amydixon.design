/* Chat with the guppies (Amy, 2026-12-18).
   Click (or tap) Ecco or Bobshoe and a small chat opens. Visitors ask about Amy's design
   experience; the answers come from Claude Haiku 5.5 through the fish-chat Worker
   (fish-chat-worker/), which only knows the site's own text and has a monthly spending cap.
   The Worker address is <html data-fish-chat="https://…/chat">. Add ?fishmock to the page URL to
   try the chat with canned replies (no AI, no cost). This site doesn't store what's typed here. */
(() => {
  const root = document.documentElement;
  const params = new URLSearchParams(location.search);
  const URL_ = root.dataset.fishChat || '';
  const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  // Practice replies with ?fishmock, or on the local preview until the Worker is connected.
  const MOCK = params.has('fishmock') || (LOCAL && !URL_);
  if (!URL_ && !MOCK) return;                                        // no Worker configured: chat stays off
  root.classList.add('fish-chat-on');                               // lets the fish take clicks (guppies/hero-guppies.js)
  const MAX_TURNS = 10;
  const GREET = {
    Ecco: "It's Ecco. Ask me a question about Amy's work.",
    Bobshoe: "Hey! It's Bobshoe. What do you want to know about Amy's work?",
  };

  let panel, log, form, input, sendBtn;
  const FISH_NAMES = ['Ecco', 'Bobshoe'];
  // "Don't know" ladder (Amy): the AI answers UNKNOWN when the site doesn't cover a question (or it's
  // off-topic or inappropriate), and the page picks the line: 1st the fish's catchphrase, 2nd "I'm being
  // serious…", 3rd and after a note that the fish stopped responding. A known answer, closing the chat,
  // or a page refresh starts the ladder over.
  const UNKNOWN = 'UNKNOWN';
  const CATCH = { Ecco: "What do I know, I'm just a fish!", Bobshoe: "I don't know, I just work here." };
  let dunno = 0;
  let greeting = null;   // the latest hello, kept only once a message is sent after it
  let speaker = 'Ecco', fishIndex = 0, history = [], busy = false, opener = null, done = false;

  function build() {
    panel = document.createElement('section');
    panel.className = 'fish-chat';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Chat with the guppies');
    panel.hidden = true;
    panel.innerHTML =
      '<header class="fc-head"><span class="fc-title"></span>' +
      '<button type="button" class="fc-switch"></button>' +
      '<button type="button" class="fc-close" aria-label="Close chat">✕</button></header>' +
      '<div class="fc-log" aria-live="polite"></div>' +
      '<form class="fc-form"><label class="fc-sr" for="fc-input">Your question</label>' +
      '<input id="fc-input" class="fc-input" maxlength="400" autocomplete="off" placeholder="Ask about Amy\'s design work…">' +
      '<button type="submit" class="fc-send">Send</button></form>' +
      '<p class="fc-note">Answers are AI-generated from this site and can be wrong. This site doesn\'t store your messages.</p>';
    document.body.append(panel);
    log = panel.querySelector('.fc-log');
    form = panel.querySelector('.fc-form');
    input = panel.querySelector('.fc-input');
    sendBtn = panel.querySelector('.fc-send');
    panel.querySelector('.fc-close').addEventListener('click', close);
    // Switch fish mid-chat: the conversation carries on; the other fish says hello and answers from now on.
    panel.querySelector('.fc-switch').addEventListener('click', () => {
      if (busy) return;
      const i = 1 - fishIndex;
      open(i, FISH_NAMES[i]);
    });
    panel.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
    form.addEventListener('submit', e => { e.preventDefault(); send(); });
  }

  function line(who, text, cls = '', links = {}) {
    const p = document.createElement('p');
    p.className = 'fc-msg ' + (who === 'you' ? 'fc-you' : 'fc-fish') + (cls ? ' ' + cls : '');
    const name = document.createElement('b');
    if (who !== 'you') {                                              // pixel icon of the fish that's talking
      const icon = document.createElement('span');
      icon.className = 'fc-icon is-' + who.toLowerCase(); icon.setAttribute('aria-hidden', 'true');
      name.append(icon);
    }
    name.append(who === 'you' ? 'You' : who);
    const body = document.createElement('span');
    // Plain text only. Links become clickable with friendly names, opening in a new tab: pages on Amy's
    // site, any other address the middle layer confirmed is a real link from her site (`links`), and her email.
    text = text.replace(/\((https?:\/\/[^\s()]+)\)/g, '$1');            // "(https://…)" → just the link
    const esc = u => u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const known = Object.keys(links).sort((a, b) => b.length - a.length).map(esc);
    const re = new RegExp('(' + [...known,
      "(?:https?:\\/\\/)?(?:www\\.)?amydixon\\.design(?:\\/[^\\s)]*[^\\s).,!?:;'\"])?\\/?",
      'dixonillustration@gmail\\.com'].join('|') + ')');
    text.split(re).forEach((part, i) => {
      if (!(i % 2)) { body.append(document.createTextNode(part)); return; }
      if (part in links && !/amydixon\.design/.test(part)) {
        // If the reply already named it ("on LinkedIn at …"), show the short address instead of repeating the name.
        const before = text.split(re).slice(0, i).join('').slice(-60).toLowerCase();
        const lab = (links[part] || '').replace(/\.$/, '').toLowerCase();
        body.append(outLink(part, lab && before.includes(lab) ? '' : links[part]));
      }
      else if (part.includes('@')) { const a = document.createElement('a'); a.href = 'mailto:' + part; a.textContent = part; body.append(a); }
      else body.append(siteLink(part, links[part]));
    });
    p.append(name, body);
    log.append(p);
    log.scrollTop = log.scrollHeight;
    return p;
  }

  const PAGES = {
    '/work/digital-realty/': 'Digital Realty case study', '/work/substrate/': 'Substrate case study',
    '/work/the-road-to-recovery/': 'The Road to Recovery case study', '/work/mol/': 'Mol case study',
    '/work/ncounter-sprint/': 'nCounter SPRINT case study', '/work/krikey/': 'Krikey case study',
    '/assets/AmyDixon_Resume_2026.pdf': "Amy's résumé (PDF)",
  };
  function outLink(url, label) {                                        // a link from Amy's site to elsewhere
    const a = document.createElement('a');
    a.href = url; a.target = '_blank'; a.rel = 'noopener';
    label = (label || '').replace(/\.$/, '').trim();
    const u = new URL(url), short = (u.hostname.replace(/^www\./, '') + u.pathname).replace(/\/$/, '');
    a.textContent = (label && label.length <= 45 ? label : short.length <= 40 ? short : u.hostname.replace(/^www\./, '')) + ' ↗';
    return a;
  }
  function siteLink(raw, label) {
    const u = new URL(/^https?:/.test(raw) ? raw : 'https://' + raw);
    let path = u.pathname.replace(/^\/+/, '/').replace(/^\/work\/([^/]+)$/, '/work/$1/');   // collapse leading slashes: links always stay on this site
    const a = document.createElement('a');
    // On the local preview, link to the local copy (its homepage is amydixonsiteredesign.html).
    a.href = LOCAL ? (path === '/' ? '/amydixonsiteredesign.html' : path) + u.hash : 'https://amydixon.design' + path + u.hash;
    a.target = '_blank'; a.rel = 'noopener';
    label = (label || '').replace(/\.$/, '').trim();
    if (/^(Read the case study|← All work|Amy Dixon)/.test(label) || label.length > 45) label = '';   // generic link text on the site
    a.textContent = (PAGES[path] || label || (path === '/' ? 'amydixon.design' : 'amydixon.design' + path)) + ' ↗';
    return a;
  }

  function open(i, name) {
    if (!panel) build();
    const switched = name !== speaker;
    fishIndex = i; speaker = name;
    panel.querySelector('.fc-title').textContent = 'Chatting with ' + name;
    const other = FISH_NAMES[1 - i];                                  // "Talk to Bobshoe" / "Talk to Ecco"
    panel.querySelector('.fc-switch').innerHTML = `<span class="fc-icon is-${other.toLowerCase()}" aria-hidden="true"></span>Talk to ${other}`;
    if (panel.hidden) { opener = document.activeElement; panel.hidden = false; root.classList.add('fish-chatting'); fab.setAttribute('aria-expanded', 'true'); }
    // The fish you're talking to swims over to the chat window (guppies/hero-guppies.js).
    if (window.__guppies && window.__guppies.chatWith) window.__guppies.chatWith(i, () => panel.getBoundingClientRect());
    if (!log.children.length || switched) {
      // Switching before anything was sent replaces the unanswered hello instead of stacking them.
      if (greeting) greeting.remove();
      greeting = line(name, GREET[name]);
    }
    say(GREET[name].split(/(?<=[.!?])\s/)[0]);
    if (!input.disabled) input.focus({ preventScroll: true });
  }

  function close() {
    if (!panel || panel.hidden) return;
    panel.hidden = true; root.classList.remove('fish-chatting'); fab.setAttribute('aria-expanded', 'false');
    dunno = 0;                                                         // closing and reopening: the fish answer again
    if (window.__guppies && window.__guppies.chatEnd) window.__guppies.chatEnd();   // and swims home
    if (opener && opener.focus) opener.focus({ preventScroll: true });
  }

  // The talking fish also "thinks" short replies in its bubble, if it's on screen.
  function say(text, ms = 3200) {
    const g = window.__guppies;
    if (g && g.onScreen(fishIndex)) g.say(fishIndex, text.length <= 70 ? text : '!', ms);
  }

  async function send() {
    const q = input.value.trim();
    if (!q || busy || done) return;
    input.value = '';
    greeting = null;                                                   // a message was sent: the hello stays
    line('you', q);
    history.push({ role: 'user', content: q });
    busy = true; sendBtn.disabled = true;
    const wait = line(speaker, '…', 'fc-wait');
    say('…', 20000);
    let text, stop = false, links = {};
    try {
      const data = MOCK ? await mock(q) : await (await fetch(URL_, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fish: speaker, messages: history }),
      })).json();
      text = data.reply || 'Blub… something went wrong in the tank. Try again in a bit?';
      links = data.links || {};
      stop = !!(data.nap || data.limit || data.full);
      if (data.error || stop) history.pop();                               // don't keep a question that got no real answer
      else {
        if (text.trim() === UNKNOWN) {
          dunno++;
          text = dunno === 1 ? `${CATCH[speaker]} You could ask Amy at dixonillustration@gmail.com.`
            : dunno === 2 ? "I'm being serious, I have no idea."
            : UNKNOWN;                                                 // 3rd and after: the stopped-responding note
        } else dunno = 0;                                              // a known answer starts the ladder over
        history.push({ role: 'assistant', content: text === UNKNOWN ? `(${speaker} stopped responding.)` : text });
      }
    } catch {
      history.pop();
      text = 'Blub… the tank is a bit murky right now. Try again in a bit?';
    }
    wait.remove();
    busy = false; sendBtn.disabled = false;
    if (text === UNKNOWN) {
      // Third don't-know in a row, and every one after: a note from the tank, not from the fish.
      const n = document.createElement('p');
      n.className = 'fc-sys';
      n.textContent = `${speaker} stopped responding. Guess they really are just a fish!`;
      log.append(n); log.scrollTop = log.scrollHeight;
      say('…', 2500);
      input.focus({ preventScroll: true });
      return;
    }
    line(speaker, text, '', links);
    say(text);
    if (stop || history.length >= MAX_TURNS * 2) {
      done = true; input.disabled = true; sendBtn.disabled = true;
      input.placeholder = stop ? 'The guppies are resting' : 'That\'s all for this visit, blub!';
    } else input.focus({ preventScroll: true });
  }

  // Canned replies for trying the chat without the AI (?fishmock).
  function mock(q) {
    const r = /hire|work with|contact|email/i.test(q)
      ? "Blub! The best way is to email Amy at dixonillustration@gmail.com."
      : /map|digital realty/i.test(q)
        ? 'Amy led the Digital Realty global and metro map redesign; form conversion went up 333%. More at https://amydixon.design/work/digital-realty/'
        : UNKNOWN;
    return new Promise(res => setTimeout(() => res({ reply: r }), 700));
  }

  // A pixel button in the corner summons the chat too, for anyone who can't catch a moving fish.
  // A small pixel speech bubble with "…" in the top bar, next to the sound button, brings the corner
  // button out; the button's ✕ tucks it away again.
  const X_SVG = '<svg viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><path d="M2.5 2.5l7 7M9.5 2.5l-7 7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';
  const wrap = document.createElement('div');
  wrap.className = 'fc-fab-wrap';
  wrap.innerHTML = '<button type="button" class="fc-fab"><span class="fc-icon is-bobshoe" aria-hidden="true"></span><span>Ask the guppies</span></button>' +
    `<button type="button" class="fc-fab-x" aria-label="Hide the Ask the guppies button" title="Hide">${X_SVG}</button>`;
  document.body.append(wrap);
  const fab = wrap.querySelector('.fc-fab');
  fab.addEventListener('click', () => {
    if (panel && !panel.hidden) { close(); return; }
    const i = Math.random() < .5 ? 0 : 1;
    open(i, (window.__guppies && window.__guppies.names[i]) || (i ? 'Bobshoe' : 'Ecco'));
  });

  const recall = document.createElement('button');
  recall.type = 'button'; recall.className = 'fc-recall';
  recall.setAttribute('aria-label', 'Show the Ask the guppies button'); recall.title = 'Ask the guppies';
  recall.innerHTML = '<svg viewBox="0 0 14 12" width="21" height="18" shape-rendering="crispEdges" aria-hidden="true" fill="currentColor">' +
    '<rect x="2" y="1" width="10" height="1"/><rect x="1" y="2" width="1" height="6"/><rect x="12" y="2" width="1" height="6"/>' +
    '<rect x="2" y="8" width="10" height="1"/><rect x="3" y="9" width="1" height="1"/><rect x="2" y="10" width="1" height="1"/>' +
    '<rect x="3" y="4" width="2" height="2"/><rect x="6" y="4" width="2" height="2"/><rect x="9" y="4" width="2" height="2"/></svg>';
  const sound = document.querySelector('header.top .sound-toggle');
  (sound ? sound.parentNode : document.querySelector('header.top .wrap') || document.body).insertBefore(recall, sound ? sound.nextSibling : null);

  // Launch default (Amy): every page load starts with just the top-bar chat bubble; pressing it brings out
  // the "Ask the guppies" button, and its ✕ tucks it away again.
  const setFab = on => { wrap.hidden = !on; recall.hidden = on; };
  setFab(false);
  wrap.querySelector('.fc-fab-x').addEventListener('click', () => { setFab(false); recall.focus(); });
  recall.addEventListener('click', () => { setFab(true); fab.focus(); });

  addEventListener('guppy:click', e => open(e.detail.fish, e.detail.name));
})();
