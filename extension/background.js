// Between the YouTube pages (page.js) and the pop-out on this computer. See PROTOCOL.md for the messages; everything that comes in from either side is checked here.
const HOST = "io.github.mug_costanza.youtube_popout", ID = /^[\w-]{11}$/, WATCH = "https://www.youtube.com/watch?v=";
const pages = new Map();                                                    // tab: {port, state, since}
const jobs = new Map(); let job = 0;
const waiting = new Set();                                                  // called at every change of a page
const MIX = {sub: 12, bass: 12, mids: 12, voices: 12, treble: 12, balance: 10, reverb: 10, lofi: 10}; let mix = null;
let host = null, retry = 0, next = 0, told = "";

const text = t => typeof t === "string" ? t.slice(0, 300) : "";
const number = (v, low, high) => typeof v === "number" && v >= low && v <= high;     // also false for NaN
const whole = v => Number.isSafeInteger(v) && v >= 0;

// --- the pop-out
function connect() {
  if (host || Date.now() < next) return;
  try { host = chrome.runtime.connectNative(HOST); } catch { return; }
  const mine = host, since = Date.now(); told = "";
  host.onMessage.addListener(m => hear(m));
  host.onDisconnect.addListener(() => {                                      // the pop-out isn't installed, or was updated
    void chrome.runtime.lastError;
    if (host !== mine) return;
    host = null; retry = Date.now() - since > 60000 ? 2000 : Math.min(60000, retry * 2 || 2000); next = Date.now() + retry; setTimeout(connect, retry + 50);
  });
  tell({type: "hello", version: 1, browser: browser()}); report();
}
function browser() {
  if (navigator.brave) return "brave";
  const names = (navigator.userAgentData?.brands ?? []).map(b => b.brand).join() || navigator.userAgent;
  for (const [mark, name] of [["Brave", "brave"], ["Edge", "edge"], ["Opera", "opera"], ["Vivaldi", "vivaldi"], ["Google Chrome", "chrome"], ["Firefox", "firefox"]]) if (names.includes(mark)) return name;
  return "chromium";
}
function tell(m) { try { host?.postMessage(m); } catch { } }

// --- which video is meant: the one that plays, else the one that played last
function current() {
  let best = null;
  for (const [tab, p] of pages) if (p.state && (!best || (p.state.playing - best.state.playing || p.since - best.since) > 0)) best = {tab, ...p};
  return best;
}
function report() {
  const c = current(), m = c ? {type: "state", tab: c.tab, ...c.state} : {type: "none"}, now = JSON.stringify(m);
  if (host && now !== told) { told = now; tell(m); }
  for (const look of [...waiting]) look();
}
const until = (test, ms) => new Promise(done => {
  const end = ok => { waiting.delete(look); clearTimeout(timer); done(ok); }, look = () => { if (test()) end(true); }, timer = setTimeout(end, ms, false);
  waiting.add(look); look();
});

// --- the pages
function clean(s) {
  if (!s || typeof s !== "object" || !ID.test(s.id)) return null;
  const c = {id: s.id, title: text(s.title), channel: text(s.channel), caption: text(s.caption), captions: typeof s.captions === "boolean" ? s.captions : null};
  for (const k of ["playing", "ended", "live", "ad", "muted", "pip", "canNext", "canPrevious", "list"]) c[k] = s[k] === true;
  for (const [k, high, other] of [["time", 1e7, 0], ["duration", 1e7, 0], ["rate", 16, 1], ["volume", 1, 1]]) c[k] = number(s[k], 0, high) ? Math.round(s[k] * 1000) / 1000 : other;
  return c;
}
chrome.runtime.onConnect.addListener(port => {
  const tab = port.sender?.tab?.id;
  if (port.name !== "page" || tab === undefined || port.sender.frameId !== 0 || !port.sender.url?.startsWith("https://www.youtube.com/")) { port.disconnect(); return; }
  const p = {port, state: null, since: pages.get(tab)?.since ?? 0}; pages.set(tab, p); connect();
  if (mix) port.postMessage({what: "mix", value: mix});
  port.onMessage.addListener(m => {
    if (pages.get(tab) !== p) return;
    if (m?.type === "state") {
      const s = clean(m.state);
      if (s?.playing && !p.state?.playing) p.since = Date.now();
      p.state = s; connect(); report();
    } else if (m?.type === "key") tell({type: "key", title: text(m.title), ...whole(m.n) && {n: m.n}});
    else if (m?.type === "done") jobs.get(m.job)?.(m.error === null ? null : text(m.error) || "failed");
  });
  port.onDisconnect.addListener(() => { void chrome.runtime.lastError; if (pages.get(tab) === p) { pages.delete(tab); report(); } });
});
function order(tab, what, value, n, ms = 9000) {                             // null once done, or what went wrong
  const p = pages.get(tab);
  if (!p) return Promise.resolve("no video");
  return new Promise(done => {
    const mine = ++job, gone = () => end("gone"), end = e => { jobs.delete(mine); clearTimeout(timer); p.port.onDisconnect.removeListener(gone); done(e); }, timer = setTimeout(end, ms, "failed");
    jobs.set(mine, end); p.port.onDisconnect.addListener(gone); p.port.postMessage({job: mine, what, value, n});
  });
}

