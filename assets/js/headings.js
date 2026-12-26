(function () {
  'use strict';

  const links = Array.from(document.querySelectorAll('main .heading-scroll'));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let destination;

  function align(link) {
    if (location.hash !== link.hash) history.pushState(null, '', link.hash);
    destination = link;
    link.parentElement.scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'instant' : 'smooth' });
  }

  for (const link of links) {
    link.addEventListener('blur', () => link.classList.remove('heading-shortcut-focus'));
    const heading = link.parentElement;
    heading.addEventListener('click', event => {
      if (event.defaultPrevented || event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      if (window.getSelection()?.isCollapsed) align(link);
    });
    link.addEventListener('keydown', event => {
      if (event.key !== ' ' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      align(link);
    });
  }

  // Several headings can share the last scroll position on a short page.
  // Remember which one was chosen until the reader navigates independently.
  function reset() { destination = null; }
  for (const type of ['wheel', 'touchstart', 'pointerdown', 'popstate']) {
    window.addEventListener(type, reset, { passive: true });
  }

  function nextLink(direction) {
    if (destination) return links[links.indexOf(destination) + direction];
    const ordered = direction === 1 ? links : links.slice().reverse();
    return ordered.find(link => {
      const heading = link.parentElement;
      const offset = parseFloat(getComputedStyle(heading).scrollMarginBlockStart);
      return direction * (heading.getBoundingClientRect().top - offset) > 2;
    });
  }

  document.addEventListener('keydown', event => {
    if (!event.altKey) {
      if (['Tab', 'Home', 'End', 'PageUp', 'PageDown', 'ArrowUp', 'ArrowDown'].includes(event.key)) reset();
      return;
    }
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.isComposing) return;
    if (event.target.closest('form, [contenteditable], .menu-open')) return;
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
    event.preventDefault();
    if (event.repeat) return;
    const link = nextLink(event.key === 'ArrowDown' ? 1 : -1);
    if (!link) return;
    link.classList.add('heading-shortcut-focus');
    link.focus({ preventScroll: true });
    align(link);
  });
})();
