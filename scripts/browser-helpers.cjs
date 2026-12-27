'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { compileFunction } = require('node:vm');

const address = 'http://localhost:4173/';
const script = readFileSync(join(__dirname, '../vendor/pdf-lib.min.js'), 'utf8');
const { PDFDocument, PDFName } = compileFunction(script + '\nreturn PDFLib')();

async function fixture(pages = 2) {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < pages; i++) pdf.addPage().drawText('Page ' + (i + 1));
  return { name: 'test.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) };
}

async function ready(page) {
  await page.waitForSelector('html:not(.starting) #document-form[aria-busy=false]', { state: 'attached' });
}

async function download(page, selector = '#download') {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
  const name = await page.textContent('#filename');
  assert.equal(file.suggestedFilename().replace(/-[a-f0-9]{8}\.pdf$/, '.pdf'), name);
  assert.match(file.suggestedFilename(), /-[a-f0-9]{8}\.pdf$/);
  return readFileSync(await file.path());
}

module.exports = { address, PDFDocument, PDFName, fixture, ready, download };
