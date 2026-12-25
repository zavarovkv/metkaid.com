(function () {
  'use strict';

  const mobile = matchMedia('(max-width: 48rem)');
  const toggle = document.querySelector('.mobile-menu-toggle');
  const navigation = document.getElementById('main-navigation');
  const main = document.querySelector('main');
  const footer = document.querySelector('footer');
  const bar = footer.querySelector('.footer-bar');
  const controls = bar.querySelector('.footer-controls');

  function setOpen(open) {
    toggle.hidden = !mobile.matches;
    toggle.setAttribute('aria-expanded', open);
    navigation.hidden = mobile.matches && !open;
    document.documentElement.classList.toggle('menu-open', open);
    main.inert = open;
    footer.inert = open;
    // Keep a single set of language and theme controls in the tab order.
    const parent = open ? navigation : bar;
    if (controls.parentElement !== parent) parent.append(controls);
  }

  function reset() {
    const refocus = document.activeElement === toggle || navigation.contains(document.activeElement);
    setOpen(false);
    if (refocus) {
      const target = mobile.matches ? toggle : navigation.querySelector('a');
      target.focus({ preventScroll: true });
    }
  }

  toggle.addEventListener('click', () => setOpen(navigation.hidden));
  navigation.addEventListener('click', event => {
    if (mobile.matches && event.target.closest('#main-navigation > a')) reset();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && mobile.matches && !navigation.hidden) {
      setOpen(false);
      toggle.focus({ preventScroll: true });
    }
  });
  mobile.addEventListener('change', reset);
  setOpen(false);
})();
