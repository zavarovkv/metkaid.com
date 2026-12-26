'use strict';

const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { compileFunction } = require('node:vm');
const { chromium } = require('playwright');
const renderRussianPage = require('./render-ru.cjs');

const address = 'http://localhost:4173/';
const mark = 'reader+42@example.org';

async function fixture() {
  const script = readFileSync(join(__dirname, '../vendor/pdf-lib.min.js'), 'utf8');
  const { PDFDocument } = compileFunction(script + '\nreturn PDFLib')();
  const pdf = await PDFDocument.create();
  pdf.addPage().drawText('Example');
  pdf.addPage();
  return { name: 'test.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await pdf.save()) };
}

async function ready(page) {
  await page.waitForSelector('html:not(.starting)', { state: 'attached' });
  await page.waitForSelector('#document-form[aria-busy="false"]', { state: 'attached' });
  assert.equal(await page.isVisible('#storage-error'), false);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
}

async function download(page, selector) {
  const [file] = await Promise.all([page.waitForEvent('download'), page.click(selector)]);
  assert.match(file.suggestedFilename(), /^test-[a-f0-9]{8}\.pdf$/);
  return readFileSync(await file.path());
}

async function checkHelpGap(page) {
  const gap = await page.evaluate(() => {
    const last = document.querySelector('#storage-error:not([hidden])') ||
      document.querySelector('#error:not([hidden])') || document.querySelector('#document-form');
    return document.querySelector('#help-title').getBoundingClientRect().top - last.getBoundingClientRect().bottom;
  });
  const expected = Math.min(64, Math.max(48, page.viewportSize().width * .08));
  assert.ok(Math.abs(gap - expected) < 1, `Expected ${expected}px before help, got ${gap}px`);
}

async function positions(page) {
  await checkHelpGap(page);
  return page.evaluate(() => ['#drop', '.actions'].map(selector => {
    const { top, height } = document.querySelector(selector).getBoundingClientRect();
    return height ? [Math.round(top + scrollY), Math.round(height)] : null;
  }));
}

async function checkErrorSpacing(page) {
  const [gap, fontSize] = await page.evaluate(() => {
    const action = document.getElementById('action');
    const note = document.getElementById('error');
    const gap = note.getBoundingClientRect().top - action.getBoundingClientRect().bottom;
    return [gap, getComputedStyle(note).fontSize];
  });
  assert.ok(Math.abs(gap - 8) < .01);
  assert.equal(fontSize, page.viewportSize().width <= 768 ? '15px' : '14px');
}

async function checkFormSpacing(page, width) {
  const intro = await page.locator('hgroup p').evaluate(node => {
    const style = getComputedStyle(node);
    return {
      fontSize: style.fontSize,
      lineHeight: style.lineHeight,
      letterSpacing: style.letterSpacing,
      width: node.clientWidth,
      fits: node.scrollWidth <= node.clientWidth,
    };
  });
  const mobile = width <= 768;
  assert.equal(intro.fontSize, mobile ? '19px' : '18px');
  assert.equal(intro.lineHeight, mobile ? '29px' : '28px');
  assert.equal(await page.locator('h1').evaluate(el => getComputedStyle(el).fontSize), mobile ? '32px' : '44px');
  assert.equal(await page.locator('#help li p').first().evaluate(el => getComputedStyle(el).fontSize), intro.fontSize);
  assert.equal(intro.letterSpacing, 'normal');
  assert.equal(intro.width, await page.locator('#document-form').evaluate(node => node.clientWidth));
  assert.ok(intro.fits);
  assert.equal(await page.locator('[data-mode], .modes').count(), 0);
  for (const selector of ['#action', '#mark', '#result', '.actions']) {
    assert.equal(await page.isVisible(selector), false);
  }
  assert.equal((await page.locator('#drop').boundingBox()).height, width <= 640 ? 96 : 112);
  assert.equal(await page.isVisible('#hint'), false);
  assert.equal(await page.getAttribute('#file', 'aria-describedby'), 'hint');
  assert.equal(await page.locator('#drop img, .picker svg').count(), 0);
  assert.equal(await page.locator('#drop').innerText(), await page.locator('.picker').innerText());
  assert.equal(await page.locator('#help').evaluate(node => getComputedStyle(node).borderTopWidth), '0px');
  await checkHelpGap(page);
}

async function checkEditorSpacing(page, width) {
  assert.ok(await page.locator('#mark').evaluate(input => {
    const style = getComputedStyle(input);
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = style.font;
    const width = input.getBoundingClientRect().width
      - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth)
      - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    return ctx.measureText(input.placeholder).width <= width;
  }), 'The placeholder should fit without clipping');
  assert.equal(await page.isVisible('#mark-hint'), true);
  assert.equal(await page.getAttribute('#mark', 'aria-describedby'), 'file-status mark-hint');
  const { gaps, hintGap } = await page.evaluate(() => {
    const box = selector => document.querySelector(selector).getBoundingClientRect();
    return {
      gaps: [
        box('#editor').top - box('#drop').bottom,
        box('#action').top - box('#mark-hint').bottom,
      ],
      hintGap: box('#mark-hint').top - box('#mark').bottom,
    };
  });
  assert.deepEqual(gaps.map(Math.round), Array(2).fill(width <= 640 ? 20 : 28));
  assert.equal(hintGap, 8);
  await checkHelpGap(page);
}

