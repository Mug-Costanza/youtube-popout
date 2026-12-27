# YouTube pop-out for Linux

A small always-on-top player that floats over everything and controls the video or song playing in Firefox, Chrome or Brave.

- Play, pause, skip, volume, and a YouTube search, with suggestions as you type, that replaces the current video
- The browser's picture-in-picture video sits inside the pop-out; move and resize them as one
- Playback speed, and YouTube's captions
- Keyboard shortcuts you can see and change in the pop-out (Cinnamon)
- Suggested videos when one ends: always, only when you use picture-in-picture, only when you don't, or never. Hidden ones come back with a button in the same menu
- Mixer: sub, bass, mids, voices, treble, balance, reverb, lo-fi
- Two background sounds at once (rain, ocean, coffee shop, white noise...), with or without music
- Dims, shifts and hides itself to protect OLED screens

## Install

For Linux Mint, or another Debian or Ubuntu system, with X11, PipeWire, and Firefox, Chrome or Brave. The keyboard shortcuts need Cinnamon.

**With the setup file**

1. Download `YouTubePopout-Setup` (69 MB, most of it sounds) from the [latest release](https://github.com/Mug-Costanza/youtube-popout/releases/latest). `./make-setup.sh` makes the same file from the source.
2. Right-click it, Properties, Permissions, and allow it to run as a program. A download loses that permission; a copy on a USB stick may too.
3. Double-click it and choose Run. If something is missing, it asks before installing that, and your password is needed only then.

**From the source**

```sh
gh repo clone Mug-Costanza/youtube-popout
cd youtube-popout
./install.sh
```

**Then**

1. Get your browser ready, once:
   - **Firefox**: close it and open it again. The installer adds a rule to its `userChrome.css` that keeps Firefox's own controls off the picture.
   - **Brave**: the installer asks whether to add the pop-out's extension. Say yes, then close Brave and open it again. (Or add it by hand, as in Chrome.)
   - **Chrome**, Edge, Chromium, Vivaldi, Opera: open `chrome://extensions`, switch on **Developer mode**, press **Load unpacked**, press Ctrl+L, paste `~/.local/share/music-overlay/extension`, and press Enter.
2. Open **YouTube Pop-out** from the menu and play a video.
3. Press the keyboard button in the pop-out to give it a shortcut for hiding and showing it.

| | |
|---|---|
| Needs | `python3-gi`, `python3-gi-cairo`, `gir1.2-gtk-3.0`, `wmctrl`, `x11-utils`, `pulseaudio-utils`, `pipewire-bin`, `g++`, `libpulse-dev`, `libsndfile1`; the installer offers to install them |
| Update | `git pull`, then `./install.sh` again, or open a newer setup file. Then close the pop-out with its × and open it again |
| Remove | `./uninstall.sh`; with `--all` also its settings. Without the source: `./YouTubePopout-Setup --unpack popout`, then `popout/uninstall.sh` |

**If it doesn't work**

- Nothing happens on a double-click: run `./YouTubePopout-Setup` in a terminal to see why.
- The mixer does nothing: `systemctl --user status video-mixer.service` says whether its sound filter runs.
- Speed and captions are gray in Chrome or Brave: the extension is missing or switched off, see `chrome://extensions`. If you had the page open before you added it, reload the page.
- Firefox's buttons are on the picture: Firefox hasn't been closed since the installation. `python3 firefox/clean-picture.py remove` takes the rule out again.

`music-overlay skip 10`, `music-overlay do PlayPause`, `music-overlay tab` and `music-overlay pip` work in your own shortcuts too. The comment at the top of `bin/music-overlay` explains the rest.

## Chrome, Brave and other Chromium browsers

They tell other programs only a title and a position. The rest needs a small extension, which only sees youtube.com and only talks to the pop-out on your computer.

| | With the extension | Without it |
|---|---|---|
| Play, pause, skip, position, volume, mixer | yes | yes |
| Picture-in-picture | one press | right-click the video twice, choose Picture in picture, then press the pop-out's button |
| Another video from the search | replaces the current one in its tab | opens a new tab; the old one stays, paused |
| Speed, captions, suggestions at the end | yes | no |
| Go to the browser tab | the tab | the window |

- Tested with Brave and Chrome 159. Edge, Chromium, Vivaldi and Opera should work the same way but haven't been tried. Browsers from Flatpak or Snap can't start the pop-out's helper, so they work as without the extension at best.
- The extension isn't in the Chrome Web Store. Chrome takes it only by hand, may remind you that Developer mode is on, and doesn't update it by itself: after an update of the pop-out, press the round arrow on its card in `chrome://extensions`. Brave calls it an extension it can't verify, for the same reason.
- If you installed a browser after the pop-out, run `./install.sh` again.
- Chromium always writes "youtube.com" at the top of its picture-in-picture, so that you know where a picture comes from. That stays visible.
- `extension/PROTOCOL.md` describes the messages between the extension and the pop-out.

## Sounds

The recordings (69 MB) are in `sounds/library`, and `./install.sh` installs them. White, pink and brown noise are made by the
player itself, and you can add your own files in `~/Music/Background sounds` (ogg, opus, mp3, flac, wav).

The recordings come from radio aporee on archive.org and are public domain or [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
`sounds/CREDITS.txt` names the author, source, license and edits for each one; keep it with the recordings if you share them.

## The other version

[Popout Player](https://github.com/Mug-Costanza/popout-player) is a separate app that doesn't need a browser.
