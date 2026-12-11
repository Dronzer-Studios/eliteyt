// More or less of a channel for a while (src/channels.js, the Tweaks section in main.js, the home shelf in
// home.js, the list in the studio's Settings panel).
const path = require('path');
const { SHOTS, fixture, launchExt, suite } = require('./lib');
const WATCH = fixture('watch.html');
const { ok, watch, done } = suite();

const CHANS = [['Alpha Cooks', '@alphacooks'], ['Beta Builds', '@betabuilds'], ['Gamma Games', '@gammagames']];
const CARDS = [0, 1, 2, 0, 1, 2]; // two videos per channel
const card = (i, c) => { const [name, handle] = CHANS[c]; const id = `vid${String(i).padStart(8, '0')}`;
  return `<ytd-rich-item-renderer id="c${i}" data-ch="${c}"><div id="content"><ytd-rich-grid-media>
  <a href="/watch?v=${id}"><div style="width:300px;height:170px;background:#456"></div></a>
  <h3><a id="video-title" href="/watch?v=${id}">Video ${i} from ${name}</a></h3>
  <ytd-channel-name><div id="text"><a href="/${handle}">${name}</a></div></ytd-channel-name><span>12K views · 2 days ago</span></ytd-rich-grid-media></div></ytd-rich-item-renderer>`; };
const HOME = `<!doctype html><html><head><meta charset="utf-8"></head><body style="font:14px Roboto,Arial"><ytd-app><ytd-browse page-subtype="home"><ytd-rich-grid-renderer>
<div id="contents" style="display:flex;flex-wrap:wrap;gap:16px">${CARDS.map((c, i) => card(i, c)).join('')}</div></ytd-rich-grid-renderer></ytd-browse></ytd-app></body></html>`;
const vr = (id, title) => ({ videoRenderer: { videoId: id, title: { simpleText: title }, lengthText: { simpleText: '7:00' },
  publishedTimeText: { simpleText: '1 hour ago' }, viewCountText: { simpleText: '1K views' } } });