async function checkFocus(page) {
  const focus = selector => page.locator(selector).evaluate(node => {
    const style = getComputedStyle(node);
    return [style.outlineStyle, style.outlineWidth, style.outlineColor, style.outlineOffset];
  });
  const title = page.locator('h1 .heading-scroll');
  await title.focus();
  const ring = await focus('h1 .heading-scroll');
  assert.equal(ring[0], 'solid');
  assert.equal(ring[1], '1px');
  assert.equal(ring[3], '4px');
  assert.equal(await title.evaluate(node => getComputedStyle(node).borderRadius), '3px');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'file');
  assert.deepEqual(await focus('#drop'), ring);
  await page.emulateMedia({ forcedColors: 'active' });
  assert.equal((await focus('#drop'))[1], '2px');
  await page.emulateMedia({ forcedColors: 'none' });
}

async function checkMovingOutline(page) {
  const drop = page.locator('#drop');
  const outline = drop.locator('.drop-outline');
  assert.deepEqual(await outline.boundingBox(), await drop.boundingBox());
  const offset = await outline.locator('rect').evaluate(node => {
    const style = getComputedStyle(node);
    if (style.strokeDasharray === 'none' || style.stroke === 'none') return null;
    return style.strokeDashoffset;
  });
  assert.notEqual(offset, null);
  await page.waitForFunction(initial => {
    const rect = document.querySelector('#drop .drop-outline rect');
    return getComputedStyle(rect).strokeDashoffset !== initial;
  }, offset, { timeout: 2000 });
}

