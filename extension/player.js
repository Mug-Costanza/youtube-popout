// Runs inside YouTube's own page, because only there its player can be asked and told things. Talks to page.js through two events with plain JSON text.
(() => {
  const ID = /^[\w-]{11}$/;
  const player = () => document.getElementById(location.pathname.startsWith("/shorts/") ? "shorts-player" : "movie_player");
  const about = () => {                                                     // the volume is asked here because YouTube turns loud videos down by itself
    const p = player(), d = p?.getVideoData?.();
    return d ? {id: d.video_id, title: d.title, channel: d.author, live: !!d.isLive, volume: p.getVolume?.() / 100, muted: p.isMuted?.(), captions: !!p.getPlayerResponse?.()?.captions?.playerCaptionsTracklistRenderer?.captionTracks?.length} : {};
  };
  const act = {
    rate: v => player().setPlaybackRate(v),
    volume: v => player().setVolume(v * 100),
    mute: on => on ? player().mute() : player().unMute(),
    next: () => player().nextVideo(),
    previous: () => player().previousVideo(),
    open: id => ID.test(id) && document.querySelector("ytd-app").dispatchEvent(new CustomEvent("yt-navigate", {bubbles: true, composed: true, detail: {endpoint: {
      commandMetadata: {webCommandMetadata: {url: "/watch?v=" + id, webPageType: "WEB_PAGE_TYPE_WATCH", rootVe: 3832}}, watchEndpoint: {videoId: id}}}})),
  };
  addEventListener("popout-ask", e => {
    let answer = {};
    try {
      const [what, value] = JSON.parse(e.detail);
      if (what === "about") answer = about();
      else if (Object.hasOwn(act, what)) { act[what](value); answer = {ok: true}; }
    } catch { }
    dispatchEvent(new CustomEvent("popout-answer", {detail: JSON.stringify(answer)}));
  });
})();
