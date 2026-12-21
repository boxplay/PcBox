import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { once } from 'node:events'
import { downloadArtifact } from '@electron/get'
import { createPackage, listPackage } from '@electron/asar'
import { build } from 'esbuild'
import { NtExecutable, NtExecutableResource, Resource, Data } from 'resedit'
import yazl from 'yazl'
const json = (f) => JSON.parse(fs.readFileSync(f, 'utf8'))
const pkg = json('package.json')
const version = json('node_modules/electron/package.json').version
const name = 'TVBox-' + pkg.version + '-win-x64'
const root = path.resolve('release', name),
  app = path.resolve('.tmp', 'staging')
const runtime = 'electron-v' + version + '-win32-x64.zip'
const cached = path.resolve('.tmp', runtime)
const zip = fs.existsSync(cached)
  ? cached
  : await downloadArtifact({ artifactName: 'electron', version, platform: 'win32', arch: 'x64' })
const digest = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex')
if (digest(zip) !== json('node_modules/electron/checksums.json')[runtime])
  throw Error('Runtime checksum mismatch')
for (const folder of [root, app]) {
  fs.rmSync(folder, { recursive: true, force: true })
  fs.mkdirSync(folder, { recursive: true })
}
if (process.platform === 'linux') execFileSync('unzip', ['-q', zip, '-d', root])
else execFileSync('tar', ['-xf', zip, '-C', root])
const original = path.join(root, 'electron.exe')
const exe = NtExecutable.from(fs.readFileSync(original), { ignoreCert: true })
const resources = NtExecutableResource.from(exe)
const icon = Resource.IconGroupEntry.fromEntries(resources.entries)[0]
Resource.IconGroupEntry.replaceIconsForResource(resources.entries, icon.id, icon.lang, [
  new Data.RawIconItem(fs.readFileSync('public/icon.png'), 256, 256, 32),
])
const info = Resource.VersionInfo.fromEntries(resources.entries)[0]
info.setFileVersion(pkg.version, 1033)
info.setProductVersion(pkg.version, 1033)
info.setStringValues(
  { lang: 1033, codepage: 1200 },
  {
    ProductName: pkg.productName,
    CompanyName: '',
    FileDescription: pkg.productName,
    OriginalFilename: 'TVBox.exe',
    InternalName: 'TVBox',
  },
)
info.outputToResourceEntries(resources.entries)
resources.outputResource(exe)
fs.writeFileSync(path.join(root, 'TVBox.exe'), Buffer.from(exe.generate()))
fs.unlinkSync(original)
fs.rmSync(path.join(root, 'resources/default_app.asar'), { force: true })
const { productName, main } = pkg
fs.writeFileSync(
  path.join(app, 'package.json'),
  JSON.stringify({ name: pkg.name, productName, main, version: pkg.version }),
)
fs.cpSync('dist', path.join(app, 'dist'), { recursive: true })
await build({
  entryPoints: [main],
  platform: 'node',
  format: 'cjs',
  bundle: true,
  target: 'node22',
  external: ['electron'],
  outfile: path.join(app, main),
})
fs.copyFileSync('desktop/preload.cjs', path.join(app, 'desktop/preload.cjs'))
const asar = path.join(root, 'resources/app.asar')
await createPackage(app, asar)
const files = listPackage(asar).map((f) => f.replaceAll('\\', '/'))
for (const f of [main, 'desktop/preload.cjs', 'dist/index.html', 'dist/dusk.mp4'])
  if (!files.includes('/' + f)) throw Error('Missing ' + f)
let notices = ''
for (const [dir, v] of Object.entries(json('package-lock.json').packages)) {
  if (!dir || v.dev) continue
  const file = fs.readdirSync(dir).find((f) => /^license/i.test(f))
  notices +=
    dir.slice(13) +
    ' ' +
    v.version +
    ' (' +
    v.license +
    ')\n' +
    (file ? fs.readFileSync(path.join(dir, file), 'utf8') : json(dir + '/package.json').author) +
    '\n\n'
}
fs.writeFileSync(path.join(root, 'THIRD-PARTY.txt'), notices)
fs.copyFileSync('使用说明.txt', path.join(root, '使用说明.txt'))
fs.copyFileSync('examples/Apple-HLS.json', path.join(root, 'Apple-HLS.json'))
fs.cpSync('config', path.join(root, 'config'), {
  recursive: true,
  filter: (src) => ['config', 'featured.json', 'presets.json'].includes(path.basename(src)),
})
fs.writeFileSync(
  path.join(root, '一键导入.cmd'),
  fs.readFileSync('一键导入.cmd', 'utf8').replace(/\r?\n/g, '\r\n'),
)
const archive = new yazl.ZipFile()
const out = fs.createWriteStream(root + '.zip')
archive.outputStream.pipe(out)
for (const file of fs.readdirSync(root, { recursive: true })) {
  const source = path.join(root, file)
  if (fs.statSync(source).isFile()) archive.addFile(source, name + '/' + file.replaceAll('\\', '/'))
}
archive.end()
await once(out, 'close')
const sum = digest(root + '.zip') + '  ' + name + '.zip\n'
fs.writeFileSync(root + '.zip.sha256', sum)
console.log(sum)
