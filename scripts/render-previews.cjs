'use strict';

const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const root = join(__dirname, '..');

// The illustration belongs to the social card. Only the heading and brand come from the page.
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
      card.className = 'preview-card';
      const heading = document.querySelector('hgroup');
      const brand = document.createElement('div');
      brand.className = 'brand';
      brand.append(document.querySelector('.footer-copy img'), document.querySelector('[data-i18n="brand"]'));
      heading.prepend(brand);
      const paper = document.createElement('div');
      paper.className = 'paper';
      paper.innerHTML = `
        <svg viewBox="0 0 100 90">
          <g transform="rotate(-13 50 45)"><rect x="21" y="12" width="53" height="67" rx="6" class="back"/></g>
          <g transform="rotate(8 52 45)">
            <path class="sheet" d="M32 6h34l15 15v50a6 6 0 0 1-6 6H32a6 6 0 0 1-6-6V12a6 6 0 0 1 6-6Z"/>
            <path class="fold" d="M66 6v10a5 5 0 0 0 5 5h10Z"/>
          </g>
        </svg>`;
      paper.append(brand.querySelector('img').cloneNode());
      card.append(heading, paper);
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
