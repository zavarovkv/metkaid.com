'use strict';

// Apply the saved theme before CSS. Only explicit choices go into storage.
const preferences = (() => {
  const root = document.documentElement;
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
  root.lang = read('language') === 'ru' ? 'ru' : 'en';

  function init(onLanguageChange) {
    document.getElementById('year').textContent = new Date().getFullYear();
    const language = document.getElementById('language');
    const toggle = document.getElementById('theme');

    function render() {
      language.textContent = root.lang === 'en' ? 'RU' : 'EN';
      language.title = i18n.text('switchLanguage');
      language.setAttribute('aria-label', language.title);
      toggle.title = i18n.text(root.dataset.theme === 'light' ? 'switchDark' : 'switchLight');
      toggle.setAttribute('aria-label', toggle.title);
    }

    language.onclick = () => {
      const top = language.getBoundingClientRect().top;
      root.lang = root.lang === 'en' ? 'ru' : 'en';
      save('language', root.lang);
      render();
      onLanguageChange();
      // Keep the footer control under the pointer when the translation wraps.
      if (language.closest('footer')) window.scrollBy(0, language.getBoundingClientRect().top - top);
    };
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
