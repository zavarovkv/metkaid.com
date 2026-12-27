'use strict';

// The web address sets the language. Direct file access has no web routes.
const preferences = (() => {
  const root = document.documentElement;
  const localFile = location.protocol === 'file:';
  const site = new URL('../../', document.currentScript.src);
  const paths = { en: site.pathname, ru: new URL('ru/', site).pathname };
  const pageLanguage = () => location.pathname.startsWith(paths.ru) ? 'ru' : 'en';
  // Keep the empty form out of view until we know whether a PDF is saved.
  const guide = root.hasAttribute('data-guide');
  if (!guide) root.classList.add('starting');

  function failed() {
    if (document.getElementById('startup')) return;
    const retry = document.createElement('a');
    retry.id = 'startup';
    retry.href = './';
    retry.textContent = root.lang === 'ru' ? 'Не удалось загрузить страницу. Повторить' : 'Loading failed. Try again';
    document.getElementById('document-form')?.before(retry);
  }

  function onError(event) {
    if (event.target instanceof HTMLScriptElement && event.target.hasAttribute('data-optional')) return;
    if (event.target instanceof HTMLScriptElement || event instanceof ErrorEvent) failed();
  }
  window.addEventListener('error', onError, true);

  function ready() {
    window.removeEventListener('error', onError, true);
    document.getElementById('startup')?.remove();
    root.classList.remove('starting');
    // A restored PDF can push the linked step below the initial viewport.
    if (!location.hash) return;
    const target = document.getElementById(location.hash.slice(1));
    if (target?.closest('#help') && target.getBoundingClientRect().top >= innerHeight) {
      target.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }
  const system = matchMedia('(prefers-color-scheme: dark)');

  function read(name) {
    try { return localStorage.getItem('metkaid-' + name); } catch { return null; }
  }

  function save(name, value) {
    try { localStorage.setItem('metkaid-' + name, value); } catch {}
  }

  let theme = read('theme');
  if (theme !== 'light' && theme !== 'dark') theme = null;
  root.dataset.theme = theme || (system.matches ? 'dark' : 'light');
  const initialLanguage = guide ? root.lang : localFile ? read('language') : pageLanguage();
  if (initialLanguage === 'en' || initialLanguage === 'ru') root.lang = initialLanguage;

  function init(onLanguageChange) {
    document.getElementById('year').textContent = new Date().getFullYear();
    const language = document.getElementById('language');
    const toggle = document.getElementById('theme');

    if (guide && localFile) {
      language.href = new URL(language.getAttribute('href').slice(1) + 'index.html', site);
      for (const link of document.querySelectorAll('.guide a')) {
        link.href = new URL('index.html' + link.hash, link.href);
      }
    }

    function updateLink() {
      if (guide) return;
      const target = root.lang === 'en' ? 'ru' : 'en';
      language.hreflang = target;
      language.href = localFile
        ? new URL(target === 'ru' ? 'ru/index.html' : 'index.html', site)
        : paths[target] + location.search + location.hash;
    }

    function render() {
      updateLink();
      if (localFile && !guide) {
        const home = new URL(root.lang === 'ru' ? 'ru/' : './', site);
        for (const link of document.querySelectorAll('.guides a')) {
          const slug = link.pathname.split('/guides/').pop().split('/')[0];
          link.href = new URL('guides/' + slug + '/index.html', home);
        }
      }
      language.textContent = language.hreflang.toUpperCase();
      language.title = i18n.text('switchLanguage');
      language.setAttribute('aria-label', language.title);
      toggle.title = i18n.text(root.dataset.theme === 'light' ? 'switchDark' : 'switchLight');
      toggle.setAttribute('aria-label', toggle.title);
    }

    function switchLanguage(next) {
      if (root.lang === next) return updateLink();
      const top = language.getBoundingClientRect().top;
      root.lang = next;
      render();
      onLanguageChange();
      // Keep the footer control under the pointer when the translation wraps.
      window.scrollBy(0, language.getBoundingClientRect().top - top);
    }

    function navigate(event) {
      updateLink();
      if (event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      const next = language.hreflang;
      if (localFile) save('language', next);
      else history.pushState(null, '', language.href);
      switchLanguage(next);
    }
    if (!guide) {
      language.onclick = navigate;
      language.addEventListener('focus', updateLink);
      language.addEventListener('pointerdown', updateLink);
    }
    if (!localFile && !guide) {
      window.addEventListener('popstate', () => switchLanguage(pageLanguage()));
      window.addEventListener('hashchange', updateLink);
    }
    toggle.onclick = () => {
      theme = root.dataset.theme === 'light' ? 'dark' : 'light';
      root.dataset.theme = theme;
      save('theme', theme);
      render();
    };
    system.addEventListener('change', () => {
      if (theme) return;
      root.dataset.theme = system.matches ? 'dark' : 'light';
      render();
    });
    render();
  }

  if (guide) document.addEventListener('DOMContentLoaded', () => {
    init();
    ready();
  });
  return { init, ready, failed };
})();