async function checkPicker(browser) {
  const page = await browser.newPage({ reducedMotion: 'no-preference' });
  await page.goto(address + 'ru/');
  await ready(page);
  const picker = page.locator('.picker');
  const file = page.locator('#file');
  const frame = page.locator('#drop .drop-outline rect');
  const animation = node => getComputedStyle(node).animationName;
  assert.equal(await picker.innerText(), 'Выберите или перетащите PDF');
  await checkMovingOutline(page);
  await file.hover();
  await checkMovingOutline(page);

  const pdf = await fixture();
  const transferFor = buffer => page.evaluateHandle(bytes => {
    const data = new DataTransfer();
    data.items.add(new File([new Uint8Array(bytes)], 'test.pdf', { type: 'application/pdf' }));
    return data;
  }, Array.from(buffer));
  const transfer = await transferFor(pdf.buffer);
  const drag = type => file.dispatchEvent(type, { dataTransfer: transfer });
  const layout = await positions(page);
  await drag('dragover');
  assert.equal(await picker.innerText(), 'Отпустите файл');
  assert.notEqual(await frame.evaluate(animation), 'none');
  assert.deepEqual(await positions(page), layout);
  await drag('dragleave');
  assert.equal(await picker.innerText(), 'Выберите или перетащите PDF');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await frame.evaluate(animation), 'none');
  assert.ok(await frame.isVisible());
  await drag('dragover');
  assert.equal(await frame.evaluate(animation), 'none');
  assert.equal(await frame.evaluate(node => getComputedStyle(node).opacity), '1');
  await drag('drop');
  await page.waitForSelector('#selection');
  await ready(page);
  assert.equal(await page.innerText('#file-status'), 'Метка не найдена');
  assert.equal(await page.isVisible('#mark'), true);
  assert.equal(await page.isVisible('#action'), true);
  assert.equal(await page.textContent('#filename'), pdf.name);
  assert.equal(await page.locator('#drop.over').count(), 0);
  assert.equal(await frame.isVisible(), false);

  await page.fill('#mark', 'A-42');
  const copy = await download(page, '#action');
  await ready(page);
  await page.locator('#drop').dispatchEvent('drop', { dataTransfer: await transferFor(copy) });
  await ready(page);
  assert.equal(await page.innerText('#outcome'), 'Метка найдена');
  assert.equal(await page.innerText('#mark-text'), 'A-42');
  for (const selector of ['#editor', '#action', '#download']) {
    assert.equal(await page.isVisible(selector), false);
  }
  await page.close();

  const touch = await browser.newPage({ hasTouch: true, viewport: { width: 390, height: 844 } });
  await touch.goto(address);
  await ready(touch);
  assert.equal(await touch.locator('.picker').innerText(), 'Choose a PDF');
  await checkMovingOutline(touch);
  const chooser = touch.waitForEvent('filechooser');
  await touch.tap('#file');
  assert.equal((await chooser).isMultiple(), false);
  await touch.close();
}

async function checkActions(page) {
  const row = await page.locator('.actions').evaluate(actions => {
    const primary = actions.querySelector('.primary:not([hidden])');
    const clear = actions.querySelector('#clear');
    const a = primary.getBoundingClientRect();
    const b = clear.getBoundingClientRect();
    return {
      gap: b.left - a.right,
      offset: (a.top + a.bottom - b.top - b.bottom) / 2,
      inside: b.right <= actions.getBoundingClientRect().right + 1,
      height: a.height,
      target: Math.min(b.width, b.height),
      available: actions.clientWidth,
      padding: parseFloat(getComputedStyle(primary).paddingInlineStart),
    };
  });
  assert.ok(row.inside && row.gap >= 12 && Math.abs(row.offset) < 1, JSON.stringify(row));
  assert.ok(row.height <= 48 && row.target >= 44, JSON.stringify(row));
  if (row.available >= 335) assert.ok(row.padding >= 24, JSON.stringify(row));
}

