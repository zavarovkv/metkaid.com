'use strict';

const filenameView = (() => {
  const name = document.getElementById('filename');
  const toggle = document.getElementById('name-toggle');
  let expanded = false;
  let previousWidth;

  function layout() {
    toggle.hidden = true;
    name.hidden = false;
    name.classList.toggle('expanded', expanded);
    if (!expanded && name.scrollHeight <= name.clientHeight + 1) return;
    name.hidden = !expanded;
    toggle.hidden = false;
    toggle.setAttribute('aria-expanded', expanded);
    if (expanded) {
      toggle.textContent = i18n.text('hideName');
      toggle.removeAttribute('aria-label');
      return;
    }
    const letters = Array.from(name.textContent);
    const start = document.createElement('span');
    const end = document.createElement('span');
    start.textContent = letters.slice(0, -12).join('');
    end.textContent = letters.slice(-12).join('');
    toggle.replaceChildren(start, end);
    toggle.setAttribute('aria-label', i18n.text('showName') + ' ' + name.textContent);
  }

  toggle.onclick = () => {
    expanded = !expanded;
    layout();
    toggle.focus({ preventScroll: true });
  };

  new ResizeObserver(([entry]) => {
    if (entry.contentRect.width === previousWidth) return;
    previousWidth = entry.contentRect.width;
    layout();
  }).observe(document.getElementById('drop'));

  return function renderFilename(value) {
    if (value !== name.textContent) expanded = false;
    name.textContent = name.title = value;
    layout();
  };
})();
