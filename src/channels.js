// MAIN world: show more or less of a channel for a while. Every video card gets a small ± button (shown on hover)
// that opens a menu: show more or less of this channel for a day, a week, a month or three months. The Tweaks tab
// beside a video does the same for the channel playing (main.js sends 'eliteyt:chantune').
//   less: the channel's cards are hidden wherever EliteYT sees cards (home, subscriptions, search, recommendations)
//   more: its cards go first in the home grid and the watch-page recommendations, and home.js adds a shelf of its
//         newest uploads
// Entries live in the `chanTune` setting as { name, mode, until, url?, vid? } and stop counting once `until` has
// passed. Like the AI filter, it all happens in the page: YouTube's own recommendations don't change.
(() => {
  'use strict';
  let s = {};
  try { s = JSON.parse(localStorage.getItem('eliteyt')) || {}; } catch {}

  const DAY = 864e5;
  const SPANS = { day: ['1 day', DAY], week: ['1 week', 7 * DAY], month: ['1 month', 30 * DAY], quarter: ['3 months', 90 * DAY] };
  const MAX = 40; // chrome.storage.sync keeps one item under 8 KB
  const key = (n) => (n || '').trim().toLowerCase();
  const live = () => (Array.isArray(s.chanTune) ? s.chanTune : [])
    .filter((e) => e && typeof e.name === 'string' && e.name.trim() && (e.mode === 'more' || e.mode === 'less') && e.until > Date.now());
  const entry = (name) => live().find((e) => key(e.name) === key(name));
  // channel pages only: home.js fetches `${url}/videos` from the same origin
  const CHAN_URL = /^\/(@[^/?#\s]+|channel\/UC[\w-]+|c\/[^/?#\s]+|user\/[^/?#\s]+)$/;

  const h = (tag, props = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') e.className = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else e.setAttribute(k, v);
    }
    e.append(...kids.flat().filter((x) => x != null && x !== false));
    return e;
  };

  function save(list) {
    s.chanTune = list;
    document.dispatchEvent(new CustomEvent('eliteyt:set', { detail: JSON.stringify({ chanTune: list }) }));
    scan();
  }
  // set (mode 'more' / 'less') or clear (mode '') one channel; expired entries are dropped on every write
  function tune({ name, mode, span, url, vid }) {
    name = (name || '').trim();
    if (!name) return;
    const before = live(), rest = before.filter((e) => key(e.name) !== key(name));
    if (!mode) { save(rest); toast(`${name} is back to normal`, () => save(before)); return; }
    if (!SPANS[span] || (mode !== 'more' && mode !== 'less')) return;
    const e = { name, mode, until: Date.now() + SPANS[span][1] };
    if (CHAN_URL.test(url || '')) e.url = url;
    if (/^[\w-]{11}$/.test(vid || '')) e.vid = vid;
    save([e, ...rest].slice(0, MAX));
    toast(`Showing ${mode} of ${name} for ${SPANS[span][0]}`, () => save(before));
  }

  function toast(text, undo) {
    document.querySelector('.eyt-tune-toast')?.remove();
    const t = h('div', { class: 'eyt-tune-toast', role: 'status' }, h('span', {}, text),
      undo && h('button', { type: 'button', onclick: () => { t.remove(); undo(); } }, 'Undo'));
    document.body.append(t);
    setTimeout(() => t.remove(), 6000);
  }

  // ---------------- cards (the same card shapes the AI filter reads) ----------------
  const CARD = '.eyt-card, yt-lockup-view-model, ytd-rich-grid-media, ytd-compact-video-renderer, ytd-video-renderer, ytd-grid-video-renderer';
  const CHAN = 'ytd-channel-name #text, ytd-channel-name a, .ytContentMetadataViewModelMetadataRow:first-child span, .yt-content-metadata-view-model__metadata-row:first-child span, a[href^="/@"], .eyt-card-meta';
  const outer = (card) => card.closest('ytd-rich-item-renderer, ytd-compact-video-renderer, ytd-video-renderer, ytd-grid-video-renderer') || card;
  const chanOf = (card) => (card.querySelector(CHAN)?.textContent || '').replace(/\s+/g, ' ').trim().split(' • ')[0];
  const urlOf = (card) => {
    for (const a of card.querySelectorAll('a[href^="/@"], a[href^="/channel/"], a[href^="/c/"], a[href^="/user/"]')) {
      const p = a.getAttribute('href').split(/[?#]/)[0].replace(/\/(videos|featured|shorts|streams)$/, '');
      if (CHAN_URL.test(p)) return p;
    }
    return '';
  };
  const idOf = (card) => /[?&]v=([\w-]{11})/.exec(card.querySelector('a[href*="/watch?v="]')?.getAttribute('href') || '')?.[1] || '';
  // Continue watching is your own history: "less" doesn't hide it, and it gets no button
  const isResume = (card) => !!card.querySelector('.eyt-card-x');

  let menu = null;
  const closeMenu = () => { menu?.remove(); menu = null; };
  function openMenu(card) {
    const name = chanOf(card), o = outer(card);
    if (!name) return;
    closeMenu();
    const cur = entry(name);
    const pick = (mode, span) => { closeMenu(); tune({ name, mode, span, url: urlOf(card), vid: idOf(card) }); };
    const chips = (mode) => Object.entries(SPANS).map(([span, [label]]) =>
      h('button', { type: 'button', 'data-mode': mode, 'data-span': span, onclick: (e) => { e.preventDefault(); e.stopPropagation(); pick(mode, span); } }, label));
    menu = h('div', { class: 'eyt-tune-menu', role: 'dialog', 'aria-label': `More or less of ${name}`, onclick: (e) => { e.preventDefault(); e.stopPropagation(); } },
      h('b', {}, name),
      cur && h('small', {}, `Showing ${cur.mode} for ${left(cur.until)}`),
      h('div', { class: 'eyt-tune-row' }, h('span', {}, 'Show more'), chips('more')),
      h('div', { class: 'eyt-tune-row' }, h('span', {}, 'Show less'), chips('less')),
      cur && h('button', { type: 'button', class: 'eyt-tune-reset', onclick: (e) => { e.preventDefault(); e.stopPropagation(); pick('', ''); } }, 'Back to normal'));
    o.style.position ||= 'relative';
    o.append(menu);
    menu.querySelector('button')?.focus();
  }
  document.addEventListener('pointerdown', (e) => { if (menu && !menu.contains(e.target) && !e.target.closest?.('.eyt-tune')) closeMenu(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu) closeMenu(); }, true);

  function left(until) {
    const ms = until - Date.now();
    if (ms < 3600e3) return `${Math.max(1, Math.round(ms / 60e3))} min`;
    if (ms < 2 * DAY) return `${Math.round(ms / 3600e3)} h`;
    return `${Math.round(ms / DAY)} days`;
  }

  function mark(card) {
    const o = outer(card), name = chanOf(card), resume = isResume(card);
    const mode = name ? entry(name)?.mode || '' : '';
    o.classList.toggle('eyt-less', mode === 'less' && !resume);
    o.classList.toggle('eyt-more', mode === 'more' && !resume);
    let btn = o.querySelector(':scope > .eyt-tune');
    if (!name || resume || s.tuneButton === false) { btn?.remove(); return; }
    if (!btn) {
      btn = h('button', { type: 'button', class: 'eyt-tune', title: 'Show more or less of this channel for a while', 'aria-label': 'Show more or less of this channel',
        onclick: (e) => { e.preventDefault(); e.stopPropagation(); menu && o.contains(menu) ? closeMenu() : openMenu(card); } });
      o.style.position ||= 'relative';
      o.append(btn);
    }
    // only touch the DOM when something changed: the observer below would otherwise rescan forever
    const text = mode === 'more' ? '▲ More' : mode === 'less' ? '▼ Less' : '±';
    if (btn.textContent !== text) btn.textContent = text;
    if (btn.dataset.mode !== mode) btn.dataset.mode = mode;
  }
  let queued = false;
  function scan() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      for (const c of document.querySelectorAll(CARD)) mark(c);
    });
  }
  const player = () => document.getElementById('movie_player');
  new MutationObserver((ms) => { const p = player(); if (ms.some((m) => !p || !p.contains(m.target))) scan(); })
    .observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  setInterval(scan, 2000); // entries expire on their own; also catches up after a background tab comes back

  document.addEventListener('eliteyt:chantune', (e) => { try { tune(JSON.parse(e.detail) || {}); } catch {} });
  document.addEventListener('eliteyt:settings', (e) => {
    try { s = JSON.parse(e.detail); } catch { return; }
    scan(); // also takes the buttons off when the setting is off
  });
  scan();
})();
