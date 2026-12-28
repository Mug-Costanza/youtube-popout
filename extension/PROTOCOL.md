# Messages between the browser extension and the pop-out, version 1

The same on every system and in every browser. Transport: native messaging (`runtime.connectNative`), one connection that stays open; each message is a length (32 bits, native byte order) and JSON in UTF-8.
The program that the browser starts for it belongs to the pop-out. The extension doesn't know or care what it is. If it goes away, the extension connects again after a pause.

| | |
|---|---|
| Host name | `io.github.mug_costanza.youtube_popout` |
| Extension ID in Chrome, Brave, Edge... | `kadcljgfjeimknhkfnlkiogfjoeidcgi`, so `"allowed_origins": ["chrome-extension://kadcljgfjeimknhkfnlkiogfjoeidcgi/"]` |
| Extension ID in Firefox | `youtube-popout@mug-costanza.github.io`, in `"allowed_extensions"` |

Both sides check every message: a video ID matches `^[A-Za-z0-9_-]{11}$`, numbers are finite and in range, text is cut to 300 characters, a message has at most 64 KB. Unknown types and fields are ignored, so new ones can be added.
`tab` is the browser's number for a tab. Times are in seconds.

## Extension to pop-out

- `{type: "hello", version: 1, browser: "chrome" | "brave" | "edge" | "opera" | "vivaldi" | "chromium" | "firefox"}` first, on every connection. Browsers that don't say who they are come as `chrome` or `chromium`; the program that started the host knows better.
- `{type: "state", ...}` for one YouTube video: the one that plays, else the one that played last. On every change, and once a second while it plays.
  - `tab`, `id`, `title`, `channel`
  - `playing`, `ended`, `live`, `ad`, `muted`, `pip` (its picture is in its own window), `canNext`, `canPrevious`: true or false
  - `time`, `duration` (0: unknown), `rate` (0.25 to 2; other values are possible if the page set them), `volume` (0 to 1)
  - `captions`: true, false, or null if the video has none. `caption`: the words shown right now, with line breaks, because Chrome's picture-in-picture leaves them out
  - `list`: it is part of a playlist
- `{type: "none"}` when no YouTube video is open.
- `{type: "key", title, n?}`: the page needs one real key press, because browsers start sound or picture-in-picture only after one. Press **q** in the browser window whose title contains `title`; it need not be the active window if the system can do that. The page swallows that key. `n` is the request it belongs to. Repeated every 0.6 s, for up to 6 s, until it worked.
- `{type: "done", n, ok, error?}` answers a request that had an `n`, once it is finished. Errors: `invalid`, `unknown`, `no video`, `no key` (none arrived in time), `gone` (the page was left meanwhile), `unsupported` (Firefox has no picture-in-picture for extensions: use its own shortcut), `failed`.

## Pop-out to extension

Each may have `n`, a whole number that comes back in `done`. All but `open` and `mix` act on the video in the last `state`, or on `tab` if that is given.

- `{type: "do", action}`: `play`, `pause`, `playpause`, `next`, `previous`, `mute`, `captions`, `pip`, `tab`. `mute`, `captions` and `pip` switch over, or take `on: true | false`. `tab` brings the video's tab to the front of its window and asks the system to show that window. `pip` may show the tab for a moment and sends `key`.
- `{type: "seek", time}`, `{type: "skip", seconds}`
- `{type: "volume", value?, muted?}`, `{type: "rate", value}` (0.25 to 2)
- `{type: "mix", sub?, bass?, mids?, voices?, treble?, balance?, reverb?, lofi?}`: the sound of every YouTube page, now and until the next such message. Bands -12 to 12 (decibels), balance -10 (left) to 10, reverb and lofi 0 to 10; what is missing is 0. Only the copy of the extension that comes with the Windows version has the mixer for it; elsewhere nothing happens.
- `{type: "open", id}`: the video takes the place of the current one, in its tab and in its picture-in-picture window, which stays open. A playlist, live stream or pinned tab is left alone (only paused), and a new tab opens; likewise if there is no video. May send `key`. `done` comes when it plays.