// --- what the pop-out asks for
const DO = {
  play: (c, n) => order(c.tab, "play", null, n), pause: c => order(c.tab, "pause"), playpause: (c, n) => order(c.tab, c.state.playing ? "pause" : "play", null, n),
  next: c => order(c.tab, "next"), previous: c => order(c.tab, "previous"), mute: (c, n, on) => order(c.tab, "mute", on ?? !c.state.muted), captions: (c, n, on) => order(c.tab, "captions", on ?? null),
  tab: async c => { const t = await chrome.tabs.update(c.tab, {active: true}), w = await chrome.windows.get(t.windowId); await chrome.windows.update(t.windowId, w.state === "minimized" ? {focused: true, state: "normal"} : {focused: true}); return null; },
  pip: async (c, n, on = !c.state.pip) => {
    if (on === c.state.pip) return null;
    if (!on) return order(c.tab, "pip", false, n);
    const t = await chrome.tabs.get(c.tab), [was] = await chrome.tabs.query({active: true, windowId: t.windowId});     // a page only gets keys while its tab is shown
    if (was?.id !== c.tab) await chrome.tabs.update(c.tab, {active: true});
    const error = await order(c.tab, "pip", true, n, 11000);
    if (was && was.id !== c.tab && (await chrome.tabs.get(c.tab)).active) await chrome.tabs.update(was.id, {active: true}).catch(() => { });
    return error;
  },
};
async function open(id, n) {
  const c = current(), t = c && await chrome.tabs.get(c.tab).catch(() => null); let tab = c?.tab;
  const there = () => { const s = pages.get(tab)?.state; return s?.id === id && s; };
  if (t && !c.state.list && !c.state.live && !t.pinned) { if (await order(tab, "open", id, n) === "no video") return "failed"; }
  else {
    if (c?.state.playing) await order(tab, "pause");
    tab = (await chrome.tabs.create({url: WATCH + id, active: true, ...t && {windowId: t.windowId}})).id;
  }
  if (!await until(there, 25000)) return "failed";
  if (await until(() => there()?.playing, 1500)) return null;
  const error = await order(tab, "play", null, n);
  return error ?? (await until(() => there()?.playing, 8000) ? null : "failed");
}
function plan(m) {
  const own = pages.get(m.tab), c = whole(m.tab) ? own?.state && {tab: m.tab, ...own} : current(), n = m.n;
  if (m.type === "open") return ID.test(m.id) ? () => open(m.id, n) : "invalid";
  if (m.type === "do") {
    if (typeof m.action !== "string" || !Object.hasOwn(DO, m.action) || !["undefined", "boolean"].includes(typeof m.on)) return "invalid";
    return c ? () => DO[m.action](c, n, m.on) : "no video";
  }
  const one = {seek: ["time", 0, 1e7], skip: ["seconds", -1e7, 1e7], rate: ["value", .25, 2]}[m.type];
  if (one) return !number(m[one[0]], one[1], one[2]) ? "invalid" : c ? () => order(c.tab, m.type, m[one[0]]) : "no video";
  if (m.type === "volume") {
    if (m.value === undefined && m.muted === undefined || m.value !== undefined && !number(m.value, 0, 1) || !["undefined", "boolean"].includes(typeof m.muted)) return "invalid";
    return c ? async () => (m.value === undefined ? null : await order(c.tab, "volume", m.value)) ?? (m.muted === undefined ? null : await order(c.tab, "mute", m.muted)) : "no video";
  }
  if (m.type === "mix") {
    const given = Object.entries(MIX).map(([k, most]) => [k, m[k] ?? 0, k === "reverb" || k === "lofi" ? 0 : -most, most]);
    if (!given.every(([, v, low, high]) => number(v, low, high))) return "invalid";
    return () => { mix = Object.fromEntries(given); for (const p of pages.values()) p.port.postMessage({what: "mix", value: mix}); return null; };
  }
  return "unknown";
}
async function hear(m) {
  if (!m || typeof m !== "object" || Array.isArray(m) || typeof m.type !== "string") return;
  let error = m.n !== undefined && !whole(m.n) ? "invalid" : plan(m);
  try { if (typeof error === "function") error = await error(); } catch { error = "failed"; }
  if (whole(m.n)) tell({type: "done", n: m.n, ok: !error, ...error && {error}});
}

chrome.runtime.onStartup.addListener(connect);
chrome.runtime.onInstalled.addListener(connect);
connect();
