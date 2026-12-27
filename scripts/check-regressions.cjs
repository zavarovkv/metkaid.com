'use strict';

const assert = require('node:assert/strict');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');
const { address, PDFDocument, PDFName, fixture, ready, download } = require('./browser-helpers.cjs');
const { chromium, webkit, firefox } = require('playwright');

async function open(context) {
  const page = await context.newPage();
  await page.goto(address);
  await ready(page);
  return page;
}

async function saveCopy(page, text) {
  await page.fill('#mark', text);
  return download(page, '#action');
}

async function select(page, file) {
  await page.setInputFiles('#file', file);
  await ready(page);
}

async function checkHeadings(browser) {
  const context = await browser.newContext({ viewport: { width: 375, height: 640 }, reducedMotion: 'reduce' });
  context.setDefaultTimeout(5000);
  const page = await open(context);
  const title = page.locator('h1 .heading-scroll');
  const help = page.locator('#help-title .heading-scroll');
  await title.click();
  await page.waitForURL(address + '#pdf-marks');
  assert.ok(Math.abs((await page.locator('h1').boundingBox()).y - 24) <= 1);
  const count = await page.evaluate(() => history.length);
  await title.press('Space');
  assert.equal(await page.evaluate(() => history.length), count);
  await help.press('Enter');
  await page.waitForURL(address + '#help');
  // The last section can be shorter than the viewport.
  const helpOffset = await page.locator('#help-title').evaluate(heading => {
    const top = heading.getBoundingClientRect().top + scrollY;
    const maxScroll = document.documentElement.scrollHeight - innerHeight;
    return scrollY - Math.min(top - 24, maxScroll);
  });
  assert.ok(Math.abs(helpOffset) <= 1);
  for (const id of ['original', 'create', 'check']) {
    await page.keyboard.press('Alt+ArrowDown');
    await page.waitForURL(address + '#' + id);
    assert.equal(await page.evaluate(() => document.activeElement.hash), '#' + id);
    assert.equal(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'none');
  }
  await page.keyboard.press('Alt+ArrowUp');
  await page.waitForURL(address + '#create');
  await page.click('#language');
  await page.waitForURL(address + 'ru/#create');
  assert.equal(await help.innerText(), 'Как это работает');
  assert.equal(await help.getAttribute('href'), '#help');
  await select(page, await fixture(1));
  await page.fill('#mark', 'private@example.org');
  await page.keyboard.press('Alt+ArrowDown');
  assert.equal(await page.evaluate(() => location.href), address + 'ru/#create');
  await page.click('#check .heading-scroll');
  await page.waitForURL(address + 'ru/#check');
  await page.reload();
  await ready(page);
  assert.equal(await page.inputValue('#mark'), 'private@example.org');
  assert.ok(await page.locator('#check').evaluate(heading => heading.getBoundingClientRect().top < innerHeight));
  await context.close();
}

async function checkLocalFile(browser) {
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  const workers = [];
  page.on('worker', worker => workers.push(worker.url()));
  await page.goto(pathToFileURL(join(__dirname, '../index.html')).href);
  await ready(page);
  const input = await fixture(1);
  await select(page, input);
  const buffer = await saveCopy(page, 'order-42');
  await page.click('#remove');
  await select(page, { ...input, buffer });
  await page.waitForSelector('#result');
  assert.equal(await page.textContent('#mark-text'), 'order-42');
  assert.equal(workers.length, 3);
  for (const url of workers) assert.match(url, /^blob:/);
  await page.close();
}

async function checkLanguages(browser) {
  const page = await browser.newPage();
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.url());
  });
  const response = await page.goto(address + 'ru?from=test#help');
  await ready(page);
  assert.equal(page.url(), address + 'ru/?from=test#help');
  assert.match(await response.text(), /<html lang="ru">/);
  assert.equal(await page.textContent('h1'), 'Невидимый водяной знак в PDF');
  assert.equal(await page.getAttribute('#language', 'href'), '/?from=test#help');
  assert.equal(await page.getAttribute('#language', 'hreflang'), 'en');
  await select(page, await fixture(1));
  await page.fill('#mark', 'Заказ 42');
  await page.click('#language');
  await page.waitForURL(address + '?from=test#help');
  assert.equal(await page.textContent('h1'), 'Invisible PDF watermark');
  assert.equal(await page.title(), 'Add or Check an Invisible PDF Watermark | Metka');
  await page.goBack();
  await page.waitForSelector('html[lang=ru]', { state: 'attached' });
  assert.equal(await page.inputValue('#mark'), 'Заказ 42');
  const bytes = await saveCopy(page, 'Заказ 42');
  await page.goForward();
  await page.waitForSelector('html[lang=en]', { state: 'attached' });
  assert.equal(await page.textContent('#mark-text'), 'Заказ 42');
  await page.reload();
  await ready(page);
  assert.equal(await page.getAttribute('html', 'lang'), 'en');
  await page.click('#language');
  await page.waitForURL(address + 'ru/?from=test#help');
  assert.deepEqual(await download(page), bytes);
  assert.deepEqual(errors, []);
  await page.close();
}

