#!/bin/bash
# Installs YouTube Pop-out for the user who runs it. Safe to run again: that updates it. In a terminal it asks there, otherwise in a window.
# --yes: don't ask, also not before installing missing packages
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd); name="YouTube Pop-out"; yes=; share=$HOME/.local/share/music-overlay/sounds; cd "$here"
for a in "$@"; do case $a in --yes) yes=1;; *) echo "Unknown option: $a"; exit 2;; esac; done
[ "$(id -u)" != 0 ] || { echo "Run this as yourself, without sudo."; exit 1; }
if [ -t 0 ] || [ -n "$yes" ] || [ -z "${DISPLAY:-}" ] || ! command -v zenity >/dev/null; then window=; else window=1; fi
tell() { if [ -n "$window" ]; then zenity --info --no-markup --width=420 --title="$name" --text="$1" 2>/dev/null || true; else echo "$1"; fi; }
fail() { if [ -n "$window" ]; then zenity --error --no-markup --width=420 --title="$name" --text="$1" 2>/dev/null || true; else echo "$1" >&2; fi; exit 1; }
ask() { [ -z "$yes" ] || return 0; if [ -n "$window" ]; then zenity --question --no-markup --width=420 --title="$name" --text="$1" 2>/dev/null; else [ -t 0 ] || return 1; read -rp "$1 [Y/n] " a; [[ ! $a =~ ^[Nn] ]]; fi; }
trap 'fail "$name could not be installed (line $LINENO). Run ./install.sh in a terminal to see why."' ERR

# --- what it needs
if ! command -v dpkg-query >/dev/null; then echo "Not a Debian, Ubuntu or Mint system: please see to it yourself that you have the equivalent of: python3 python3-gi python3-gi-cairo gir1.2-gtk-3.0 wmctrl x11-utils pulseaudio-utils pipewire-bin g++ libpulse-dev libsndfile1"
else
    missing=()
    for p in python3 python3-gi python3-gi-cairo gir1.2-gtk-3.0 wmctrl x11-utils pulseaudio-utils pipewire-bin g++ libpulse-dev libsndfile1; do dpkg-query -W -f '${Status}' "$p" 2>/dev/null | grep -q 'ok installed' || missing+=("$p"); done
    if [ ${#missing[@]} -gt 0 ]; then
        ask "$name needs these packages from your system's own software source: ${missing[*]}. Install them now? It asks for your password." || fail "Nothing was installed. $name needs: sudo apt install ${missing[*]}"
        if [ -n "$window" ]; then pkexec apt-get install -y "${missing[@]}"; else sudo apt-get install -y "${missing[@]}"; fi || fail "The packages could not be installed. Try: sudo apt update && sudo apt install ${missing[*]}"
    fi
fi
command -v firefox >/dev/null || tell "Firefox isn't installed. $name controls the video that plays in Firefox, so install that too."

# --- the program
mkdir -p ~/.local/bin ~/.local/share/{applications,icons} "$share" ~/.config/pipewire ~/.config/systemd/user
g++ -O2 -o "$share/ambience-player.new" sounds/ambience-player.cpp -lpulse-simple -lpulse -l:libsndfile.so.1 && mv "$share/ambience-player.new" "$share/ambience-player"
g++ -std=c++17 -O2 -shared -fPIC -fvisibility=hidden -o "$share/../limiter.so.new" mixer/limiter.cpp && mv "$share/../limiter.so.new" "$share/../limiter.so"
cp sounds/ambience.py sounds/reverb.wav sounds/CREDITS.txt "$share/"
[ ! -d sounds/library ] || cp -r sounds/library "$share/"
install -m 755 bin/music-overlay ~/.local/bin/music-overlay
sed "s#@HOME@#$HOME#g" mixer/video-mixer.conf.in > ~/.config/pipewire/video-mixer.conf
cp mixer/video-mixer.service ~/.config/systemd/user/
[ -n "${NO_SERVICE:-}" ] || { systemctl --user daemon-reload; systemctl --user enable --now video-mixer.service; }
python3 firefox/clean-picture.py
install -m 644 icons/music-overlay.svg ~/.local/share/icons/music-overlay.svg
printf '[Desktop Entry]\nType=Application\nName=YouTube Pop-out\nComment=A small player that floats over everything; open it again to hide or show it\nExec="%s"\nIcon=%s\nCategories=AudioVideo;Player;\nKeywords=youtube;music;video;pip;\n' "$HOME/.local/bin/music-overlay" "$HOME/.local/share/icons/music-overlay.svg" > ~/.local/share/applications/music-overlay.desktop
again=; ! pgrep -u "$(id -u)" -f 'python3 .*/music-overlay$' >/dev/null || again=" The one that is open now is still the old one: close it with its ×, then open it again."
tell "$name is installed. Open YouTube Pop-out from the menu, or run: music-overlay. Close Firefox and open it again once, so that its own buttons stay off the picture.$again"
