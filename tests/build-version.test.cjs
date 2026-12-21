const { test } = require('node:test')
const assert = require('node:assert/strict')
const { buildVersion } = require('../scripts/build-version.cjs')

test('manual version, release tag and default build version agree', () => {
  assert.equal(buildVersion('', '0.2.0'), '0.2.0')
  assert.equal(buildVersion('1.2.3'), '1.2.3')
  assert.equal(buildVersion('v1.2.3'), '1.2.3')
  for (const invalid of ['v1.0', 'v1.0.0-beta', '01.1.2', 'v1.0.65536', '../file', '0.1.2\nside=value'])
    assert.throws(() => buildVersion(invalid))
})