async function checkPageChanges(browser) {
  const context = await browser.newContext({ viewport: { width: 375, height: 740 } });
  context.setDefaultTimeout(8000);
  const page = await open(context);
  const input = await fixture(3);
  await select(page, input);
  const copy = await PDFDocument.load(await saveCopy(page, 'order-42'));
  const subset = await PDFDocument.create();
  for (const index of [2, 0]) {
    const embedded = await subset.embedPage(copy.getPage(index));
    subset.addPage().drawPage(embedded);
  }
  const changed = { ...input, buffer: Buffer.from(await subset.save()) };
  await page.click('#remove');
  await select(page, changed);
  await page.waitForSelector('#result');
  assert.equal(await page.textContent('#mark-text'), 'order-42');
  assert.match(await page.textContent('#detail'), /2 of 3.*out of order/);
  await page.click('#language');
  await page.reload();
  await ready(page);
  assert.equal(await page.textContent('#mark-text'), 'order-42');
  assert.match(await page.textContent('#detail'), /2 из 3.*Порядок страниц изменён/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  assert.equal(await page.isVisible('#editor'), false);
  assert.equal(await page.isVisible('#action'), false);
  assert.equal(await page.isVisible('#result-check'), false);
  assert.equal(await page.isVisible('#remove'), true);
  assert.equal(await page.isVisible('#download'), false);
  await context.close();
}

async function checkReadOnlyResults(browser) {
  const page = await browser.newPage();
  page.setDefaultTimeout(7000);
  await page.goto(address);
  await ready(page);
  const source = await fixture(2);
  const signed = await PDFDocument.load(source.buffer);
  signed.catalog.set(PDFName.of('Perms'), signed.context.obj({}));
  await select(page, { ...source, buffer: Buffer.from(await signed.save()) });
  assert.equal(await page.innerText('#outcome'), 'No mark found');
  assert.match(await page.innerText('#detail'), /signature fields/);
  assert.equal(await page.isVisible('#mark'), false);
  await page.click('#remove');

  const mixed = await PDFDocument.create();
  for (const code of ['alpha', 'beta']) {
    await select(page, source);
    const copy = await PDFDocument.load(await saveCopy(page, code));
    const [first] = await mixed.copyPages(copy, [0]);
    mixed.addPage(first);
    await page.click('#remove');
  }
  await select(page, { ...source, buffer: Buffer.from(await mixed.save()) });
  assert.equal(await page.innerText('#outcome'), 'Conflicting marks');
  assert.equal(await page.textContent('#mark-text'), '');
  for (const selector of ['#mark', '#copy', '#action', '#download', '#result-check']) {
    assert.equal(await page.isVisible(selector), false);
  }
  await page.close();
}

async function checkTabs(browser) {
  const context = await browser.newContext();
  context.setDefaultTimeout(8000);
  const first = await open(context);
  const second = await open(context);
  const a = await fixture(1);
  const b = await fixture(2);
  await select(first, a);
  const bytes = await saveCopy(first, 'alpha');
  await select(second, b);
  await second.reload();
  await ready(second);
  assert.equal(await second.textContent('#filename'), b.name);
  assert.equal(await second.isVisible('#result'), false);
  assert.equal(await second.isVisible('#download'), false);
  const next = await saveCopy(second, 'beta');
  assert.equal((await PDFDocument.load(next)).getPageCount(), 2);

  // The stale tab cannot overwrite the more recent result.
  await first.click('#remove');
  await first.waitForSelector('#storage-error');
  assert.equal(await first.textContent('#mark-text'), 'beta');
  await second.click('#remove');
  await first.waitForSelector('#empty');
  assert.equal(await first.isVisible('#download'), false);
  assert.equal(await first.textContent('#mark-text'), '');
  await first.reload();
  await ready(first);

  // Reverse the order with a detected mark instead of a generated copy.
  await select(first, { ...a, buffer: bytes });
  await first.waitForSelector('#result');
  assert.equal(await first.textContent('#mark-text'), 'alpha');
  await select(second, b);
  await second.reload();
  await ready(second);
  assert.equal(await second.isVisible('#result'), false);
  assert.equal(await second.textContent('#filename'), b.name);
  await context.close();
}

async function checkForm(browser) {
  const context = await browser.newContext({ viewport: { width: 320, height: 740 } });
  context.setDefaultTimeout(7000);
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', { value: {
      writeText: async value => { window.copiedText = value; },
    } });
    window.reads = [];
    const get = IDBObjectStore.prototype.get;
    IDBObjectStore.prototype.get = function (key) {
      window.reads.push(key);
      return get.call(this, key);
    };
  });

  const page = await open(context);
  const source = await fixture(1);
  await select(page, { ...source, buffer: Buffer.from('not a PDF') });
  assert.equal(await page.textContent('#error'), 'Choose a PDF file.');
  assert.equal(await page.getAttribute('#file', 'aria-describedby'), 'hint error');
  await page.reload();
  await ready(page);
  assert.equal(await page.isVisible('#empty'), true);

  const longName = 'Monthly report '.repeat(11) + 'version-2026.pdf';
  await select(page, { ...source, name: longName });
  assert.equal(await page.isVisible('#result-check'), false);
  assert.equal(await page.getAttribute('#file', 'aria-describedby'), 'hint');
  assert.match(await page.innerText('#name-toggle'), /2026\.pdf$/);
  await page.locator('#name-toggle').press('Enter');
  assert.equal(await page.isVisible('#filename'), true);
  assert.equal(await page.innerText('#filename'), longName);
  await page.click('#name-toggle');
  assert.equal(await page.getAttribute('#name-toggle', 'aria-expanded'), 'false');

  for (const suffix of ['A', 'B']) {
    const value = 'x'.repeat(254) + suffix;
    await page.fill('#mark', value);
    await page.click('#action');
    assert.equal(await page.inputValue('#mark'), value);
    assert.equal(await page.textContent('#mark-count'), '255 / 254');
    assert.equal(await page.getAttribute('#mark', 'aria-describedby'), 'file-status mark-hint mark-error');
    assert.equal(await page.isVisible('#result'), false);
  }
  await page.fill('#mark', '\u200b');
  await page.click('#action');
  assert.match(await page.textContent('#mark-error'), /visible character/);

  const text = 'reader+42@example.org';
  const original = await saveCopy(page, text);
  assert.equal(await page.getAttribute('#mark', 'aria-describedby'), 'file-status mark-hint');
  const box = await page.locator('#download').boundingBox();
  await page.click('#copy');
  assert.equal(await page.evaluate(() => window.copiedText), text);
  assert.equal(await page.getAttribute('#copy', 'aria-label'), 'Copied');
  assert.deepEqual(await page.locator('#download').boundingBox(), box);
  await page.waitForSelector('#copy:not(.copied)');
  assert.equal(await page.getAttribute('#copy', 'aria-label'), 'Copy mark');
  await page.reload();
  await ready(page);
  assert.deepEqual(await page.evaluate(() => window.reads), ['state']);
  assert.deepEqual(await download(page), original);
  assert.deepEqual(await page.evaluate(() => window.reads), ['state', 'copy']);

  await page.click('#language');
  // Measure the visible heading without restoring the footer's scroll offset.
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  let release;
  const wait = new Promise(resolve => { release = resolve; });
  await page.route('**/assets/js/app.js*', async route => {
    await wait;
    await route.continue();
  });
  await page.reload({ waitUntil: 'commit' });
  await page.waitForSelector('html.starting h1');
  // Keep the application script pending past the former 250 ms loading message.
  await page.waitForTimeout(400);
  assert.equal(await page.locator('#startup').count(), 0);
  assert.equal(await page.isVisible('footer'), false);
  assert.equal(await page.isVisible('hgroup p'), true);
  assert.equal(await page.isVisible('#help'), false);
  assert.equal(await page.isVisible('#empty'), false);
  const heading = await page.locator('h1').boundingBox();
  const intro = await page.textContent('hgroup p');
  release();
  await ready(page);
  assert.deepEqual(await page.locator('h1').boundingBox(), heading);
  assert.equal(await page.isVisible('footer'), true);
  assert.equal(await page.isVisible('#help'), true);
  assert.equal(await page.locator('#startup').count(), 0);
  assert.equal(await page.textContent('hgroup p'), intro);
  assert.equal(await page.textContent('#mark-text'), text);
  await page.unroute('**/assets/js/app.js*');
  await page.click('#remove');
  await select(page, { ...source, buffer: Buffer.from('%PDF-1.7\nbroken\n%%EOF') });
  assert.equal(await page.isVisible('#action'), false);
  await page.waitForSelector('#error');
  const message = await page.textContent('#error');
  await page.reload();
  await ready(page);
  assert.equal(await page.textContent('#error'), message);
  assert.equal(await page.isVisible('#result-check'), false);
  await context.close();
}

