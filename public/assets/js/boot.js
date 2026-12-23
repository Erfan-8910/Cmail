// Cmail — pre-paint boot (v3.3.4)
// Runs synchronously in <head> BEFORE the stylesheet paints. Applies the
// saved language/direction, theme, accent and Simple mode so the first frame
// is already the right one: an English user no longer sees a Persian RTL
// page flip to LTR after the module boots (the whole-page layout shift), and
// a Simple-mode user never sees one blurred frame. The same keys are read
// later by i18n.js, app.js and perf.js; this file only applies them early.
(function () {
  try {
    var root = document.documentElement;
    var get = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };

    // language + direction (same rule as i18n.js)
    var nav = (navigator.language || '').toLowerCase();
    var lang = get('cmail_lang') || (nav.indexOf('fa') === 0 ? 'fa' : nav.indexOf('zh') === 0 ? 'zh' : 'en');
    if (lang !== 'fa' && lang !== 'en' && lang !== 'zh') lang = 'en';
    root.lang = lang;
    root.dir = lang === 'fa' ? 'rtl' : 'ltr';
    document.title = lang === 'fa' ? 'Cmail — صندوق ایمیل شیشه‌ای شما' : lang === 'zh' ? 'Cmail — 你的液态玻璃邮箱' : 'Cmail — your liquid-glass inbox';

    // Simple (lite) mode — same probes as perf.js
    var litePref = get('cmail_lite');
    var autoLite = false;
    try {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) autoLite = true;
      if (navigator.connection && navigator.connection.saveData === true) autoLite = true;
      if (typeof navigator.deviceMemory === 'number' && navigator.deviceMemory > 0 && navigator.deviceMemory <= 2) autoLite = true;
      if (typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 2) autoLite = true;
    } catch (e) { /* old browser */ }
    var lite = litePref === '1' || (litePref !== '0' && autoLite);
    if (lite) {
      root.dataset.lite = '1';
      root.dataset.ambient = 'off';
    } else {
      delete root.dataset.lite;
      root.dataset.ambient = 'on';
    }

    // theme (same rule as app.js: saved theme wins, Simple starts in Daylight)
    var theme = get('cmail_theme');
    if (theme !== 'light' && theme !== 'dark') theme = lite ? 'light' : 'dark';
    root.dataset.theme = theme;

    // accent (older names folded into the four living palettes, same map as app.js)
    var LEGACY = {
      sage: 'green', serene: 'blue', violet: 'purple',
      emerald: 'green', ocean: 'blue', midnight: 'blue', ice: 'blue',
      sakura: 'purple', wine: 'purple', coral: 'purple', gold: 'amber',
    };
    var accent = get('cmail_accent') || 'green';
    root.dataset.accent = LEGACY[accent] || accent;
  } catch (e) { /* storage disabled — the module boot still applies defaults */ }
})();