const page = (data) => `<html><body><script>var ytInitialData = ${JSON.stringify(data)};</script></body></html>`;
(async () => {
  const { ctx, id } = await launchExt({ viewport: { width: 1280, height: 900 } });
  const fetched = [];
  await ctx.route('**/*', (r) => {
    if (r.request().url().startsWith('chrome-extension://')) return r.continue();
    const u = new URL(r.request().url());
    if (u.host !== 'www.youtube.com') return r.fulfill({ status: 404, body: '' });
    fetched.push(u.pathname);
    if (u.pathname === '/') return r.fulfill({ contentType: 'text/html', body: HOME });
    if (u.pathname === '/watch') return r.fulfill({ contentType: 'text/html', body: WATCH });
    if (u.pathname === '/@gammagames/videos') return r.fulfill({ contentType: 'text/html', body: page({ c: [vr('gamma000001', 'Gamma newest'), vr('gamma000002', 'Gamma second')] }) });
    return r.fulfill({ status: 404, body: '' });
  });
  const p = watch(await ctx.newPage());
  await p.goto('https://www.youtube.com/');
  const set = async (x) => { await p.evaluate((x) => document.dispatchEvent(new CustomEvent('eliteyt:set', { detail: JSON.stringify(x) })), x); await p.waitForTimeout(900); };
  const stored = () => p.evaluate(() => JSON.parse(localStorage.getItem('eliteyt') || '{}').chanTune || []);
  const hidden = () => p.$$eval('ytd-rich-item-renderer', (els) => els.filter((e) => getComputedStyle(e).display === 'none').map((e) => +e.id.slice(1)));
  const menuFor = async (i) => { await p.hover(`#c${i}`); await p.click(`#c${i} > .eyt-tune`); await p.waitForSelector(`#c${i} .eyt-tune-menu`, { timeout: 3000 }); };

  await p.waitForSelector('#c0 > .eyt-tune', { state: 'attached', timeout: 6000 });
  ok((await p.$$('ytd-rich-item-renderer > .eyt-tune')).length === CARDS.length, 'every card gets one ± button');
  ok(await p.$eval('#c0 > .eyt-tune', (b) => b.textContent === '±' && getComputedStyle(b).opacity === '0'), 'the button stays out of sight until the card is hovered');

  // less: the channel's cards go away, with an Undo
  await menuFor(1);
  ok(await p.$eval('#c1 .eyt-tune-menu b', (b) => b.textContent) === 'Beta Builds', 'menu names the card\'s channel');
  await p.screenshot({ path: path.join(SHOTS, 'channels-menu.png'), clip: { x: 0, y: 0, width: 1280, height: 520 } });
  await p.click('#c1 .eyt-tune-menu button[data-mode=less][data-span=week]');
  await p.waitForTimeout(600);
  ok(JSON.stringify(await hidden()) === '[1,4]', 'less: both Beta Builds cards hidden: ' + (await hidden()).join(','));
  ok(/Showing less of Beta Builds for 1 week/.test(await p.textContent('.eyt-tune-toast')), 'toast says what changed and for how long');
  let t = await stored();
  const week = t[0] && t[0].until - Date.now();
  ok(t.length === 1 && t[0].name === 'Beta Builds' && t[0].mode === 'less' && t[0].url === '/@betabuilds' && week > 6.9 * 864e5 && week <= 7 * 864e5,
    'saved: name, mode, channel url and an end time a week away');
  await p.click('.eyt-tune-toast button');
  await p.waitForTimeout(800);
  ok((await hidden()).length === 0 && (await stored()).length === 0, 'Undo brings the cards back and clears the entry');

  // more: the channel's cards go first, marked
  await menuFor(5);
  await p.click('#c5 .eyt-tune-menu button[data-mode=more][data-span=day]');
  await p.waitForTimeout(800);
  ok(await p.$eval('#c2', (e) => e.classList.contains('eyt-more') && getComputedStyle(e).order === '-1') && await p.$eval('#c5', (e) => getComputedStyle(e).order === '-1'),
    'more: Gamma Games cards move to the front of the home grid');
  ok(await p.$eval('#c2 > .eyt-tune', (b) => b.textContent === '▲ More' && getComputedStyle(b).opacity === '1'), 'more: the card says so without hovering');
  // home.js: a shelf of the channel's newest uploads
  await p.waitForSelector('.eyt-shelves .eyt-shelf h2', { timeout: 6000 });
  ok(await p.$$eval('.eyt-shelves .eyt-shelf h2', (hs) => hs.some((x) => x.textContent === 'More from Gamma Games')) && fetched.includes('/@gammagames/videos'),
    'home: "More from Gamma Games" shelf from the channel\'s videos page');
  ok(/Gamma newest\|Gamma second/.test(await p.$$eval('.eyt-shelf .eyt-card-title', (ts) => ts.map((x) => x.textContent).join('|'))), 'shelf holds the channel\'s newest videos');
  await p.screenshot({ path: path.join(SHOTS, 'channels-more.png'), clip: { x: 0, y: 0, width: 1280, height: 900 } });

  // switching a channel replaces its entry; "Back to normal" clears it
  await menuFor(2);
  ok(/Showing more for/.test(await p.textContent('#c2 .eyt-tune-menu small')), 'menu shows what is active and the time left');
  await p.click('#c2 .eyt-tune-menu .eyt-tune-reset');
  await p.waitForTimeout(800);
  ok(!(await p.$eval('#c2', (e) => e.classList.contains('eyt-more'))) && (await stored()).length === 0, '"Back to normal" clears the channel');
  ok(!(await p.$$eval('.eyt-shelf h2', (hs) => hs.some((x) => x.textContent.startsWith('More from')))), 'and its home shelf goes');

  // entries end on their own
  await set({ chanTune: [{ name: 'Alpha Cooks', mode: 'less', until: Date.now() + 1500 }] });
  ok(JSON.stringify(await hidden()) === '[0,3]', 'timed entry in force');
  await p.waitForTimeout(3500); // past `until`, and at least one periodic rescan
  ok((await hidden()).length === 0, 'expired entry: cards come back without a reload');

  // the button can be turned off; entries still apply
  await set({ tuneButton: false, chanTune: [{ name: 'alpha cooks', mode: 'less', until: Date.now() + 864e5 }] });
  ok(!(await p.$('.eyt-tune')) && JSON.stringify(await hidden()) === '[0,3]', 'button off: no buttons, active entries still apply (names match in any case)');
  await set({ tuneButton: true, chanTune: [] });

  // watch page: the Tweaks tab does the same for the channel playing
  await p.goto('https://www.youtube.com/watch?v=abcdefghijk');
  await p.waitForSelector('.eyt-tabs button[data-tab=tweaks]', { timeout: 8000 });
  await p.click('.eyt-tabs button[data-tab=tweaks]');
  await p.waitForSelector('.eyt-tw-tune button[data-mode=less][data-span=month]', { timeout: 3000 });
  await p.click('.eyt-tw-tune button[data-mode=less][data-span=month]');
  await p.waitForTimeout(900);
  t = await stored();
  ok(t.length === 1 && t[0].name === 'Fixture Channel' && t[0].mode === 'less' && t[0].vid === 'abcdefghijk' && !t[0].url,
    'Tweaks: less of the channel playing (no channel id in this fixture: the video id is kept to find the channel page)');
  ok(/Showing less of Fixture Channel/.test(await p.textContent('.eyt-tw-tune')), 'Tweaks shows the active entry');

  // studio: the Settings panel lists what's active, with a ✕
  await set({ chanTune: [...t, { name: 'Gamma Games', mode: 'more', until: Date.now() + 3 * 864e5 }, { name: 'Old One', mode: 'less', until: Date.now() - 1000 }] });
  const st = watch(await ctx.newPage());
  await st.goto(`chrome-extension://${id}/options.html`);
  await st.waitForSelector('#form .tune-row', { timeout: 6000 });
  const rows = await st.$$eval('#form .tune-row', (rs) => rs.map((r) => r.textContent));
  ok(rows.length === 2 && /Fixture Channel.*Less · 30 days left/.test(rows[0]) && /Gamma Games.*More · 3 days left/.test(rows[1]), 'studio lists active entries with the time left, not expired ones: ' + rows.join(' / '));
  await st.click('#form .tune-row:first-child button');
  await st.waitForTimeout(600);
  const left = await st.evaluate(() => new Promise((r) => chrome.storage.sync.get('chanTune', (x) => r(x.chanTune))));
  ok(left.length === 1 && left[0].name === 'Gamma Games' && (await st.$$('#form .tune-row')).length === 1, '✕ ends one entry');

  await done(ctx);
})();
