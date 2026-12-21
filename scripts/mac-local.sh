#!/bin/bash
# Build a locally signed app using the same architecture as the installed Electron.
set -euo pipefail
cd "$(dirname "$0")/.."
version=$(node -p "require('./package.json').version")
arch=$(node -p 'process.arch')
app="release/TVBox-$version-mac-$arch/TVBox Desktop.app"
dest="$app/Contents"
resources="$dest/Resources"
info="$dest/Info.plist"
stage=$(mktemp -d "$PWD/.tmp/mac-stage.XXXXXX")
trap 'rm -rf "$stage"' EXIT
node --input-type=module - "$stage" <<'JS'
import fs from 'node:fs'
import {build} from 'esbuild'
const stage=process.argv[2]
const {name,main,version,productName}=JSON.parse(fs.readFileSync('package.json'))
fs.writeFileSync(stage+'/package.json',JSON.stringify({name,main,version,productName}))
await build({entryPoints:[main],platform:'node',format:'cjs',bundle:true,target:'node22',external:['electron'],outfile:stage+'/'+main})
fs.copyFileSync('desktop/preload.cjs',stage+'/desktop/preload.cjs')
fs.cpSync('dist',stage+'/dist',{recursive:true})
JS
mkdir -p "$(dirname "$app")"
ditto node_modules/electron/dist/Electron.app "$app"
rm -f "$resources/default_app.asar"
node_modules/.bin/asar pack "$stage" "$resources/app.asar"
mkdir -p "$dest/config"
cp config/{presets,featured}.json "$dest/config/"
cp node_modules/electron/dist/{LICENSE,LICENSES.chromium.html} "$resources/"
cp "release/TVBox-$version-win-x64/THIRD-PARTY.txt" "$resources/"
hash=$(node --input-type=module - "$resources/app.asar" <<'JS'
import {getRawHeader} from '@electron/asar'
import {createHash} from 'node:crypto'
console.log(createHash('sha256').update(getRawHeader(process.argv[2]).headerString).digest('hex'))
JS
)
plutil -replace ElectronAsarIntegrity -json "{\"Resources/app.asar\":{\"algorithm\":\"SHA256\",\"hash\":\"$hash\"}}" "$info"
plutil -replace CFBundleIdentifier -string local.pcbox.desktop "$info"
plutil -replace CFBundleDisplayName -string 'TVBox Desktop' "$info"
plutil -replace CFBundleName -string 'TVBox Desktop' "$info"
plutil -replace CFBundleVersion -string "$version" "$info"
plutil -replace CFBundleShortVersionString -string "$version" "$info"
plutil -replace LSApplicationCategoryType -string public.app-category.video "$info"
mkdir "$stage/app.iconset"
for size in 16 32 128 256 512; do
  sips -z "$size" "$size" public/icon.png --out "$stage/app.iconset/icon_${size}x${size}.png" >/dev/null
  sips -z "$((size*2))" "$((size*2))" public/icon.png --out "$stage/app.iconset/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$stage/app.iconset" -o "$resources/electron.icns"
codesign --force --deep -s - "$app"
codesign --verify --deep --strict "$app"
ditto -c -k --keepParent "$app" "release/TVBox-$version-mac-$arch.zip"
