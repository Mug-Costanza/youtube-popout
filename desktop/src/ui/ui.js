import { createAmbience } from '../audio/ambience.js';
import { mixerPanel } from '../audio/panel.js';
import { setIcon } from './icons.js';
import { actionFor } from './keys.js';
import { clock, shortcutText } from './text.js';

const $ = (id) => document.getElementById(id);
const { call, on } = window.popout;
const run = (action, value) => call('do', action, value);
const setRange = (el, x) => { el.value = x; el.style.setProperty('--at', `${(100 * (el.value - el.min)) / (el.max - el.min)}%`); };

let state = {};
let settings = null;
let ambience = null;
let mixer = null;

for (const b of document.querySelectorAll('[data-icon-name]')) { setIcon(b, b.dataset.iconName); b.setAttribute('aria-label', b.title); }
for (const b of document.querySelectorAll('[data-do]')) b.addEventListener('click', () => run(b.dataset.do));

// --- what is playing
let seeking = false;
let sliding = 0; // the volume slider is in the user's hand until then
let said = ''; // a short message in place of the channel
let saidUntil = 0;
function tell(text) { said = text; saidUntil = Date.now() + 5000; show(state); setTimeout(() => show(state), 5100); }
let cover = null; // the image for the video, also while it still loads
let coverOf = null;
function showCover(id, wanted) {
  if (id !== coverOf) {
    coverOf = id;
    $('cover').replaceChildren(); // never the one of the video before
    const img = cover = id ? Object.assign(new Image(), { alt: '', draggable: false }) : null;
    if (img) {
      img.onload = () => { if (cover === img && img.naturalWidth > 120) { $('cover').append(img); show(state); } }; // YouTube's stand-in for a missing one is 120 wide
      img.src = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
    }
  }
  $('cover').hidden = !wanted || !$('cover').firstChild;
}
function show(s) {
  const before = state;
  state = s;
  const ideas = s.ideas ?? [];
  document.body.classList.toggle('picture', !!s.picture);
  document.body.classList.toggle('offering', !!s.picture && ideas.length > 0);
  const nothing = s.connected || s.paired ? 'Nothing is playing' : 'No browser connected';
  $('title').textContent = s.title || (s.id ? 'YouTube video' : nothing);
  $('title').title = s.title || '';
  $('channel').textContent = Date.now() < saidUntil ? said : s.ad ? 'Ad' : s.channel || '';
  showCover(s.id ?? null, !s.picture);
  const canSeek = !!s.id && s.duration > 0 && !s.ad;
  $('bar').disabled = !canSeek;
  if (!seeking) { setRange($('bar'), canSeek ? s.time / s.duration : 0); $('time').textContent = !s.id ? '' : s.live ? 'Live' : canSeek ? `${clock(s.time)} / ${clock(s.duration)}` : ''; }
  for (const b of document.querySelectorAll('[data-do="back"], [data-do="forward"]')) b.disabled = !canSeek;
  document.querySelector('[data-do="previous"]').disabled = !s.id;
  document.querySelector('[data-do="next"]').disabled = !s.canNext;
  for (const id of ['tab', 'pip', 'play', 'speed', 'speaker', 'volume']) $(id).disabled = !s.id;
  $('captions').disabled = !s.id || s.captions === null;
  for (const [id, on] of [['captions', s.captions], ['pip', s.pip]]) $(id).classList.toggle('on', on === true);
  const words = s.picture ? s.caption ?? '' : '';
  if ($('caption').textContent !== words) $('caption').replaceChildren(...(words ? [Object.assign(document.createElement('span'), { textContent: words })] : []));
  $('speed').textContent = `${s.rate ?? 1}×`;
  for (const b of $('speed-panel').children) b.setAttribute('aria-pressed', String(Number(b.dataset.rate) === s.rate));
  setIcon($('play'), s.playing ? 'pause' : 'play');
  const loud = s.muted ? 0 : s.volume ?? 1;
  if (Date.now() > sliding) setRange($('volume'), loud);
  setIcon($('speaker'), loud < 0.005 ? 'silent' : loud < 0.5 ? 'low' : 'high');
  $('speaker').title = s.muted ? 'Unmute (M)' : 'Mute (M)';
  for (const [box, wanted] of [['ideas', s.picture], ['after-ideas', !s.picture]]) {
    const list = wanted ? ideas : [];
    const is = list.map((v) => v.id).join();
    if ($(box).dataset.shown !== is) { $(box).dataset.shown = is; $(box).replaceChildren(...list.map(card)); }
  }
  $('ideas').hidden = $('away').hidden = !(s.picture && ideas.length);
  $('after-panel').hidden = !!s.picture || !ideas.length;
  $('again').hidden = !s.dismissed;
  backgroundSounds();
  showStart();
  if (!s.connected && settings && !settings.connected && settings.steps !== false) { settings.steps = false; if (!open) toggle('connect'); }
  if (s.connected && !before.connected && open === 'connect') go('done');
  if (before.id !== s.id && s.id && open === 'search' && picked) { picked = false; toggle(null); }
}
// Nothing to control: how to get a video in here, and the last one again. Only after a moment, because between two pages there is no video either
let empty = 0; // since when
function showStart() {
  if (state.id || !settings) empty = 0; else if (!empty) { empty = Date.now(); setTimeout(showStart, 1600); }
  $('start-panel').hidden = !empty || Date.now() - empty < 1500 || !!open || !!state.ideas?.length;
  $('how').textContent = !state.paired ? 'Your browser has to be connected once. It takes a minute.' : state.opening ? 'Your browser is opening…' : 'Play a video on YouTube, and it shows up here.';
  $('resume').hidden = !state.paired || !state.last;
  if (state.last) $('resume').textContent = $('resume').title = `Go on with “${state.last}”`;
  $('youtube').hidden = !state.paired;
  $('steps').hidden = !!state.paired;
  $('missing').hidden = !state.paired || !!state.connected || !!state.opening;
}
for (const [id, what] of [['resume', 'last'], ['youtube', 'youtube']]) $(id).addEventListener('click', () => call('open', what));
for (const id of ['steps', 'missing']) $(id).addEventListener('click', () => toggle('connect'));
let picked = false;
$('bar').addEventListener('input', () => { seeking = true; const t = $('bar').value * state.duration; setRange($('bar'), $('bar').value); $('time').textContent = `${clock(t)} / ${clock(state.duration)}`; });
$('bar').addEventListener('change', () => { seeking = false; run('seek', $('bar').value * state.duration); });
$('volume').addEventListener('input', () => { sliding = Date.now() + 500; setRange($('volume'), $('volume').value); run('volume', Number($('volume').value)); });
for (const el of [$('volume'), $('speaker')]) el.addEventListener('wheel', (e) => run(e.deltaY < 0 ? 'louder' : 'quieter'), { passive: true });
for (const x of [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2]) {
  const b = Object.assign(document.createElement('button'), { className: 'chip', textContent: `${x}×` });
  b.dataset.rate = x;
  b.addEventListener('click', () => run('rate', x));
  $('speed-panel').append(b);
}

