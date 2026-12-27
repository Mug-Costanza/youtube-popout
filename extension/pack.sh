#!/bin/bash
# Makes youtube-popout.crx, which Brave takes. Run it after every change of the extension, with a higher version in manifest.json. pack.sh KEY.pem: the private key that belongs to the "key" in the manifest; it must never be in this folder.
set -euo pipefail
key=$(realpath "$1"); cd "$(dirname "$0")"; at=$(mktemp -d "${XDG_CACHE_HOME:-$HOME/.cache}/pack-XXXXXX"); trap 'rm -rf "$at"' EXIT
mkdir "$at/youtube-popout"; cp manifest.json ./*.js ./*.png "$at/youtube-popout/"
HOME=$at brave-browser --user-data-dir="$at/profile" --pack-extension="$at/youtube-popout" --pack-extension-key="$key" --no-message-box >/dev/null 2>&1 || true
install -m 644 "$at/youtube-popout.crx" youtube-popout.crx; ls -l youtube-popout.crx
