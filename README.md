<div align="center">

<img src="icons/music-overlay.svg" width="96" alt="">

# YouTube pop-out for Linux

A small always-on-top player that floats over everything and controls the video or song playing in Firefox.

[Install](#install) · [Features](#features) · [Shortcuts](#shortcuts) · [If it doesn't work](#if-it-doesnt-work) · [Sounds](#sounds)

<img src="docs/main.webp" width="630" alt="The pop-out: a video with the title, a volume slider, a position bar and the playback buttons below it">

</div>

## Features

- **Control what plays**: play, pause, skip, volume, playback speed, and YouTube's captions
- **The video inside it**: Firefox's picture-in-picture video sits inside the pop-out; move and resize them as one
- **Search**: a YouTube search, with suggestions as you type, that replaces the current video
- **What's next**: suggested videos when one ends
- **Mixer**: sub, bass, mids, voices, treble, balance, reverb, lo-fi
- **Background sounds**: two at once (rain, ocean, coffee shop, white noise...), with or without music
- **Keyboard shortcuts** you can see and change in the pop-out (Cinnamon)
- **Kind to OLED screens**: it dims, shifts and hides itself to protect them

Without the video, only the controls stay:

<p align="center"><img src="docs/small.webp" width="542" alt="The pop-out without a video: a small cover beside the controls"></p>

<table>
<tr><th width="50%">Suggestions as you type</th><th width="50%">Search results</th></tr>
<tr valign="top">
<td><img src="docs/typing.webp" alt="A search box below the player with four suggestions"></td>
<td><img src="docs/search.webp" alt="Four search results with pictures, titles and lengths below the player"></td>
</tr>
<tr><th>Mixer</th><th>Background sounds</th></tr>
<tr valign="top">
<td><img src="docs/mixer.webp" alt="The mixer with presets, sliders from sub to lo-fi, and two background sounds"></td>
<td><img src="docs/sounds.webp" alt="The list of background sounds, sorted into rain, water, nature and places"></td>
</tr>
<tr><th>When a video ends</th><th>Keyboard shortcuts</th></tr>
<tr valign="top">
<td><img src="docs/next.webp" alt="Four suggested videos in the place of the video that ended"></td>
<td><img src="docs/keys.webp" alt="The list of shortcuts, each with a button to change it"></td>
</tr>
</table>

<sub>The videos, titles and shortcuts in these pictures are made-up examples.</sub>

## Install

For Linux Mint, or another Debian or Ubuntu system, with X11, PipeWire and Firefox. The keyboard shortcuts need Cinnamon.

### With the setup file

1. Get `YouTubePopout-Setup` (69 MB, most of it sounds). While this repository is private and has no downloads, make it yourself with `./make-setup.sh`; it lands in `dist/` and can be copied to another PC.
2. Right-click it, Properties, Permissions, and allow it to run as a program. A download loses that permission; a copy on a USB stick may too.
3. Double-click it and choose Run. If something is missing, it asks before installing that, and your password is needed only then.

### From the source

```sh
gh repo clone Mug-Costanza/youtube-popout
cd youtube-popout
./install.sh
```

### Then

1. Close Firefox and open it again once. The installer adds a rule to its `userChrome.css` that keeps Firefox's own controls off the picture.
2. Open **YouTube Pop-out** from the menu and play a video in Firefox.
3. Press the keyboard button in the pop-out to give it a shortcut for hiding and showing it.

### Needs, update, remove

| | |
|---|---|
| **Needs** | `python3-gi`, `python3-gi-cairo`, `gir1.2-gtk-3.0`, `wmctrl`, `x11-utils`, `pulseaudio-utils`, `pipewire-bin`, `g++`, `libpulse-dev`, `libsndfile1`; the installer offers to install them |
| **Update** | `git pull`, then `./install.sh` again, or open a newer setup file. Then close the pop-out with its × and open it again |
| **Remove** | `./uninstall.sh`; with `--all` also its settings. Without the source: `./YouTubePopout-Setup --unpack popout`, then `popout/uninstall.sh` |

## If it doesn't work

| | |
|---|---|
| Nothing happens on a double-click | Run `./YouTubePopout-Setup` in a terminal to see why |
| The mixer does nothing | `systemctl --user status video-mixer.service` says whether its sound filter runs |
| Firefox's buttons are on the picture | Firefox hasn't been closed since the installation. `python3 firefox/clean-picture.py remove` takes the rule out again |

## Shortcuts

The keyboard button in the pop-out lists its shortcuts and changes them (Cinnamon). These commands work in your own shortcuts too:

| Command | |
|---|---|
| `music-overlay` | Show or hide the pop-out |
| `music-overlay do PlayPause` | Play or pause |
| `music-overlay skip 10`, `music-overlay skip -10` | Jump 10 seconds forward or back |
| `music-overlay tab` | Show the browser tab that is playing |
| `music-overlay pip` | Open or close its picture-in-picture |

The comment at the top of `bin/music-overlay` explains the rest.

## Sounds

The recordings (69 MB) are in `sounds/library`, and `./install.sh` installs them. White, pink and brown noise are made by the
player itself, and you can add your own files in `~/Music/Background sounds` (ogg, opus, mp3, flac, wav).

The recordings come from radio aporee on archive.org and are public domain or [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
`sounds/CREDITS.txt` names the author, source, license and edits for each one; keep it with the recordings if you share them.

## The other version

[Popout Player](https://github.com/Mug-Costanza/popout-player) is a separate app that doesn't need Firefox.
