# YouTube pop-out for Linux

A small always-on-top player that floats over everything and controls the video or song playing in Firefox.

- Play, pause, skip, volume, and a YouTube search, with suggestions as you type, that replaces the current video
- Firefox's picture-in-picture video sits inside the pop-out; move and resize them as one
- Playback speed, and YouTube's captions
- Keyboard shortcuts you can see and change in the pop-out (Cinnamon)
- Suggested videos when one ends
- Mixer: sub, bass, mids, voices, treble, balance, reverb, lo-fi
- Two background sounds at once (rain, ocean, coffee shop, white noise...), with or without music
- Dims, shifts and hides itself to protect OLED screens

## Install

Made for Linux Mint (Cinnamon, X11) with PipeWire and Firefox.

    ./install.sh

Then run `music-overlay`, and give it a shortcut with its keyboard button. Start Firefox again once: the installer adds a rule to its `userChrome.css`
that keeps Firefox's own controls off the picture (`python3 firefox/clean-picture.py remove` takes it out). `music-overlay skip 10`, `music-overlay do PlayPause`, `music-overlay tab`
and `music-overlay pip` work as shortcuts too. The comment at the top of `bin/music-overlay` explains the rest.

## Sounds

The recordings (69 MB) are in `sounds/library`, and `./install.sh` installs them. White, pink and brown noise are made by the
player itself, and you can add your own files in `~/Music/Background sounds` (ogg, opus, mp3, flac, wav).

The recordings come from radio aporee on archive.org and are public domain or [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/).
`sounds/CREDITS.txt` names the author, source, license and edits for each one; keep it with the recordings if you share them.

## The other version

[Popout Player](https://github.com/Mug-Costanza/popout-player) is a separate app that doesn't need Firefox.