function card(v) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'video';
  b.title = v.title;
  const picture = document.createElement('span');
  picture.className = 'picture';
  const img = document.createElement('img');
  img.src = `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`;
  img.alt = '';
  img.draggable = false;
  const length = document.createElement('span');
  length.className = 'length';
  length.textContent = v.length;
  picture.append(img, v.length ? length : '');
  const name = document.createElement('span');
  name.className = 'name';
  name.textContent = v.title;
  const channel = document.createElement('span');
  channel.className = 'dim';
  channel.textContent = v.channel ?? '';
  b.append(picture, name, channel);
  b.addEventListener('click', () => { picked = true; call('play', v); });
  return b;
}

// --- panels below the controls; one at a time
let open = null;
const PANELS = { search: 'search-panel', mixer: 'mixer-panel', more: 'more-panel', speed: 'speed-panel', connect: 'connect-panel' };
function toggle(name) {
  document.body.style.setProperty('--room', `${Math.max(200, Math.min(window.screen.availHeight - 335, 700))}px`); // what the narrowest window with the picture leaves
  open = name === open ? null : name;
  for (const [k, id] of Object.entries(PANELS)) { $(id).hidden = k !== open; $(k).setAttribute('aria-expanded', String(k === open)); }
  showStart();
  if (open === 'connect') go('pick');
  if (open === 'mixer') ownSounds();
  if (open === 'search') { call('warm'); $('words').value = ''; stopHints(); results([]); $('note').textContent = ''; $('words').focus(); } else document.activeElement?.blur();
}
for (const k of Object.keys(PANELS)) $(k).addEventListener('click', () => toggle(k));
$('again').addEventListener('click', () => { if (open === 'more') toggle('more'); });
new ResizeObserver(() => call('panel', Math.ceil($('panels').getBoundingClientRect().height))).observe($('panels'));

