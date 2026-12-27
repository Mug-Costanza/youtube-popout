#!/bin/bash
# Installs the pop-out for the user who runs it. Run it again to update. Nothing here needs sudo.
set -e
cd "$(dirname "$0")"; share="$HOME/.local/share/music-overlay/sounds"
missing=""
for p in pactl pipewire g++ python3; do command -v "$p" >/dev/null || missing="$missing $p"; done
python3 -c 'import gi, cairo; gi.require_version("Gtk", "3.0"); from gi.repository import Gtk' 2>/dev/null || missing="$missing python3-gi"
[ -n "$missing" ] && { echo "Missing:$missing"; echo "On Mint or Ubuntu: sudo apt install python3-gi python3-gi-cairo gir1.2-gtk-3.0 pulseaudio-utils g++ libpulse-dev libsndfile1"; exit 1; }
mkdir -p ~/.local/bin "$share" ~/.config/pipewire ~/.config/systemd/user
g++ -O2 -o "$share/ambience-player.new" sounds/ambience-player.cpp -lpulse-simple -lpulse -l:libsndfile.so.1 && mv "$share/ambience-player.new" "$share/ambience-player"
g++ -std=c++17 -O2 -shared -fPIC -fvisibility=hidden -o "$share/../limiter.so.new" mixer/limiter.cpp && mv "$share/../limiter.so.new" "$share/../limiter.so"
cp sounds/ambience.py sounds/reverb.wav sounds/CREDITS.txt "$share/"
[ -d sounds/library ] && cp -r sounds/library "$share/"
install -m 755 bin/music-overlay ~/.local/bin/music-overlay
sed "s#@HOME@#$HOME#g" mixer/video-mixer.conf.in > ~/.config/pipewire/video-mixer.conf
cp mixer/video-mixer.service ~/.config/systemd/user/
[ -n "$NO_SERVICE" ] || { systemctl --user daemon-reload; systemctl --user enable --now video-mixer.service; }
python3 firefox/clean-picture.py
echo "Installed. Start it with: music-overlay (run it again to hide or show it)"
