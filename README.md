<div align="center">

<img src="icons/music-overlay.svg" width="96" alt="">

# YouTube Pop-out

A small always-on-top player that floats over everything and controls the video or song playing in your browser. For Windows and Linux.

### [⬇ Download for Windows](https://github.com/Mug-Costanza/youtube-popout/releases/latest/download/YouTube-Pop-out-windows-setup.exe) &nbsp;·&nbsp; [⬇ Download for Linux](https://github.com/Mug-Costanza/youtube-popout/releases/download/v1.0.0/YouTubePopout-Setup)

[Install](#install) · [Features](#features) · [Chrome and Brave](#chrome-brave-and-other-chromium-browsers) · [Shortcuts](#shortcuts) · [If it doesn't work](#if-it-doesnt-work) · [Sounds](#sounds) · [Made with AI](#made-with-ai)

<img src="docs/main.webp" width="630" alt="The pop-out: a video with the title, a volume slider, a position bar and the playback buttons below it">

</div>

## Features

- **Control what plays**: play, pause, skip, volume, playback speed, and YouTube's captions
- **The video inside it**: the browser's picture-in-picture video sits inside the pop-out; move and resize them as one
- **Search**: a YouTube search, with suggestions as you type, that replaces the current video
- **What's next**: suggested videos when one ends: always, only when you use picture-in-picture, only when you don't, or never. Hidden ones come back with a button in the same menu
- **Mixer**: sub, bass, mids, voices, treble, balance, reverb, lo-fi
- **Background sounds**: two at once (rain, ocean, coffee shop, white noise...), with or without music
- **Keyboard shortcuts** you can see and change in the pop-out (Cinnamon)
- **In the menu and the taskbar**, like any other program: a click on its icon brings it up, another click hides it. With nothing playing, it offers to open YouTube or to go on with your last video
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

### Windows

For 64-bit Windows 10 and 11, with Chrome, Brave or Edge.

1. **[Download for Windows](https://github.com/Mug-Costanza/youtube-popout/releases/latest/download/YouTube-Pop-out-windows-setup.exe)** and open the file.
2. If Windows says **Windows protected your PC**, click **More info**, then **Run anyway**. (The file isn't signed by a company, so Windows doesn't know it.) Then click through the setup.
3. The pop-out opens and shows how to connect your browser, one step at a time. You do that once; it takes about a minute.

That's all: play a video on YouTube, and it shows up in the pop-out.

Don't want to install anything? The [portable file](https://github.com/Mug-Costanza/youtube-popout/releases/latest/download/YouTube-Pop-out-windows-portable.exe) is the same program in one file that just runs. [More about the Windows version](desktop/README.md).

### Linux

For Linux Mint, or another Debian or Ubuntu system, with X11, PipeWire, and Firefox, Chrome or Brave. The keyboard shortcuts need Cinnamon.

#### With the setup file

1. **[Download for Linux](https://github.com/Mug-Costanza/youtube-popout/releases/download/v1.0.0/YouTubePopout-Setup)** (69 MB, most of it sounds). `./make-setup.sh` makes the same file from the source.
2. Right-click it, Properties, Permissions, and allow it to run as a program. A download loses that permission; a copy on a USB stick may too.
3. Double-click it and choose Run. If something is missing, it asks before installing that, and your password is needed only then.

#### From the source

```sh
gh repo clone Mug-Costanza/youtube-popout
cd youtube-popout
./install.sh
```

#### Then

1. Get your browser ready, once:

   | | |
   |---|---|
   | **Firefox** | Close it and open it again. The installer adds a rule to its `userChrome.css` that keeps Firefox's own controls off the picture |
   | **Brave** | The installer asks whether to add the pop-out's extension. Say yes, then close Brave and open it again. (Or add it by hand, as in Chrome) |
   | **Chrome**, Edge, Chromium, Vivaldi, Opera | Open `chrome://extensions`, switch on **Developer mode**, press **Load unpacked**, press `Ctrl+L`, paste `~/.local/share/music-overlay/extension`, and press Enter |

2. Open **YouTube Pop-out** from the menu and play a video.
3. To keep its icon in the taskbar, right-click it there and choose **Pin to panel**. The keyboard button in the pop-out also gives it a shortcut for hiding and showing it.

#### Needs, update, remove

| | |
|---|---|
| **Needs** | `python3-gi`, `python3-gi-cairo`, `gir1.2-gtk-3.0`, `wmctrl`, `x11-utils`, `pulseaudio-utils`, `pipewire-bin`, `g++`, `libpulse-dev`, `libsndfile1`; the installer offers to install them |
| **Update** | `git pull`, then `./install.sh` again, or open a newer setup file. Then open the pop-out from the menu once: the new one takes the place of the one that is running |
| **Remove** | `./uninstall.sh`; with `--all` also its settings. Without the source: `./YouTubePopout-Setup --unpack popout`, then `popout/uninstall.sh` |

## If it doesn't work

On Linux. For Windows, see [the Windows version](desktop/README.md).

| | |
|---|---|
| Nothing happens on a double-click | Run `./YouTubePopout-Setup` in a terminal to see why |
| The mixer does nothing | `systemctl --user status video-mixer.service` says whether its sound filter runs |
| Speed and captions are gray in Chrome or Brave | The extension is missing or switched off, see `chrome://extensions`. If you had the page open before you added it, reload the page |
| Firefox's buttons are on the picture | Firefox hasn't been closed since the installation. `python3 firefox/clean-picture.py remove` takes the rule out again |

## Chrome, Brave and other Chromium browsers

They tell other programs only a title and a position. The rest needs a small extension, which only sees youtube.com and only talks to the pop-out on your computer.

| | With the extension | Without it |
|---|---|---|
| Play, pause, skip, position, volume, mixer | yes | yes |
| Picture-in-picture | one press | right-click the video twice, choose Picture in picture, then press the pop-out's button |
| Another video from the search | replaces the current one in its tab | opens a new tab; the old one stays, paused |
| Speed, captions, suggestions at the end | yes | no |
| Go to the browser tab | the tab | the window |

- **Tested** with Brave and Chrome 159. Edge, Chromium, Vivaldi and Opera should work the same way but haven't been tried. Browsers from Flatpak or Snap can't start the pop-out's helper, so they work as without the extension at best.
- **Not in the Chrome Web Store**: Chrome takes the extension only by hand, may remind you that Developer mode is on, and doesn't update it by itself. After an update of the pop-out, press the round arrow on its card in `chrome://extensions`. Brave calls it an extension it can't verify, for the same reason.
- **A browser installed after the pop-out**: run `./install.sh` again.
- **"youtube.com" on the picture**: Chromium always writes it at the top of its picture-in-picture, so that you know where a picture comes from. That stays visible.
- `extension/PROTOCOL.md` describes the messages between the extension and the pop-out.

## Shortcuts

The keyboard button in the pop-out lists its shortcuts and changes them (Cinnamon). These commands work in your own shortcuts too:

| Command | |
|---|---|
| `music-overlay` | Show or hide the pop-out |
| `music-overlay show` | Show it, if it isn't there already |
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

## Made with AI

Most of the code and the text of this project, this page included, was written with [Claude](https://claude.com), an AI model made by Anthropic. The author decided what it should do, and tried it on Linux Mint and on Windows 10. The commits that Claude worked on name it as a co-author.

The background recordings, the pictures on this page and YouTube itself are not made by AI. If something doesn't work or looks wrong, please open an issue.

## The other version

[Popout Player](https://github.com/Mug-Costanza/popout-player) is a separate app that doesn't need a browser.
