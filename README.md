# YouTube pop-out for Linux

A small always-on-top player that floats over everything and controls the video or song playing in Firefox.

- Play, pause, skip, volume, and a YouTube search, with suggestions as you type, that replaces the current video
- Firefox's picture-in-picture video sits inside the pop-out; move and resize them as one
- Playback speed, and YouTube's captions
- Keyboard shortcuts you can see and change in the pop-out (Cinnamon)
- Suggested videos when one ends: after every video, only with or only without picture-in-picture, or never
- Mixer: sub, bass, mids, voices, treble, balance, reverb, lo-fi
- Two background sounds at once (rain, ocean, coffee shop, white noise...), with or without music
- Dims, shifts and hides itself to protect OLED screens

## Install

For Linux Mint, or another Debian or Ubuntu system, with X11, PipeWire and Firefox. The keyboard shortcuts need Cinnamon.

**With the setup file**

1. Get `YouTubePopout-Setup` (69 MB, most of it sounds). While this repository is private and has no downloads, make it yourself with `./make-setup.sh`; it lands in `dist/` and can be copied to another PC.
2. Right-click it, Properties, Permissions, and allow it to run as a program. A download loses that permission; a copy on a USB stick may too.
3. Double-click it and choose Run. If something is missing, it asks before installing that, and your password is needed only then.

**From the source**

```sh
gh repo clone Mug-Costanza/youtube-popout
cd youtube-popout
./install.sh
```

**Then**

1. Close Firefox and open it again once. The installer adds a rule to its `userChrome.css` that keeps Firefox's own controls off the picture.
2. Open **YouTube Pop-out** from the menu and play a video in Firefox.
3. Press the keyboard button in the pop-out to give it a shortcut for hiding and showing it.

| | |
|---|---|
| Needs | `python3-gi`, `python3-gi-cairo`, `gir1.2-gtk-3.0`, `wmctrl`, `x11-utils`, `pulseaudio-utils`, `pipewire-bin`, `g++`, `libpulse-dev`, `libsndfile1`; the installer offers to install them |
| Update | `git pull`, then `./install.sh` again, or open a newer setup file. Then close the pop-out with its × and open it again |
| Remove | `./uninstall.sh`; with `--all` also its settings. Without the source: `./YouTubePopout-Setup --unpack popout`, then `popout/uninstall.sh` |

**If it doesn't work**

- Nothing happens on a double-click: run `./YouTubePopout-Setup` in a terminal to see why.
- The mixer does nothing: `systemctl --user status video-mixer.service` says whether its sound filter runs.
- Firefox's buttons are on the picture: Firefox hasn't been closed since the installation. `python3 firefox/clean-picture.py remove` takes the rule out again.

`music-overlay skip 10`, `music-overlay do PlayPause`, `music-overlay tab` and `music-overlay pip` work in your own shortcuts too. The comment at the top of `bin/music-overlay` explains the rest.

## Sounds

The recordings (69 MB) are in `sounds/library`, and `./install.sh` installs them. White, pink and brown noise are made by the
player itself, and you can add your own files in `~/Music/Background sounds` (ogg, opus, mp3, flac, wav).

The recordings come from radio aporee on archive.org and are public domain or [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
`sounds/CREDITS.txt` names the author, source, license and edits for each one; keep it with the recordings if you share them.

## The other version

[Popout Player](https://github.com/Mug-Costanza/popout-player) is a separate app that doesn't need Firefox.