async function checkNavigation(page, width) {
  const toggle = page.locator('.mobile-menu-toggle');
  const help = page.locator('header a[href="#help"]');
  const contact = page.locator('header .contact');
  const mobile = width <= 768;
  assert.equal(await page.locator('.brand').evaluate(node => getComputedStyle(node).fontSize),
    mobile ? '20px' : '16px');
  assert.equal(await contact.isVisible(), !mobile);
  assert.equal(await contact.getAttribute('href'), 'mailto:zavarovkv@gmail.com?subject=MetkaID');
  assert.equal(await contact.locator('small').isVisible(), false);
  if (!mobile) {
    assert.equal(await contact.innerText(), 'Contact');
    const lastLink = await contact.boundingBox();
    const content = await page.locator('main').boundingBox();
    assert.equal((await help.boundingBox()).y, lastLink.y);
    assert.ok(Math.abs(lastLink.x + lastLink.width - content.x - content.width) < 1);
  }
  assert.equal(await toggle.isVisible(), mobile);
  assert.equal(await help.isVisible(), !mobile);
  assert.equal(await page.isVisible('#help-title + .beauty-steps'), true);

  if (mobile) {
    const layout = await positions(page);
    await toggle.press('Enter');
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(await page.locator('main').evaluate(node => node.inert), true);
    assert.equal(await contact.isVisible(), true);
    assert.equal(await contact.locator('small').isVisible(), true);
    assert.equal(await page.isVisible('#main-navigation #language'), true);
    await page.keyboard.press('Tab');
    assert.equal(await help.evaluate(node => node === document.activeElement), true);
    await page.keyboard.press('Tab');
    assert.equal(await contact.evaluate(node => node === document.activeElement), true);
    await page.keyboard.press('Escape');
    assert.equal(await toggle.evaluate(node => node === document.activeElement), true);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    assert.deepEqual(await positions(page), layout);
    await toggle.press('Space');
    await page.click('#language');
    assert.equal(await help.textContent(), 'Как это работает');
    await page.click('#language');
    await page.setViewportSize({ width: 900, height: 800 });
    await toggle.waitFor({ state: 'hidden' });
    assert.equal(await contact.innerText(), 'Contact');
    assert.equal(await page.isVisible('footer #theme'), true);
    await page.setViewportSize({ width, height: 800 });
    await toggle.press('Enter');
  }

  await help.press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'help');
  assert.equal(await page.isVisible('footer #language'), true);
  assert.equal(await page.locator('main').evaluate(node => node.inert), false);
  for (const hash of ['#help', '#original', '#create', '#check']) {
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.hash), hash);
  }
}

