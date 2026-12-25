'use strict';

// The web address sets the language. Direct file access has no web routes.
const preferences = (() => {
  const root = document.documentElement;
  const localFile = location.protocol === 'file:';
  const site = new URL('../../', document.currentScript.src);
  const paths = { en: site.pathname, ru: new URL('ru/', site).pathname };
  const pageLanguage = () => location.pathname.startsWith(paths.ru) ? 'ru' : 'en';
  // Avoid briefly displaying the English form before restoring a saved result.
  root.classList.add('starting');
  function showStartup(failed) {
    if (!document.body || !root.classList.contains('starting')) return;
    const ru = root.lang === 'ru';
    const status = document.createElement(failed ? 'a' : 'div');
    status.id = 'startup';
    if (failed) {
      status.href = './';
      status.textContent = ru ? 'Не удалось загрузить страницу. Повторить' : 'Loading failed. Try again';
    } else {
      status.setAttribute('role', 'status');
      status.textContent = ru ? 'Восстанавливаем данные…' : 'Restoring your workspace…';
    }
    document.getElementById('startup')?.remove();
    document.body.prepend(status);
  }
  const timer = setTimeout(() => showStartup(false), 250);
  function ready() {
    clearTimeout(timer);
    document.getElementById('startup')?.remove();
    root.classList.remove('starting');
  }
  window.addEventListener('error', event => {
    if (!(event.target instanceof HTMLScriptElement || event instanceof ErrorEvent)) return;
    clearTimeout(timer);
    showStartup(true);
  }, true);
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
  const initialLanguage = localFile ? read('language') : pageLanguage();
  if (initialLanguage === 'en' || initialLanguage === 'ru') root.lang = initialLanguage;

  function init(onLanguageChange) {
    document.getElementById('year').textContent = new Date().getFullYear();
    const language = document.getElementById('language');
    const toggle = document.getElementById('theme');

    function updateLink() {
      const target = root.lang === 'en' ? 'ru' : 'en';
      language.hreflang = target;
      language.href = localFile
        ? new URL(target === 'ru' ? 'ru/index.html' : 'index.html', site)
        : paths[target] + location.search + location.hash;
    }

    function render() {
      updateLink();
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
      if (language.closest('footer')) window.scrollBy(0, language.getBoundingClientRect().top - top);
    }

    language.onclick = event => {
      updateLink();
      if (event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      const next = language.hreflang;
      if (localFile) save('language', next);
      else history.pushState(null, '', language.href);
      switchLanguage(next);
    };
    language.addEventListener('focus', updateLink);
    language.addEventListener('pointerdown', updateLink);
    if (!localFile) {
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

  return { init, ready };
})();
