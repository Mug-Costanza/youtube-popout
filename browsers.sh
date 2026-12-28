#!/bin/bash
# Lets the pop-out's extension in Chrome, Brave, Edge, Chromium, Vivaldi and Opera talk to the pop-out. install.sh and uninstall.sh run this.
# "browsers.sh brave" also adds the extension to Brave, which takes it from a file in your own settings; the others only take it by hand (see README). "browsers.sh remove" takes everything back.
set -euo pipefail
host=io.github.mug_costanza.youtube_popout; id=kadcljgfjeimknhkfnlkiogfjoeidcgi; share=$HOME/.local/share/music-overlay; config=${XDG_CONFIG_HOME:-$HOME/.config}; brave="$config/BraveSoftware/Brave-Browser/External Extensions"
for b in google-chrome:google-chrome-stable google-chrome-beta google-chrome-unstable BraveSoftware/Brave-Browser:brave-browser BraveSoftware/Brave-Browser-Beta:brave-browser-beta BraveSoftware/Brave-Browser-Nightly:brave-browser-nightly microsoft-edge microsoft-edge-beta chromium vivaldi opera; do
    run=${b#*:}; b=${b%:*}; at=$config/$b/NativeMessagingHosts
    if [ "${1:-add}" = remove ]; then rm -f "$at/$host.json"; [ ! -d "$at" ] || rmdir --ignore-fail-on-non-empty "$at"; continue; fi
    [ -d "$config/$b" ] || command -v "$run" >/dev/null || continue
    mkdir -p "$at"
    printf '{\n  "name": "%s",\n  "description": "YouTube Pop-out",\n  "path": "%s",\n  "type": "stdio",\n  "allowed_origins": ["chrome-extension://%s/"]\n}\n' "$host" "$share/popout-bridge" "$id" > "$at/$host.json"
done
if [ "${1:-}" = remove ]; then rm -f "$brave/$id.json"; [ ! -d "$brave" ] || rmdir --ignore-fail-on-non-empty "$brave"; fi
if [ "${1:-}" = brave ]; then mkdir -p "$brave"; printf '{ "external_crx": "%s", "external_version": "%s" }\n' "$share/youtube-popout.crx" "$(sed -n 's/.*"version": "\(.*\)".*/\1/p' "$share/extension/manifest.json")" > "$brave/$id.json"; fi