async function check(browser, width, colorScheme) {
  const page = await browser.newPage({ viewport: { width, height: 800 }, colorScheme, locale: 'ru-RU' });
  const errors = [];
  await page.addInitScript(() => {
    window.shifts = [];
    new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) window.shifts.push(entry.value);
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (!response.ok()) errors.push(response.url());
  });
  page.on('request', request => {
    if (request.method() !== 'GET' || !request.url().startsWith(address)) errors.push(request.url());
  });
  page.setDefaultTimeout(6000);
  await page.goto(address);
  await ready(page);
  assert.equal(await page.getAttribute('html', 'lang'), 'en');
  assert.equal(await page.textContent('#hint'), 'Up to 100 MB. Your PDF stays on this device.');
  assert.equal(await page.getAttribute('html', 'data-theme'), colorScheme);
  assert.deepEqual(await page.locator('link[rel=stylesheet]').evaluateAll(nodes => nodes.map(n => n.getAttribute('href').split('?')[0])),
    ['assets/css/beauty.css', 'assets/css/metka.css']);
  const icon = await page.getAttribute('link[rel=icon]', 'href');
  assert.equal(icon, 'assets/img/mark.svg');
  assert.equal(await page.getAttribute('.brand img', 'src'), icon);
  assert.ok(await page.locator('.brand img').evaluate(node => node.naturalWidth > 0));
  await page.evaluate(() => document.fonts.ready);
  assert.equal(await page.evaluate(() => document.fonts.check('500 16px Inter')), true);
  assert.equal(await page.textContent('footer time'), String(new Date().getFullYear()));
  assert.equal(await page.locator('main form ~ #help .beauty-step-marker').count(), 3);
  await checkFormSpacing(page, width);

  await checkFocus(page);
  await checkNavigation(page, width);
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'language');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await page.reload();
  await ready(page);
  assert.equal(await page.getAttribute('html', 'lang'), 'ru');
  assert.equal(await page.textContent('#hint'), 'До 100 МБ. Файл остается на устройстве.');
  await checkFormSpacing(page, width);
  assert.equal(await page.getAttribute('html', 'data-theme'), colorScheme === 'light' ? 'dark' : 'light');
  const source = await fixture();
  await page.setInputFiles('#file', { ...source, name: 'other.txt' });
  assert.equal(await page.evaluate(() => document.activeElement.id), 'file');
  assert.equal(await page.textContent('#error'), 'Выберите файл в формате PDF.');
  await checkHelpGap(page);
  await page.click('#language');
  assert.equal(await page.textContent('#error'), 'Choose a PDF file.');
  await checkHelpGap(page);
  await page.reload();
  await ready(page);
  const empty = await positions(page);
  const longName = 'long'.repeat(50) + '.PDF';
  await page.setInputFiles('#file', { ...source, name: longName });
  await ready(page);
  const selected = await positions(page);
  assert.deepEqual(selected[0], [empty[0][0], 88]);
  assert.equal(await page.textContent('#file-status'), 'No mark found');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'mark');
  await checkEditorSpacing(page, width);
  await checkActions(page);
  await page.click('#language');
  assert.equal(await page.textContent('#file-status'), 'Метка не найдена');
  await checkEditorSpacing(page, width);
  await checkActions(page);
  await page.click('#language');
  assert.deepEqual(await positions(page), selected);
  assert.equal(await page.isVisible('#file'), false);
  assert.equal(await page.textContent('#filename'), longName);
  assert.equal(await page.getAttribute('#filename', 'title'), longName);
  assert.equal(await page.locator('#filename').evaluate(node =>
    node.clientHeight <= 2 * parseFloat(getComputedStyle(node).lineHeight) + 1), true);
  await page.fill('#mark', mark);
  await page.keyboard.press('Shift+Tab');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'remove');
  await page.keyboard.press('Space');
  const chooserOpened = page.waitForEvent('filechooser');
  assert.equal(await page.inputValue('#mark'), mark);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'file');
  await page.keyboard.press('Enter');
  const chooser = await chooserOpened;
  const example = 'DEMO42_documents-a1b2c3d4.pdf';
  await chooser.setFiles({ ...source, name: example });
  await ready(page);
  assert.equal(await page.textContent('#filename'), example);
  assert.equal(await page.locator('#filename').evaluate(node => node.scrollHeight <= node.clientHeight), true);
  await page.locator('#drop').evaluate(node => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['example'], 'wrong.txt', { type: 'text/plain' }));
    node.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer }));
  });
  assert.equal(await page.isVisible('#error'), true);
  assert.equal(await page.textContent('#filename'), example);
  await page.click('#remove');
  assert.equal(await page.isVisible('#empty'), true);
  assert.equal(await page.isVisible('#editor'), false);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'file');
  assert.equal(await page.inputValue('#mark'), mark);
  await page.click('#clear');
  assert.deepEqual(await positions(page), empty);
  await page.setInputFiles('#file', source);
  await ready(page);
  const selection = await page.locator('#selection').boundingBox();
  const drop = await page.locator('#drop').boundingBox();
  assert.ok(selection.width < drop.width && selection.height < drop.height);
  assert.equal(await page.locator('#filename').evaluate(node =>
    node.clientHeight <= parseFloat(getComputedStyle(node).lineHeight) + 1), true);
  assert.ok(selection.x + selection.width <= drop.x + drop.width);
  assert.equal(await page.getAttribute('#remove', 'aria-label'), 'Remove file');
  assert.equal(await page.locator('#selection :is(button, label, a):visible').count(), 1);
  assert.deepEqual(await positions(page), selected);
  assert.equal(await page.isVisible('#mark-hint'), true);
  await page.locator('#action').press('Enter');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'mark');
  await checkErrorSpacing(page);
  assert.deepEqual(await positions(page), selected);
  await page.fill('#mark', mark);
  await page.reload();
  await ready(page);
  assert.equal(await page.inputValue('#mark'), mark);
  assert.equal(await page.textContent('#filename'), source.name);
  const bytes = await download(page, '#action');
  await checkActions(page);
  assert.equal(await page.textContent('#mark-text'), mark);
  assert.equal(await page.isVisible('.file-check'), true);
  assert.equal(await page.isVisible('#selection'), true);
  assert.equal(await page.isVisible('#filename'), true);
  assert.equal(await page.textContent('#filename'), source.name);
  assert.equal(await page.isVisible('#mark'), false);
  const closeButton = await page.locator('#remove').boundingBox();
  const copyButton = await page.locator('#copy').boundingBox();
  assert.equal(closeButton.x, copyButton.x);
  assert.equal(closeButton.width, 44);
  assert.equal(copyButton.width, 44);
  const created = await positions(page);
  assert.deepEqual(created[0], selected[0]);
  await page.reload();
  await ready(page);
  assert.deepEqual(await positions(page), created);
  assert.equal(await page.isVisible('#remove'), true);
  assert.deepEqual(await download(page, '#download'), bytes);
  assert.deepEqual(await page.evaluate(() => window.shifts), []);
  assert.equal(await page.isVisible('#again'), false);
  assert.equal(await page.isVisible('#action'), false);
  await page.click('#remove');
  assert.equal(await page.isVisible('#empty'), true);
  assert.equal(await page.isVisible('#result'), false);
  assert.equal(await page.getAttribute('#download', 'href'), null);
  assert.equal(await page.inputValue('#mark'), mark);
  await page.reload();
  await ready(page);
  assert.equal(await page.isVisible('#empty'), true);
  assert.equal(await page.isVisible('#result'), false);
  assert.equal(await page.inputValue('#mark'), mark);
  const draft = 'different@example.org';
  await page.setInputFiles('#file', source);
  await ready(page);
  assert.equal(await page.textContent('#file-status'), 'No mark found');
  assert.equal(await page.isVisible('.file-check'), false);
  assert.equal(await page.isVisible('#copy'), false);
  await page.fill('#mark', draft);
  await page.click('#remove');
  await page.setInputFiles('#file', { ...source, buffer: bytes });
  await ready(page);
  assert.equal(await page.isVisible('#editor'), false);
  assert.equal(await page.isVisible('#action'), false);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'result');
  await page.reload();
  await ready(page);
  assert.equal(await page.textContent('#outcome'), 'Mark found');
  assert.equal(await page.isVisible('.file-check'), true);
  assert.equal(await page.isVisible('#selection'), true);
  assert.equal(await page.textContent('#filename'), source.name);
  assert.equal(await page.textContent('#mark-text'), mark);
  assert.equal(await page.isVisible('#download'), false);
  await page.click('#language');
  assert.equal(await page.textContent('#outcome'), 'Метка найдена');
  await checkActions(page);
  assert.equal(await page.textContent('#mark-text'), mark);
  await page.click('#remove');
  assert.equal(await page.isVisible('#result'), false);
  await page.setInputFiles('#file', source);
  await ready(page);
  assert.equal(await page.inputValue('#mark'), draft);
  await page.click('#clear');
  await page.reload();
  await ready(page);
  assert.equal(await page.isVisible('#empty'), true);
  assert.equal(await page.isVisible('#result'), false);
  assert.equal(await page.inputValue('#mark'), '');
  assert.equal(await page.getAttribute('html', 'lang'), 'ru');
  assert.deepEqual(errors, []);
  await page.close();
  console.log('Passed', width, colorScheme);
}

