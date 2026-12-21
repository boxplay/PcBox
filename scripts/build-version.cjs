const fs = require('node:fs')

function buildVersion(requested, fallback) {
  const version = requested ? requested.replace(/^v/, '') : fallback
  if (
    !/^(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})\.(0|[1-9]\d{0,4})$/.test(version) ||
    version.split('.').some((n) => Number(n) > 65535)
  )
    throw Error('请使用 x.y.z 格式，每段为 0 至 65535 的整数')
  return version
}

if (require.main === module) {
  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8'))
  const version = buildVersion(process.env.REQUESTED_VERSION, pkg.version)
  // Only modify the runner checkout. The tag and downloaded binaries share this version.
  fs.writeFileSync('package.json', JSON.stringify({ ...pkg, version }, null, 2) + '\n')
  fs.appendFileSync(process.env.GITHUB_OUTPUT, 'version=' + version + '\n')
}
module.exports = { buildVersion }