async function checkAnalytics(browser) {
  const origin = 'https://metkaid.com';
  const google = 'https://www.googletagmanager.com/gtag/js?id=G-4P8GFQF8BL';
  const yandex = 'https://mc.yandex.ru/metrika/tag.js?id=115678846';
  const page = await browser.newPage();
  page.setDefaultTimeout(7000);
  const requests = [];

  // Run the production loader against local files. Inspect the actual queues offline.
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) {
      const path = url.pathname.endsWith('/') ? url.pathname + 'index.html' : url.pathname;
      return route.fulfill({ path: join(__dirname, '..', path) });
    }
    requests.push(url.href);
    return route.fulfill({ contentType: 'text/javascript', body: '' });
  });

  async function goals(...names) {
    const calls = await page.evaluate(() => ({
      ga: window.dataLayer.filter(item => item[0] === 'event').map(item => [...item]),
      ym: window.ym.a.filter(item => item[1] === 'reachGoal').map(item => [...item]),
    }));
    assert.deepEqual(calls.ga, names.map(name => ['event', name]));
    assert.deepEqual(calls.ym, names.filter(name => name !== created).map(name => [115678846, 'reachGoal', name]));
  }

  const created = 'pdf_mark_success';
  const download = 'marked_file_download_success';
  const check = 'pdf_check_success';
  await page.goto(origin + '/ru/');
  await ready(page);
  assert.deepEqual(requests.sort(), [google, yandex].sort());
  assert.deepEqual(await page.evaluate(() => [...window.dataLayer[1]]), ['config', 'G-4P8GFQF8BL']);
  const init = await page.evaluate(() => [...window.ym.a[0]]);
  assert.deepEqual(init.slice(0, 2), [115678846, 'init']);
  assert.equal(init[2].webvisor, false);

  await page.press('#sample', 'Enter');
  await page.waitForSelector('#result-check');
  assert.equal(await page.innerText('#mark-text'), 'READER-42');
  assert.equal(await page.isVisible('#download'), false);
  await goals();
  await page.reload();
  await ready(page);
  assert.equal(await page.isVisible('#sample'), true);
  await page.click('#sample');
  await page.waitForSelector('#result-check');
  await page.click('#remove');
  await goals();

  const pdf = await fixture(2);
  await select(page, pdf);
  await goals(check);
  await page.click('#action');
  await page.waitForSelector('#mark-error');
  await goals(check);
  const buffer = await saveCopy(page, 'private-mark');
  await ready(page);
  await page.click('#language');
  await goals(check, created, download);

  await page.evaluate(() => {
    const click = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () {
      HTMLAnchorElement.prototype.click = click;
      this.addEventListener('click', event => event.preventDefault(), { once: true });
      click.call(this);
    };
  });
  await page.click('#download');
  await goals(check, created, download);
  await Promise.all([page.waitForEvent('download'), page.click('#download')]);
  await goals(check, created, download, download);

  await page.click('#remove');
  await select(page, { ...pdf, buffer: Buffer.from('%PDF-1.7\nbroken\n%%EOF') });
  await page.waitForSelector('#error');
  await goals(check, created, download, download);
  await page.click('#remove');
  await select(page, { ...pdf, buffer });
  await page.waitForSelector('#result');
  await goals(check, created, download, download, check);
  await page.reload();
  await ready(page);
  await goals();
  await page.click('#remove');
  assert.equal(await page.isVisible('#empty'), true);
  await select(page, pdf);
  assert.equal(await page.isVisible('#mark'), true);
  await goals(check);

  requests.length = 0;
  await page.addInitScript(() => Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }));
  await page.reload();
  await ready(page);
  assert.deepEqual(requests, []);
  await page.close();
}