async function checkStorageFailure(browser) {
  const page = await browser.newPage();
  await page.addInitScript(() => {
    Object.defineProperty(window, 'indexedDB', { value: undefined });
    Object.defineProperty(window, 'localStorage', { value: undefined });
  });
  await page.goto(address);
  await page.waitForSelector('#storage-error');
  await checkHelpGap(page);
  await page.setInputFiles('#file', await fixture());
  await page.fill('#mark', 'Заказ № 77');
  await page.click('#language');
  await page.waitForURL(address + 'ru/');
  assert.equal(await page.inputValue('#mark'), 'Заказ № 77');
  await download(page, '#action');
  assert.equal(await page.textContent('#mark-text'), 'Заказ № 77');
  await page.close();
  console.log('Passed without browser storage');
}

async function run() {
  const browser = await chromium.launch();
  try {
    assert.equal(await renderRussianPage(browser), readFileSync(join(__dirname, '../ru/index.html'), 'utf8'),
      'Run node scripts/render-ru.cjs to refresh ru/index.html');
    await checkPicker(browser);
    await check(browser, 1280, 'light');
    await check(browser, 769, 'dark');
    await check(browser, 768, 'light');
    await check(browser, 390, 'light');
    await check(browser, 375, 'dark');
    await check(browser, 320, 'light');
    await checkStorageFailure(browser);
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
