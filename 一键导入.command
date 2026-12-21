#!/bin/bash
set -e
cd "$(dirname "$0")"
electron="$PWD/node_modules/electron/dist/Electron.app/Contents/MacOS/Electron"
if [[ ! -x "$electron" || ! -f dist/index.html ]]; then
  if ! command -v npm >/dev/null && [[ -s "$HOME/.nvm/nvm.sh" ]]; then
    . "$HOME/.nvm/nvm.sh"
  fi
  if ! command -v npm >/dev/null; then
    echo '请先安装 Node.js 24。'
    exit 1
  fi
  if [[ ! -x "$electron" ]]; then npm ci; node node_modules/electron/install.js; fi
  npm run build
fi
exec "$electron" "$PWD" --import-sources