let found = [];
let page = 0;
let asked = 0;
function results(list, at = 0) {
  found = list;
  page = at;
  $('hits').replaceChildren(...found.slice(page * 4, page * 4 + 4).map(card));
  $('page').hidden = found.length <= 4 || offers.length > 0;
}
$('page').addEventListener('click', () => results(found, (page + 1) % Math.ceil(found.length / 4)));
async function search(words) {
  stopHints();
  if (!words) return;
  const mine = ++asked;
  results([]);
  $('note').textContent = 'Searching…';
  const answer = await call('search', words);
  if (mine !== asked) return;
  $('note').textContent = answer.note ?? (answer.found && !answer.found.length ? 'Nothing found' : '');
  results(answer.found ?? []);
  if (answer.played) toggle(null);
}
$('search-panel').addEventListener('submit', (e) => { e.preventDefault(); pickHint(chosen); });

// --- suggestions while typing: `chosen` is the marked one, -1 for none; `turn` counts the changes.
// An answer for what was there a letter ago still helps, as long as nothing newer is shown and the words only grew
let offers = [];
let chosen = -1;
let turn = 0;
let typing = 0;
let answered = 0; // the turn whose answer is shown
let cleared = 0; // answers up to this turn are no longer wanted
function choose(n) {
  chosen = n;
  [...$('hints').children].forEach((b, k) => b.setAttribute('aria-selected', String(k === n)));
  if (n < 0) $('words').removeAttribute('aria-activedescendant'); else $('words').setAttribute('aria-activedescendant', `hint-${n}`);
}
function showHints(list) {
  if (!list.length && !offers.length) return;
  offers = list;
  $('hints').replaceChildren(...list.map((text, n) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'hint';
    b.id = `hint-${n}`;
    b.tabIndex = -1;
    b.setAttribute('role', 'option');
    b.textContent = text;
    b.addEventListener('pointerdown', (e) => e.preventDefault()); // the field keeps the keyboard
    b.addEventListener('click', () => pickHint(n));
    return b;
  }));
  choose(-1);
  if (list.length) $('note').textContent = '';
  $('hints').hidden = !list.length;
  $('hits').hidden = list.length > 0;
  $('page').hidden = list.length > 0 || found.length <= 4;
  $('words').setAttribute('aria-expanded', String(list.length > 0));
}
function stopHints() {
  cleared = ++turn;
  clearTimeout(typing);
  showHints([]);
}
function pickHint(n) {
  if (offers[n] !== undefined) $('words').value = offers[n];
  search($('words').value.trim());
}
$('words').addEventListener('input', () => {
  const mine = ++turn;
  clearTimeout(typing);
  const words = $('words').value.trim();
  if (!words) { cleared = mine; showHints([]); return; }
  choose(-1);
  typing = setTimeout(async () => {
    const list = await call('hints', words);
    const is = $('words').value.trim();
    if (open !== 'search' || mine <= Math.max(cleared, answered) || !is.startsWith(words) || !(list.length || mine === turn)) return;
    answered = mine;
    const before = offers[chosen];
    showHints(list.filter((w) => w !== is));
    if (before) choose(offers.indexOf(before));
  }, 90);
});
$('words').addEventListener('keydown', (e) => {
  if (e.isComposing || !offers.length) return; // while composing, the keys belong to the input method, for Japanese for example
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (step) { choose((chosen + 1 + step + offers.length + 1) % (offers.length + 1) - 1); e.preventDefault(); } // past either end: back to what was typed
  if (e.key === 'Escape') { stopHints(); e.preventDefault(); e.stopPropagation(); } // first the list, then the panel
});

