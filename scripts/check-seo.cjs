'use strict';

const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const origin = 'https://metkaid.com';
const live = process.argv[2] === '--live';
const address = live ? origin : 'http://localhost:4173';
const paths = { en: '/', ru: '/ru/' };
const locales = { en: 'en_US', ru: 'ru_RU' };

async function checkMetadata(page, lang) {
  const expected = origin + paths[lang];
  const brand = lang === 'ru' ? 'Метка' : 'Metka';
  const other = lang === 'ru' ? 'en' : 'ru';
  const meta = await page.evaluate(() => {
    function value(selector) {
      const nodes = document.head.querySelectorAll(selector);
      if (nodes.length !== 1) throw new Error('Expected one ' + selector);
      return nodes[0].content || nodes[0].href || nodes[0].textContent;
    }
    const social = {};
    for (const key of ['title', 'description', 'image', 'image:alt']) {
      const og = value('meta[property="og:' + key + '"]');
      if (og !== value('meta[name="twitter:' + key + '"]')) throw new Error('Card mismatch: ' + key);
      social[key] = og;
    }
    return {
      title: value('title'),
      description: value('meta[name=description]'),
      robots: value('meta[name=robots]'),
      canonical: value('link[rel=canonical]'),
      alternates: Object.fromEntries(['en', 'ru', 'x-default'].map(lang =>
        [lang, value('link[rel=alternate][hreflang="' + lang + '"]')])),
      url: value('meta[property="og:url"]'),
      locale: value('meta[property="og:locale"]'),
      other: value('meta[property="og:locale:alternate"]'),
      card: value('meta[name="twitter:card"]'),
      social,
      schema: JSON.parse(value('script[type="application/ld+json"]')),
    };
  });
  assert.equal(await page.getAttribute('html', 'lang'), lang);
  assert.equal(await page.locator('h1').count(), 1);
  assert.equal(await page.locator('h1').isVisible(), true);
  assert.match(await page.textContent('hgroup p'), lang === 'ru' ? /каждой копии свой код/i : /unique code/i);
  assert.match(await page.textContent('#mark-hint'), lang === 'ru' ? /личные данные/ : /personal information/);
  assert.equal(await page.locator('#help h3').count(), 3);
  assert.equal(await page.getAttribute('#language', 'hreflang'), other);
  assert.equal(meta.canonical, expected);
  assert.deepEqual(meta.alternates, { en: origin + '/', ru: origin + '/ru/', 'x-default': origin + '/' });
  assert.doesNotMatch(meta.robots, /noindex|nofollow|none/i);
  assert.equal(meta.url, expected);
  assert.equal(meta.locale, locales[lang]);
  assert.equal(meta.other, locales[other]);
  assert.equal(meta.card, 'summary_large_image');
  assert.equal(meta.social.image, origin + '/assets/img/share-' + lang + '.png');
  assert.equal(await page.innerText('.footer-copy [data-i18n="brand"]'), brand);
  assert.equal(await page.locator('a[href^="mailto:"]').count(), 0);
  assert.equal(await page.getAttribute('meta[property="og:site_name"]', 'content'), brand);
  assert.ok(meta.title.endsWith(' | ' + brand));
  assert.equal(meta.social['image:alt'], brand + ' — ' + await page.textContent('h1'));
  assert.equal(meta.title, meta.social.title);
  assert.equal(meta.description, meta.social.description);
  assert.match(meta.title, lang === 'ru' ? /водяной знак/ : /Watermark/);
  assert.match(meta.description, lang === 'ru' ? /метк[ау].*копи/i : /watermark.*recipient/i);
  assert.equal(meta.schema['@context'], 'https://schema.org');
  const graph = meta.schema['@graph'];
  const site = graph.find(item => item['@type'] === 'WebSite');
  const entry = graph.find(item => item['@type'] === 'WebPage');
  assert.equal(site.name, brand);
  assert.equal(site.url, origin + '/');
  assert.equal(entry.isPartOf['@id'], site['@id']);
  assert.equal(entry.url, expected);
  assert.equal(entry.name, meta.title);
  assert.equal(entry.description, meta.description);
  assert.equal(entry.image, meta.social.image);
  assert.equal(entry.inLanguage, lang);
  assert.equal(entry.mainEntity['@type'], 'WebApplication');
  assert.equal(entry.mainEntity.name, brand);
  assert.equal(entry.mainEntity.url, expected);
  assert.equal(entry.mainEntity.isAccessibleForFree, true);
  return meta;
}

async function checkRedirect(request, from, to) {
  const response = await request.get(from + '?ref=test', { maxRedirects: 0 });
  assert.ok([301, 308].includes(response.status()), from + ' returned ' + response.status());
  assert.equal(new URL(response.headers().location, from).href, to + '?ref=test');
}