async function checkStartupFailure(browser) {
  const page = await browser.newPage();
  page.setDefaultTimeout(6000);
  for (const [path, retry] of [['', 'Loading failed. Try again'], ['ru/', 'Не удалось загрузить страницу. Повторить']]) {
    await page.route('**/assets/js/app.js*', route => route.abort(), { times: 1 });
    await page.goto(address + path);
    await page.waitForSelector('#startup');
    assert.equal(await page.textContent('#startup'), retry);
    assert.equal(await page.isVisible('#document-form'), false);
    await page.click('#startup');
    await ready(page);
    assert.equal(page.url(), address + path);
    assert.equal(await page.isVisible('#empty'), true);
    assert.equal(await page.locator('#startup').count(), 0);
  }
  await page.close();
}

async function checkReplacement(browser) {
  const page = await open(browser);
  const source = await fixture(1);
  await select(page, source);
  await page.fill('#mark', 'keep-me');
  async function dropBroken() {
    await page.locator('#drop').evaluate(node => {
      const dataTransfer = new DataTransfer();
      dataTransfer.items.add(new File(['%PDF-1.7\nbroken\n%%EOF'], 'broken.pdf', { type: 'application/pdf' }));
      node.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer }));
    });
    await page.waitForSelector('#error');
    await ready(page);
    assert.equal(await page.textContent('#filename'), source.name);
  }
  await dropBroken();
  assert.equal(await page.inputValue('#mark'), 'keep-me');
  await page.reload();
  await ready(page);
  assert.equal(await page.inputValue('#mark'), 'keep-me');
  const bytes = await saveCopy(page, 'keep-me');
  await dropBroken();
  assert.deepEqual(await download(page), bytes);
  await page.reload();
  await ready(page);
  assert.deepEqual(await download(page), bytes);
  await page.close();
}

