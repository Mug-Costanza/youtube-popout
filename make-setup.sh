#!/bin/bash
# Makes dist/YouTubePopout-Setup: one file with everything in it, to open with a double-click on another PC.
set -euo pipefail
cd "$(dirname "$0")"; mkdir -p dist; out=dist/YouTubePopout-Setup
cat > "$out.new" <<'END'
#!/bin/bash
# YouTube Pop-out, setup. Open it with a double-click, or run it in a terminal. Options go to install.sh; "--unpack folder" only unpacks.
set -euo pipefail
skip=$(awk '/^__FILES__$/ { print NR + 1; exit }' "$0")
if [ "${1:-}" = --unpack ]; then mkdir -p "$2"; tail -n +"$skip" "$0" | tar xz -C "$2"; echo "Unpacked to $2"; exit; fi
at=$(mktemp -d "${XDG_CACHE_HOME:-$HOME/.cache}/setup-XXXXXX" 2>/dev/null || mktemp -d); trap 'rm -rf "$at"' EXIT
tail -n +"$skip" "$0" | tar xz -C "$at"; "$at/install.sh" "$@"
exit
__FILES__
END
tar cz --owner=0 --group=0 --exclude=__pycache__ --exclude=ambience-player bin browsers.sh extension firefox icons mixer sounds install.sh uninstall.sh README.md >> "$out.new"
chmod 755 "$out.new"; mv "$out.new" "$out"; (cd dist && sha256sum YouTubePopout-Setup > YouTubePopout-Setup.sha256); ls -lh "$out"
