import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkVersion } from './check-version.mjs';

test('production takes exactly one patch, minor or major step and syncs both lock versions', () => {
  const lock = version => ({ version, packages: { '': { version } } });
  for (const v of ['1.1.10','1.2.0','2.0.0']) checkVersion('1.1.9', v, lock(v));
  for (const v of ['1.1.9','1.1.8','1.1.11','1.2.1','2.0.1','1.1.10-rc']) {
    assert.throws(() => checkVersion('1.1.9', v, lock(v)));
  }
  assert.throws(() => checkVersion('1.1.9','1.1.10',lock('1.1.9')));
});