// --- settings
const NAMES = { show: 'Show or hide', playpause: 'Play or pause', back: 'Back 10 seconds', forward: 'Forward 10 seconds', previous: 'Previous', next: 'Next', faster: 'Faster', slower: 'Slower', captions: 'Captions', pip: 'Picture-in-picture', tab: 'Go to the browser tab' };
const KEYS = { Super: 'Win' }; // what the keys are called here
for (const [value, name] of [['both', 'Always'], ['pip', 'Only when I use picture-in-picture'], ['plain', "Only when I don't use picture-in-picture"], ['off', 'Never']]) {
  const b = Object.assign(document.createElement('button'), { className: 'chip', textContent: name });
  b.dataset.value = value;
  b.addEventListener('click', () => set({ after: value }));
  $('after').append(b);
}
// --- connecting a browser: one step at a time, and the app does what it can itself
const BROWSER = { // where each browser has the switch and the button
  chrome: { name: 'Chrome', icon: 'the three dots ⋮', sign: '⋮', last: 'Click Manage Extensions.', after: '›  Manage Extensions', switch: 'in its top right corner', load: 'near the top left' },
  brave: { name: 'Brave', icon: 'the three lines ≡', sign: '≡', last: '', after: '', switch: 'in its top right corner', load: 'near the top left' },
  edge: { name: 'Edge', icon: 'the three dots …', sign: '…', last: 'Click Manage extensions.', after: '›  Manage extensions', switch: 'on its left side, near the bottom', load: 'near the top right' },
};
let installed = null; // the browsers found on this computer, once known
function go(to) {
  const step = to === 'pick' && installed && !installed.length ? 'other' : to;
  for (const el of $('connect-panel').querySelectorAll('[data-step]')) el.hidden = el.dataset.step !== step;
  $('other-back').hidden = !installed?.length;
  if (['1', '2', '3', '4'].includes(step)) call('extension', 'copy'); // whatever was copied meanwhile, the address is there for step 4
  $('connect-panel').scrollTop = 0;
}
async function openExtensions(browser) {
  for (const el of $('connect-panel').querySelectorAll('[data-say]')) { el.textContent = BROWSER[browser][el.dataset.say]; el.hidden = !el.textContent; }
  await call('extension', 'page', browser);
  go('1');
}
for (const b of document.querySelectorAll('[data-go]')) b.addEventListener('click', () => go(b.dataset.go));
for (const id of ['setup-youtube', 'done-youtube']) $(id).addEventListener('click', () => call('open', 'youtube'));
$('finish').addEventListener('click', () => { if (open === 'connect') toggle('connect'); });
for (const b of document.querySelectorAll('.copy')) b.addEventListener('click', () => { call('extension', 'copy'); b.textContent = 'Copied'; });
$('reveal').addEventListener('click', () => call('extension', 'show'));
call('extension', 'browsers').then((list) => {
  installed = list.filter((b) => Object.hasOwn(BROWSER, b));
  $('pick-how').hidden = !installed.length;
  $('browsers').replaceChildren(...installed.map((b) => {
    const button = Object.assign(document.createElement('button'), { className: 'big', textContent: `Connect ${BROWSER[b].name}` });
    button.addEventListener('click', () => openExtensions(b));
    return button;
  }));
  if (open === 'connect') go('pick');
});
$('log').addEventListener('click', () => call('log'));
async function set(patch) { known(await call('set', patch)); }
function known(answer) {
  settings = { ...answer.settings, steps: settings?.steps };
  usual = answer.usual ?? {};
  for (const b of $('after').children) b.setAttribute('aria-pressed', String(b.dataset.value === settings.after));
  for (const el of document.querySelectorAll('.needs-folder')) el.hidden = !answer.folder;
  const called = (keys) => keys.split('+').map((k) => KEYS[k] ?? k).join('+');
  for (const k of ['onTop', 'burnIn', 'inside', 'startup']) $(k).checked = settings[k];
  $('startup-row').hidden = !answer.canStart;
  for (const [action, name] of Object.entries(NAMES)) {
    let row = document.querySelector(`[data-shortcut="${action}"]`);
    if (!row) {
      row = document.createElement('div');
      row.className = 'shortcut';
      row.dataset.shortcut = action;
      const field = document.createElement('input');
      field.readOnly = true;
      field.placeholder = 'Off';
      field.setAttribute('aria-label', name);
      field.addEventListener('keydown', (e) => {
        if (e.key === 'Tab' || e.key === 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        const keys = shortcutText(e);
        if (keys !== null) set({ shortcuts: { ...settings.shortcuts, [action]: keys } });
      });
      row.append(name, field, document.createElement('small'));
      $('shortcuts').append(row);
    }
    const problem = answer.problems[action] ?? '';
    const field = row.querySelector('input');
    field.value = called(settings.shortcuts[action]);
    field.setAttribute('aria-invalid', String(!!problem));
    row.querySelector('small').textContent = problem === 'modifier' ? 'Needs Ctrl, Alt or Win' : problem;
  }
}
for (const k of ['onTop', 'burnIn', 'inside', 'startup']) $(k).addEventListener('change', () => set({ [k]: $(k).checked }));
let usual = {}; // the shortcuts a new installation has
$('keys-usual').addEventListener('click', () => set({ shortcuts: { ...usual } }));
$('keys-off').addEventListener('click', () => set({ shortcuts: Object.fromEntries(Object.keys(settings.shortcuts).map((k) => [k, ''])) }));

// --- the user's own background sounds, looked for again every time the mixer opens
async function ownSounds() {
  if (!ambience) return;
  const list = await call('sounds');
  if (ambience.own(list)) mixer?.setSounds(ambience.list());
}

// --- background sounds: beside a video, or always if the user wants that
let always = false;
function backgroundSounds() {
  if (!settings) return;
  const stopped = always && !settings.ambience.always;
  always = settings.ambience.always;
  ambience?.playing(!!state.playing || always, stopped); // switched off: at once, without the linger after a video
  $('hush').hidden = !(always && settings.ambience.sounds.some((s) => s.id && s.volume > 0));
}
function changed(value, part) {
  settings = { ...settings, [part]: value[part] };
  if (part === 'ambience') { ambience?.set(value.ambience); backgroundSounds(); }
  call('set', { [part]: value[part] });
}

// --- keys
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && open && !e.isComposing) { toggle(null); return; }
  if (e.target instanceof Element && e.target.closest('input, select, textarea, #mixer-panel')) return;
  if (e.key === ' ' && e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible')) return; // space presses the button that was reached with Tab
  const action = actionFor({ key: e.key, ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey, shift: e.shiftKey });
  if (!action) return;
  e.preventDefault();
  if (action === 'search') { if (open !== 'search') toggle('search'); } else run(action);
});

