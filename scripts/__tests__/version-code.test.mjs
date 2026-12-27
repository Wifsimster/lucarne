import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const { versionCodeOf } = createRequire(import.meta.url)('../../apps/expo/plugins/withVersionCode.js');

test('le code de version Android croît avec la version', () => {
  const versions = ['1.3.0', '1.3.1', '1.4.0', '1.10.0', '2.0.0'];
  const codes = versions.map(versionCodeOf);
  assert.deepEqual(
    codes,
    [...codes].sort((a, b) => a - b),
  );
  assert.equal(new Set(codes).size, versions.length);
  assert.equal(codes[0], 1003000);
});
