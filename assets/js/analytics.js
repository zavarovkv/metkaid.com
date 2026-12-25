'use strict';

// Only the public site collects analytics. Retain any consent commands already queued.
(function () {
  const counterId = 115678846;
  const measurementId = 'G-4P8GFQF8BL';
  const googleTag = 'https://www.googletagmanager.com/gtag/js';
  const metrikaTag = 'https://mc.yandex.ru/metrika/tag.js?id=' + counterId;

  function optedOut() {
    return navigator.globalPrivacyControl || navigator.doNotTrack === '1';
  }

  if (location.origin !== 'https://metkaid.com' || optedOut() || window.metkaGoal) return;

  function load(src) {
    const script = document.createElement('script');
    script.async = true;
    script.dataset.optional = '';
    script.src = src;
    document.head.append(script);
  }

  // A blocked or broken tag must not interrupt the other counter or the PDF operation.
  function safely(send) {
    try { send(); } catch {}
  }

  function googleDisabled() {
    return window['ga-disable-' + measurementId] === true;
  }

  function initGoogle() {
    if (googleDisabled()) return;
    const queue = window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { queue.push(arguments); };
    if (!document.querySelector('script[src^="' + googleTag + '"]')) {
      load(googleTag + '?id=' + measurementId);
      window.gtag('js', new Date());
    }
    if (!queue.some(item => item?.[0] === 'config' && item[1] === measurementId)) {
      window.gtag('config', measurementId);
    }
  }

  function initMetrika() {
    window.ym = window.ym || function () { (window.ym.a = window.ym.a || []).push(arguments); };
    window.ym.l = window.ym.l || Date.now();
    if (!document.querySelector('script[src="' + metrikaTag + '"]')) load(metrikaTag);
    window.ym(counterId, 'init', {
      ssr: true, clickmap: true, ecommerce: 'dataLayer', referrer: document.referrer,
      url: location.href, accurateTrackBounce: true, trackLinks: true, webvisor: false,
    });
  }

  safely(initGoogle);
  safely(initMetrika);
  window.metkaGoal = function (name) {
    if (optedOut()) return;
    if (!googleDisabled()) safely(() => window.gtag('event', name));
    // The blog counts new copies in GA4. Keep the two existing Metrika goals unchanged.
    if (name !== 'pdf_mark_success') safely(() => window.ym(counterId, 'reachGoal', name));
  };
})();
