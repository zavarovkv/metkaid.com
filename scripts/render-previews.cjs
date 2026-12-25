'use strict';

const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const root = join(__dirname, '..');

// Render only the public heading, logo and illustration from a static page.
async function renderPreview(browser, filename) {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 630 },
    colorScheme: 'light',
    javaScriptEnabled: false,
  });
  try {
    await page.goto(pathToFileURL(join(root, filename)).href);
    const lang = await page.evaluate(css => {
      const style = document.createElement('style');
      style.textContent = css;
      document.head.append(style);
      const card = document.createElement('div');
      card.className = 'upload';
      const heading = document.querySelector('hgroup');
      heading.prepend(document.querySelector('.brand'));
      card.append(heading, document.querySelector('.paper'));
      document.body.replaceChildren(card);
      return document.documentElement.lang;
    }, readFileSync(join(__dirname, 'preview.css'), 'utf8'));
    await page.screenshot({ path: join(root, 'assets/img/share-' + lang + '.png'), timeout: 5000 });
  } finally {
    await page.close();
  }
}

async function run() {
  const browser = await chromium.launch();
  try {
    await renderPreview(browser, 'index.html');
    await renderPreview(browser, 'ru/index.html');
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