async function checkWorkerRetry(browser) {
  const page = await open(browser);
  await page.route('**/worker.js*', route => route.abort(), { times: 1 });
  await select(page, await fixture(1));
  assert.match(await page.textContent('#error'), /Reload/);
  await page.reload();
  await ready(page);
  assert.equal(await page.isVisible('#error'), false);
  assert.equal(await page.isVisible('#mark'), true);
  await page.close();
}

async function openLegacy(browser, version, entries) {
  const page = await browser.newPage();
  await page.goto(address + 'assets/img/mark.svg');
  await page.evaluate(({ version, entries }) => new Promise((resolve, reject) => {
    const request = indexedDB.open('metkaid-workspace', version);
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore('workspace');
      for (const [key, value] of Object.entries(entries)) {
        if (value.bytes) value.bytes = new Uint8Array(value.bytes);
        store.put(value, key);
      }
    };
    request.onsuccess = () => { request.result.close(); resolve(); };
    request.onerror = () => reject(request.error);
  }), { version, entries });
  await page.goto(address);
  await ready(page);
  return page;
}

async function checkSavedCopyUpgrade(browser) {
  const page = await open(browser);
  const source = await fixture(1);
  await select(page, source);
  const copy = await saveCopy(page, 'saved-copy');
  await page.close();

  const file = { name: source.name, id: 'original', size: source.buffer.length };
  const result = {
    mode: 'mark', source: file.id, id: 'copy', status: 'created', mark: 'saved-copy',
    copy: { id: 'copy', name: 'test-12345678.pdf' },
  };
  const other = await openLegacy(browser, 2, {
    state: { mode: 'mark', files: { mark: file }, result, text: '', revision: 4, epoch: 2 },
    mark: { id: file.id, bytes: Array.from(source.buffer) },
    copy: { id: 'copy', bytes: Array.from(copy) },
  });
  assert.equal(await other.textContent('#mark-text'), 'saved-copy');
  assert.deepEqual(await download(other), copy);
  await other.click('#remove');
  await other.reload();
  await ready(other);
  assert.equal(await other.isVisible('#empty'), true);
  await other.close();
}

async function checkUpgrade(browser) {
  const file = await fixture(1);
  const page = await openLegacy(browser, 1, {
    mode: 'inspect', // The selected legacy tab was empty.
    mark: { name: 'old.pdf', bytes: Array.from(file.buffer) },
    draft: 'draft value',
    result: { status: 'created', mark: 'unverified', copy: {} },
  });
  assert.equal(await page.inputValue('#mark'), 'draft value');
  assert.equal(await page.textContent('#filename'), 'old.pdf');
  assert.equal(await page.isVisible('#download'), false);
  assert.match(await page.textContent('#storage-error'), /matched/);
  await saveCopy(page, 'tested');
  await page.close();
}

async function run() {
  for (const engine of [chromium, webkit, firefox]) {
    const browser = await engine.launch();
    try {
      await checkHeadings(browser);
      await checkLanguages(browser);
      await checkPageChanges(browser);
      await checkTabs(browser);
      await checkReplacement(browser);
      if (engine === chromium) {
        await checkReadOnlyResults(browser);
        await checkLocalFile(browser);
        await checkForm(browser);
        await checkAnalytics(browser);
        await checkStartupFailure(browser);
        await checkUpgrade(browser);
        await checkSavedCopyUpgrade(browser);
        await checkWorkerRetry(browser);
      }
      console.log('Passed regressions', engine.name());
    } finally {
      await browser.close();
    }
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
