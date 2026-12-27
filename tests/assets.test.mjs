import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import versionAssets from '../scripts/versions.cjs';

function read(path) {
  return readFileSync(new URL('../' + path, import.meta.url));
}

for (const name of ['beauty-css', 'pdf-lib', 'inter']) {
  test(name + ' matches its local manifest', () => {
    const { file, sha256 } = JSON.parse(read('vendor/' + name + '.json'));
    const checksums = file ? { [file]: sha256 } : sha256;
    for (const [path, checksum] of Object.entries(checksums)) {
      assert.equal(createHash('sha256').update(read(path)).digest('hex'), checksum, path);
    }
    assert.ok(read('vendor/' + name + '.LICENSE').length);
  });
}

test('asset versions are current in the source page', () => {
  const html = read('index.html').toString();
  assert.equal(versionAssets(html), html, 'Run node scripts/render-ru.cjs');
});
