# YouTube Pop-out for Windows

A small always-on-top window that controls the YouTube video playing in your own browser: Chrome, Brave or Edge, and Firefox with a limit (see below). For 64-bit Windows 10 and 11.

- Play, pause, skip, seek, volume, speed and captions
- A YouTube search with suggestions as you type; the video you pick replaces the current one in the same tab
- The video's cover beside the title while the picture is closed
- The browser's picture-in-picture sits inside the window; move and resize them as one
- Four suggested videos when one ends: always, only with or only without picture-in-picture, or never
- A sound mixer: sub, bass, mids, voices, treble, balance, reverb, lo-fi
- Two background sounds at once, with or without a video
- Its own icon in the taskbar: one click shows or hides it. With nothing playing, it offers to open YouTube or to go on with your last video
- Shortcuts that work in any program, an icon near the clock, burn-in protection for OLED screens

What the Linux version has and this one doesn't: the mixer for other sites in the browser (here it changes YouTube only).

## Install

1. **[Download the setup file](https://github.com/Mug-Costanza/youtube-popout/releases/latest/download/YouTube-Pop-out-windows-setup.exe)** and open it. Or take the [portable file](https://github.com/Mug-Costanza/youtube-popout/releases/latest/download/YouTube-Pop-out-windows-portable.exe) to use it without installing. The files aren't signed by a company, so Windows may say **Windows protected your PC**: click **More info**, then **Run anyway**.
2. The window shows the steps for the browser. They are needed once in each browser:
   1. In the pop-out, click **Connect Chrome** (or Brave, or Edge). The pop-out opens the browser and copies the folder's address.
   2. In the browser's menu (top right) click **Extensions**, then **Manage Extensions**, and switch on **Developer mode**.
   3. Click **Load unpacked**, paste into the box beside **Folder:** and click **Select Folder**.
   4. Play a video on YouTube. Reload its tab if it was open already. The pop-out says when the browser is connected.

The browser may remind you about "developer mode extensions" when it starts; keep the extension switched on. Don't delete the folder: the browser reads the extension from there. A newer version of the app updates it, and the browser takes it over when it restarts.

**Firefox** only keeps extensions signed by Mozilla. Until this one is, load it again after each start: `about:debugging`, **This Firefox**, **Load Temporary Add-on**, and pick `manifest.json` in the folder `extension for Firefox` (**Show the folder** in the pop-out leads there). Firefox doesn't let extensions open picture-in-picture: use the button on the video.

## Use

- The installed pop-out starts with Windows, hidden, so its icon is always in the taskbar; the settings switch that off. (A program can't pin itself to the taskbar. To pin it yourself, right-click its icon there and choose **Pin to taskbar**.)
- × hides the window and puts the picture back into its tab. A click on its icon in the taskbar shows it again, and so does opening it from the Start menu. To end it, right-click the icon and choose **Close window**, or **Quit** at the icon near the clock.
- With nothing playing, **Open YouTube** and **Go on with …** open the browser that was connected last.
- Drag the window by the picture or any empty place, and any edge or corner to resize it. A click on the picture does nothing.
- Picture-in-picture needs one key press in the YouTube page, which the pop-out does for you. If the browser doesn't accept that, its window comes forward for a moment.
- If the picture doesn't fit well, switch off **Keep the picture inside this window** in the settings; it is then the browser's own window again.
- In any program: hold **Alt** and **Shift** and press **K** to play or pause, **J** and **L** to go back and forward, **N** and **P** for the next and the previous video, **,** and **.** for the speed, **C** for captions, **I** for picture-in-picture, **G** to go to the browser tab, **Y** to show or hide the pop-out. The settings change them or switch them off.
- Keys in the window: Space or K, J, L, arrows, M, C, Shift+P, Shift+N, Shift+, and Shift+. as on YouTube; / searches.
- From other programs: `"YouTube Pop-out.exe" skip 10`, `skip -10`, `do playpause` (or `next`, `previous`, `faster`, `slower`, `captions`, `pip`, `tab`, `mute`, `show`).

**If something goes wrong:** `%APPDATA%\YouTube Pop-out\log.txt` says what the app noticed; **Show the log file** in the settings leads there. It holds no titles, searches or user name. The last video, to go on with, is in `last.json` in the same folder and is sent nowhere.

**Update:** open the newer setup file; your settings stay. If you use the portable program, end the old one first.

**Remove:** uninstall it in Windows' settings and remove the extension in the browser. Settings stay in `%APPDATA%\YouTube Pop-out`; the portable version leaves that folder and its entries for the browsers (`NativeMessagingHosts\io.github.mug_costanza.youtube_popout` under `HKEY_CURRENT_USER\Software\…`).

## How it works

The browser starts `popout-helper.exe` for the extension (native messaging), and that opens the app's named pipe. The app lets it in only with a secret from a file that only your user can read, and only for this extension. No network port is opened. The app registers the helper under `HKEY_CURRENT_USER` at every start, without administrator rights. A second copy of the helper keeps the browser's picture-in-picture window behind the gap in the app's window; it doesn't read what any window shows.

The mixer runs inside the YouTube page: `scripts/extension.mjs` adds `src/audio/mixer.js` to this version's copy of the extension. A page is only touched once something is mixed, and gets its plain sound back when the app closes.

Search and suggestions read YouTube's public pages without your account. While you type a search, the typed words go to YouTube.

## Development

Needs Node 22 or newer, and for the helper clang and binutils.

    npm ci
    npm test
    npm run test:e2e     # Linux: the app with a real browser on a hidden screen; needs Xephyr, metacity, wmctrl, python3
    npm run build        # the setup file and the portable program, into dist/
    npm run build:debug  # the program behind debug/Run from source.bat, into dist-debug/

`debug/` runs the source on Windows without Node or anything else installed; `debug/Debugging.txt` explains it. That needs a folder with `Run from source.bat`, `Debug program` (from `build:debug`) and `Source code` (this repository) side by side.

`native/helper.c` is the helper, `src/main` the app, `src/ui` its window, `../extension` the browser extension (shared with the Linux version) with a description of its messages.

This project was written with the help of AI: see [Made with AI](../README.md#made-with-ai).
