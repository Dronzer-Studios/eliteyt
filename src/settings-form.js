// Renders the checkbox / number settings into `form` (the Layout Studio's Settings panel).
const EYT_GROUPS = [
  ['Battery saver', [['battery', 'Enable battery saver'], ['onlyOnBattery', 'Only when unplugged'],
    ['autoQuality', 'Lower quality as speed rises'], ['cap30', 'Block 60fps streams'],
    ['h264', 'Force H.264 (skip VP9/AV1)'], ['noAmbient', 'Ambient mode off']]],
  ['Speed', [['speed', 'Speed shortcuts'], ['rememberSpeed', 'Remember speed per channel'],
    ['musicSeparate', 'Separate speed for music channels'],
    ['#defaultSpeed', 'Default speed', 0.25, 4, 0.25], ['#musicSpeed', 'Music speed', 0.5, 2, 0.05],
    ['#maxSpeed', 'Max speed', 2, 16, 0.25], ['#volume', 'Volume boost %', 100, 300, 10], ['exempt', 'Never change speed for'],
    ['moveAudio', 'Move Stable Volume / Voice boost to Tweaks']]],
  ['Ad blocker', [['adBlock', 'Block YouTube ads (video ads, feed and search ads, promos)']]],
  ['Content ID', [['contentId', 'Warn about Content ID music when hovering a video (for streamers)']]],
  ['AI & low-effort filter', [['aiFilter', 'Flag AI-generated videos'], ['lowEffort', 'Flag low-effort videos (clickbait, hashtag spam, TTS stories)'],
    ['slopHide', 'Hide flagged videos instead of blurring them'], ['slopStrict', 'Strict: flag on fewer signals (more false positives)'],
    ['slopAllow', 'Never flag these channels'], ['slopBlock', 'Always block these channels']]],
  ['More or less of a channel', [['tuneButton', '± button on video cards: show more or less of a channel for a while'],
    ['chanTune', 'Active now']]],
  ['Clean UI', [['hideShorts', 'Hide Shorts'], ['hideComments', 'Hide comments'],
    ['hideRelated', 'Hide recommendations'], ['hideEndCards', 'Hide end-screen cards'], ['hideChat', 'Hide live chat']]],
  ['SponsorBlock', [['sponsorBlock', 'Enable SponsorBlock (markers on the progress bar)'], ['sbSponsor', 'Skip sponsors'],
    ['sbSelfpromo', 'Skip self-promotion'], ['sbInteraction', 'Skip like/subscribe reminders'], ['sbIntro', 'Skip intros'],
    ['sbOutro', 'Skip outros / end cards'], ['sbPreview', 'Skip previews / recaps'], ['sbFiller', 'Skip filler tangents'],
    ['sbMusic', 'Skip non-music parts of music videos']]],
  ['DeArrow', [['deArrow', 'Crowd-sourced titles (DeArrow)'], ['daThumbs', 'Crowd-sourced thumbnails'], ['calmThumbs', 'Calm thumbnails: a frame from the video instead of creator artwork']]],
  ['Dislikes', [['ryd', 'Show dislike count (Return YouTube Dislike)']]],
  ['Home', [['homeShelves', 'Shelves: Continue watching, Subscriptions, Recommended'], ['homeClean', 'Clean home grid'], ['#homeCols', 'Home columns', 2, 8, 1],
    ['homeNoShorts', 'Hide Shorts on home'], ['homeNoAds', 'Hide ads, promos and topic shelves on home']]],
  ['Look', [['topbar', 'EliteYT top bar: no left sidebar, Home / Subscriptions / You by the avatar'], ['expLayout', 'Custom watch layout'], ['descToPanel', 'Open description in the comments panel'], ['stats', 'Stats overlay'], ['pauseInfo', "Pause screen: show what you're watching"], ['pauseBlur', 'Pause screen: blur the video'], ['pauseTitle', 'Pause screen: show the title'], ['titleInPlayer', 'Title on the player (hover) instead of the sidebar'], ['profileKeys', 'Alt+Shift+P switches to the next layout profile']]]
];

const EYT_LISTS = ['exempt', 'slopAllow', 'slopBlock']; // one-channel-per-line settings
// chanTune: channels shown more or less until a time (set on YouTube); listed with the time left and a ✕
function eytTuneList(list, set) {
  const now = Date.now();
  let live = (Array.isArray(list) ? list : []).filter((e) => e && e.name && e.until > now);
  const left = (ms) => (ms < 3600e3 ? `${Math.max(1, Math.round(ms / 60e3))} min` : ms < 2 * 864e5 ? `${Math.round(ms / 3600e3)} h` : `${Math.round(ms / 864e5)} days`);
  const box = document.createElement('div');
  box.className = 'tune-list';
  if (!live.length) {
    const p = document.createElement('p');
    p.className = 'tune-empty';
    p.textContent = 'Nothing yet. Use the ± button on a video, or the Tweaks tab beside a video.';
    box.append(p);
  }
  for (const e of live) {
    const row = document.createElement('div');
    row.className = 'tune-row';
    const name = document.createElement('span');
    name.textContent = e.name;
    const what = document.createElement('small');
    what.textContent = `${e.mode === 'more' ? 'More' : 'Less'} · ${left(e.until - now)} left`;
    const x = document.createElement('button');
    Object.assign(x, { type: 'button', textContent: '✕', title: `Back to normal for ${e.name}` });
    x.setAttribute('aria-label', `Back to normal for ${e.name}`);
    // the form isn't rebuilt while it has focus, so drop the row here (and keep `live` current for the next ✕)
    x.onclick = () => { live = live.filter((y) => y !== e); set({ chanTune: live }); row.remove(); };
    row.append(name, what, x);
    box.append(row);
  }
  return box;
}
function eytBuildForm(form, s, skip = []) {
  const set = (patch) => chrome.storage.sync.set(patch);
  form.textContent = '';
  for (const [title, items] of EYT_GROUPS) {
    const visible = items.filter(([k]) => !skip.includes(k.replace('#', '')));
    if (!visible.length) continue;
    const sec = document.createElement('section');
    const h = document.createElement('h2');
    h.textContent = title;
    sec.append(h);
    for (const [raw, text, min, max, step] of visible) {
      const label = document.createElement('label');
      if (raw === 'chanTune') {
        const div = document.createElement('div');
        div.className = 'stack';
        div.append(text, eytTuneList(s.chanTune, set));
        sec.append(div);
        continue;
      } else if (EYT_LISTS.includes(raw)) {
        label.className = 'stack';
        const ta = document.createElement('textarea');
        Object.assign(ta, { rows: 3, placeholder: 'One channel name per line', value: (s[raw] || []).join('\n') });
        ta.onchange = () => set({ [raw]: ta.value.split('\n').map((n) => n.trim()).filter(Boolean) });
        label.append(text, ta);
      } else if (raw.startsWith('#')) {
        const key = raw.slice(1);
        const num = document.createElement('input');
        Object.assign(num, { type: 'number', min, max, step, value: s[key] });
        num.onchange = () => set({ [key]: Math.min(Math.max(+num.value || min, min), max) });
        label.append(text, num);
      } else {
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = !!s[raw];
        box.onchange = () => set({ [raw]: box.checked });
        label.append(box, text);
      }
      sec.append(label);
    }
    form.append(sec);
  }
}