// --- the picture: a drag moves the window; a click does nothing
{
  let from = null;
  let moving = false;
  const end = () => { if (moving) call('move', 'end'); from = null; moving = false; };
  $('screen').addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.target !== $('screen')) return;
    $('screen').setPointerCapture(e.pointerId);
    from = [e.screenX, e.screenY];
  });
  $('screen').addEventListener('pointermove', (e) => {
    if (from && !(e.buttons & 1)) end();
    if (from && !moving && Math.max(Math.abs(e.screenX - from[0]), Math.abs(e.screenY - from[1])) > 4) { moving = true; call('move', 'start'); }
  });
  $('screen').addEventListener('pointerup', end);
  for (const name of ['pointercancel', 'lostpointercapture']) $('screen').addEventListener(name, end);
}

// --- the window's edges and corners. The app follows the mouse by itself, once per frame
for (const grip of document.querySelectorAll('.grip, .edge')) {
  let held = false;
  const end = () => { if (held) { held = false; call('resize', 'end'); } };
  grip.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    grip.setPointerCapture(e.pointerId);
    held = true;
    call('resize', 'start', Number(grip.dataset.side), Number(grip.dataset.end));
  });
  grip.addEventListener('pointermove', (e) => { if (!(e.buttons & 1)) end(); }); // let go without this window hearing of it
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) grip.addEventListener(name, end);
}

on((name, value) => {
  if (name === 'state') show(value);
  else if (name === 'level') document.body.classList.toggle('dim', value.dim);
  else if (name === 'open' && open !== value) toggle(value);
  else if (name === 'note') tell(value);
});

{ const first = await call('ready'); known(first); $('version').textContent = `YouTube Pop-out ${first.version}`; }
let sounds = [];
try { ambience = await createAmbience(new URL('../../assets/ambience/', import.meta.url).href); ambience.own(await call('sounds')); ambience.set(settings.ambience); sounds = ambience.list(); } catch (e) { console.error('no ambience:', e); }
$('credits').append(...sounds.filter((s) => s.author).map((s) => Object.assign(document.createElement('li'), { textContent: `${s.name}: ${s.author}, ${s.license}` })));
mixer = mixerPanel({ settings: { mixer: settings.mixer, ambience: settings.ambience }, sounds, onChange: changed, onFolder: async () => { const problem = await call('folder'); if (problem) tell(problem); } });
$('mixer-panel').append(mixer);
$('hush').addEventListener('click', () => { const a = { ...settings.ambience, always: false }; mixer.update({ ambience: a }); changed({ ambience: a }, 'ambience'); });
backgroundSounds();
