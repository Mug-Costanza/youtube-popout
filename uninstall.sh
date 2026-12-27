#!/bin/bash
# Takes the pop-out away again, with its sound mixer, its rule in Firefox and its connection to other browsers. Your own sounds in ~/Music/Background sounds stay. --all: also forget its settings.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); share=$HOME/.local/share/music-overlay
python3 "$here/firefox/clean-picture.py" remove || true
"$here/browsers.sh" remove || true
systemctl --user disable --now video-mixer.service 2>/dev/null || true
rm -f "$HOME/.config/systemd/user/video-mixer.service" "$HOME/.config/pipewire/video-mixer.conf"; systemctl --user daemon-reload 2>/dev/null || true
rm -f "$HOME/.local/bin/music-overlay" "$HOME/.local/share/applications/music-overlay.desktop" "$HOME/.local/share/icons/music-overlay.svg"
rm -rf "$share/sounds" "$share/limiter.so" "$share/extension" "$share/popout-bridge" "$share/youtube-popout.crx"
if [ "${1:-}" = --all ]; then rm -rf "$share"; fi
echo "The pop-out is gone. If it is still open, close it with its ×. In Chrome and others where you loaded the extension yourself, remove it at chrome://extensions. Shortcuts you gave it are under Keyboard > Shortcuts > Custom."
