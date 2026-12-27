'use strict';

const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

function version(...files) {
  const hash = createHash('sha256');
  for (const file of files) hash.update(readFileSync(join(__dirname, '..', file)));
  return hash.digest('hex').slice(0, 12);
}

// client.js passes its query to worker.js and the worker's imports.
module.exports = function versionAssets(html) {
  const processor = ['assets/js/client.js', 'assets/js/worker.js', 'assets/js/pdf.js', 'vendor/pdf-lib.min.js'];
  const revision = version(...processor);
  return html.replace(/((?:src|href)=")(assets\/(?:js|css|img)\/[\w.-]+)(?:\?v=\w+)?"/g,
    (_, attr, file) => attr + file + '?v=' + (processor.includes(file) ? revision : version(file)) + '"');
};