async function checkPublicFiles(request) {
  const robots = await request.get(address + '/robots.txt');
  assert.equal(robots.status(), 200);
  assert.match(robots.headers()['content-type'], /^text\/plain/);
  assert.match(await robots.text(), /Sitemap: https:\/\/metkaid\.com\/sitemap\.xml/);
  assert.doesNotMatch(await robots.text(), /^Disallow:\s*\/$/mi);
  await checkRedirect(request, address + '/ru', address + '/ru/');
  if (live) {
    for (const path of Object.values(paths)) {
      await checkRedirect(request, 'http://metkaid.com' + path, origin + path);
      await checkRedirect(request, 'https://www.metkaid.com' + path, origin + path);
    }
  }
  assert.equal((await request.get(address + '/missing-page')).status(), 404);
}

async function checkPages(browser) {
  const page = await browser.newPage({ javaScriptEnabled: false });
  await checkPublicFiles(page.request);
  const xml = await page.goto(address + '/sitemap.xml');
  assert.equal(xml.status(), 200);
  assert.match(xml.headers()['content-type'], /xml/);
  const urls = await page.evaluate(text => {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    return [...doc.getElementsByTagNameNS('http://www.sitemaps.org/schemas/sitemap/0.9', 'loc')].map(n => n.textContent);
  }, await xml.text());
  const expectedUrls = new Set();
  const snapshots = {};
  for (const [lang, path] of Object.entries(paths)) {
    const response = await page.goto(address + path);
    assert.equal(response.status(), 200);
    assert.doesNotMatch(response.headers()['x-robots-tag'] || '', /noindex|none/i);
    assert.equal(page.url(), address + path);
    expectedUrls.add(origin + path);
    const meta = snapshots[lang] = await checkMetadata(page, lang);
    const links = await page.locator('.guides a').evaluateAll(nodes =>
      nodes.map(a => ({ path: new URL(a.href).pathname, heading: a.textContent })));
    assert.equal(new Set(links.map(link => link.path)).size, 3);
    const guide = await browser.newPage({ javaScriptEnabled: false });
    for (const link of links) {
      assert.ok(link.path.startsWith(path + 'guides/'));
      expectedUrls.add(origin + link.path);
      const response = await guide.goto(address + link.path);
      assert.equal(response.status(), 200);
      assert.equal(await guide.getAttribute('html', 'lang'), lang);
      assert.equal(await guide.textContent('h1'), link.heading);
      assert.equal(await guide.getAttribute('[rel=canonical]', 'href'), origin + link.path);
      assert.equal(await guide.getAttribute('[property="og:url"]', 'content'), origin + link.path);
      assert.equal(await guide.getAttribute('meta[name=robots]', 'content'), meta.robots);
      assert.equal(await guide.locator('main a.cta').evaluate(a => new URL(a.href).pathname), path);
      const slug = link.path.slice(path.length);
      for (const language of ['en', 'ru', 'x-default']) {
        const href = await guide.getAttribute('head [hreflang="' + language + '"]', 'href');
        assert.equal(href, origin + (paths[language] || '/') + slug);
      }
      assert.equal(await guide.getAttribute('#language', 'href'), paths[lang === 'ru' ? 'en' : 'ru'] + slug);
      const schema = JSON.parse(await guide.textContent('script[type="application/ld+json"]'));
      const article = schema['@graph'].find(item => item['@type'] === 'Article');
      assert.equal(article.headline, link.heading);
      assert.equal(article.url, origin + link.path);
      assert.equal(article.description, await guide.getAttribute('meta[name=description]', 'content'));
    }
    await guide.close();
    const index = address + path + 'index.html';
    if (live) {
      // Pages serves the same static HTML, including the canonical link, at both URLs.
      const alias = await page.request.get(index, { maxRedirects: 0 });
      assert.equal(alias.status(), 200, index);
      assert.ok((await alias.body()).equals(await response.body()), index + ' differs from ' + path);
    } else {
      await checkRedirect(page.request, index, address + path);
    }
    assert.equal(await page.getAttribute('#language', 'href'), lang === 'ru' ? '/' : '/ru/');
    const image = await page.request.get(address + new URL(meta.social.image).pathname);
    assert.equal(image.status(), 200);
    assert.equal(image.headers()['content-type'], 'image/png');
    const png = await image.body();
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630]);
  }
  assert.deepEqual(urls.sort(), [...expectedUrls].sort());
  await page.close();

  const active = await browser.newPage();
  // Keep synthetic checks out of production analytics, including the automatic inspection.
  await active.addInitScript(() => Object.defineProperty(navigator, 'globalPrivacyControl', { value: true }));
  await active.setContent('<p>Test document</p>');
  const buffer = await active.pdf();
  await active.goto(address + '/?ref=test#help');
  await active.waitForSelector('html:not(.starting)', { state: 'attached' });
  await active.setInputFiles('#file', { name: 'synthetic.pdf', mimeType: 'application/pdf', buffer });
  await active.fill('#mark', 'synthetic-copy-42');
  for (const lang of ['en', 'ru', 'en']) {
    if (await active.getAttribute('html', 'lang') !== lang) await active.click('#language');
    assert.deepEqual(await checkMetadata(active, lang), snapshots[lang]);
    assert.equal(await active.inputValue('#mark'), 'synthetic-copy-42');
  }
  await active.close();
}

async function run() {
  const browser = await chromium.launch();
  try {
    await checkPages(browser);
    console.log('Passed SEO checks for English and Russian at', address);
  } finally {
    await browser.close();
  }
}

run().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
