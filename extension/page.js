// Watches the video of this YouTube page and does what background.js asks. See PROTOCOL.md for the messages.
(() => {
  const ID = /^[\w-]{11}$/;
  const text = (t, most = 300) => typeof t === "string" ? t.trim().slice(0, most) : "";
  const pause = ms => new Promise(done => setTimeout(done, ms));
  const box = () => document.getElementById(location.pathname.startsWith("/shorts/") ? "shorts-player" : "movie_player");
  const find = () => box()?.querySelector("video") ?? null;
  const shown = b => !!b && b.style.display !== "none" && !b.disabled && b.getAttribute("aria-disabled") !== "true";
  const captions = () => box()?.querySelector(".ytp-subtitles-button");
  let port, told = "", at = 0, armed = null;

  function ask(what, value) {                                               // the answer comes before dispatchEvent returns
    let got = {};
    const hear = e => { try { got = JSON.parse(e.detail) ?? {}; } catch { } };
    addEventListener("popout-answer", hear, {once: true});
    dispatchEvent(new CustomEvent("popout-ask", {detail: JSON.stringify([what, value ?? null])}));
    removeEventListener("popout-answer", hear);
    return got;
  }

  function look() {
    const v = find(), d = v && ask("about");
    if (!v || !ID.test(d.id)) return null;
    const b = box(), cc = captions(), has = d.captions === true && !!cc, on = has && cc.getAttribute("aria-pressed") === "true";
    const m = navigator.mediaSession?.metadata, ad = b.classList.contains("ad-showing");
    return {
      id: d.id, title: text(!ad && m?.title || d.title), channel: text(!ad && m?.artist || d.channel), playing: !v.paused && !v.ended, ended: v.ended, live: d.live === true, ad,
      muted: d.muted ?? v.muted, pip: document.pictureInPictureElement === v, canNext: shown(b.querySelector(".ytp-next-button")), canPrevious: shown(b.querySelector(".ytp-prev-button")),
      time: v.currentTime, duration: Number.isFinite(v.duration) ? v.duration : 0, rate: v.playbackRate, volume: d.volume ?? v.volume, captions: has ? on : null,
      caption: on ? text([...b.querySelectorAll(".caption-visual-line")].map(l => l.textContent).join("\n")) : "", list: new URLSearchParams(location.search).has("list"),
    };
  }

  function tell(force) {
    if (!chrome.runtime?.id) return;                                        // the extension was updated or switched off: this copy of it can't reach anyone anymore
    const s = look(), now = Date.now(), {time, ...rest} = s ?? {}, same = JSON.stringify(rest);
    if (!force && same === told && (now - at < 900 || !s?.playing)) return;
    told = same; at = now; send({type: "state", state: s});
  }
  function send(m) {
    try { if (!port) connect(); port.postMessage(m); } catch { port = null; }
  }
  function connect() {
    port = chrome.runtime.connect({name: "page"});
    port.onMessage.addListener(m => act(m));
    port.onDisconnect.addListener(() => { void chrome.runtime.lastError; port = null; setTimeout(tell, 1000, true); });
  }

  // --- things a browser only allows right after a real key press
  const key = e => {
    if (!armed || !e.isTrusted || e.key !== "q" || e.ctrlKey || e.altKey || e.metaKey) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.type === "keydown") { const a = armed; armed = null; a.work().then(() => a.done(null), () => a.done("failed")); }
  };
  for (const kind of ["keydown", "keypress", "keyup"]) addEventListener(kind, key, true);
  const withKey = (n, work) => new Promise(done => {
    armed?.done("failed");
    const mine = armed = {work, done};
    const call = left => {
      if (armed !== mine) return;
      if (!left) { armed = null; done("no key"); return; }
      send({type: "key", n, title: text(document.title)}); setTimeout(call, 600, left - 1);
    };
    call(10);
  });

  async function pip(n, on) {
    if (!on) { if (document.pictureInPictureElement) await document.exitPictureInPicture(); return null; }
    const v = find();
    if (!document.pictureInPictureEnabled || !v?.requestPictureInPicture) return "unsupported";
    for (let k = 0; v.readyState < 1 && k < 30; k++) await pause(100);
    return document.pictureInPictureElement ? null : withKey(n, () => v.requestPictureInPicture());
  }
  async function start(n) {
    const v = find();
    if (!v) return "no video";
    try { await v.play(); return null; } catch (e) { return e.name === "NotAllowedError" ? withKey(n, () => find().play()) : null; }
  }
  const go = to => { const v = find(); v.currentTime = Math.max(0, v.duration ? Math.min(to(v), v.duration - .5) : to(v)); };
  const work = {
    play: ({n}) => start(n), pause: () => find()?.pause(), seek: ({value}) => go(() => value), skip: ({value}) => go(v => v.currentTime + value),
    captions: ({value}) => { const s = look(); if (s?.captions == null) return "failed"; if (value !== s.captions) captions().click(); },
    pip: ({n, value}) => pip(n, value),
    mix: ({value}) => { dispatchEvent(new CustomEvent("popout-mix", {detail: JSON.stringify(value)})); },     // for a mixer in the page; only the Windows version adds one
    open: async ({value}) => {                                             // YouTube goes there by itself, and an open picture-in-picture stays; if that doesn't work, the page is loaded
      ask("open", value);
      for (let k = 0; k < 40; k++) { await pause(100); if (new URLSearchParams(location.search).get("v") === value && ask("about").id === value) return; }
      location.assign("/watch?v=" + value);
    },
  };
  for (const what of ["rate", "volume", "mute", "next", "previous"]) work[what] = ({value}) => ask(what, value).ok ? null : "failed";
  async function act(m) {
    let error = "unknown";
    try { if (Object.hasOwn(work, m.what)) error = await work[m.what](m) ?? null; } catch { error = "failed"; }
    send({type: "done", job: m.job, error}); setTimeout(tell, 60);
  }

  // --- media events also arrive on time while the tab is in the background; timers there don't
  for (const kind of ["play", "playing", "pause", "ended", "seeked", "ratechange", "volumechange", "timeupdate", "durationchange", "loadedmetadata", "enterpictureinpicture", "leavepictureinpicture"])
    addEventListener(kind, e => { if (e.target === find()) tell(kind === "seeked"); }, true);
  addEventListener("yt-navigate-finish", () => tell());
  addEventListener("pagehide", () => { port?.disconnect(); port = null; });
  addEventListener("pageshow", e => { if (e.persisted) tell(true); });
  setInterval(() => tell(), 1000);
  tell(true);
})();
