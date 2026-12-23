// Cmail — help / setup guide view
// v3.1.5 — the guide grew into a searchable reference: one box filters every
// section live, and the pages the panel gained this release (the right-click
// menu, the official PDF export, the domain dossier) got chapters of their
// own — written for the person reading, not for the changelog.
// v3.3.4 zh round — every chapter reads from the dictionary (fa / en / zh).
import { t, fmtNum } from '../i18n.js';
import { h, icon } from '../ui.js';
import { recoveryCopyLine, recoveryFreshBlock, stepRow } from './auth.js';

export function renderHelp(root) {
  const view = h('div', { class: 'view' });
  view.append(h('div', { class: 'page-head' },
    h('div', {}, h('div', { class: 'eyebrow' }, t('eyebrowHelp')), h('h2', { class: 'page-title' }, t('helpTitle')), h('div', { class: 'page-sub' }, t('helpSub'))),
  ));

  // keyboard shortcuts
  // the keycaps avoid the risky glyphs: ↵ and the arrow pair are exactly the
  // characters some device fonts turn into empty boxes (⌘ stays for Mac
  // users only — that glyph ships with every Apple font)
  const isMacLike = () => /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);
  const K = (keys, label) => h('div', { class: 'kb-row' },
    h('span', { class: 'kb-keys' }, keys.map((k) => h('kbd', { class: 'kbd' }, k))),
    h('span', { class: 'kb-lbl' }, label));
  const shortcuts = h('section', { class: 'glass card kb-card' },
    h('div', { class: 'card-head' }, icon('zap'), h('h3', {}, t('kbTitle'))),
    h('p', { class: 'small muted', style: { margin: '0 0 10px' } }, t('kbSub')),
    h('div', { class: 'kb-grid' },
      K([isMacLike() ? '⌘' : 'Ctrl', 'K'], t('kbPalette')),
      K(['/'], t('kbSearch')),
      K(['J', 'K'], t('kbNext')),
      K(['Enter'], t('kbOpen')),
      K(['X'], t('kbSelect')),
      K(['S'], t('kbStar')),
      K(['esc'], t('kbClose')),
    ));

  // ---------- live search over every chapter ----------
  const searchIn = h('input', { class: 'input', type: 'search', placeholder: t('helpSearchPh') });
  const searchCard = h('section', { class: 'glass card kb-card help-search' },
    h('div', { class: 'card-head' }, icon('search'), h('h3', {}, t('helpSearchT'))),
    h('p', { class: 'small muted', style: { margin: '0 0 10px' } }, t('helpSearchHint')),
    searchIn);
  searchIn.addEventListener('input', () => {
    const q = searchIn.value.trim().toLowerCase();
    const hit = (el) => !q || (el.textContent || '').toLowerCase().includes(q);
    for (const d of view.querySelectorAll('details.guide')) d.style.display = hit(d) ? '' : 'none';
    for (const sec of content.children) sec.style.display = hit(sec) ? '' : 'none';
    for (const sec of [shortcuts]) sec.style.display = hit(sec) ? '' : 'none';
  });

  const content = h('div', { class: 'glass card' });
  const head3 = (n, key, mt = '18px') => h('h3', { style: { fontSize: '16px', margin: `${mt} 0 10px` } }, `${fmtNum(n)} · ${t(key)}`);

  // 1 — install
  content.append(head3(1, 'installTitle', '4px'));
  content.append(h('pre', {}, t('helpInstallScript')));

  // 2 — email routing
  content.append(head3(2, 'helpRoutingTitle'));
  content.append(h('div', { class: 'step-list' },
    stepRow(1, t('helpRoutingStep1T'), t('helpRoutingStep1D')),
    stepRow(2, t('helpRoutingStep2T'), t('helpRoutingStep2D')),
    stepRow(3, t('helpRoutingStep3T'), t('helpRoutingStep3D')),
  ));

  // 3 — access & recovery
  content.append(head3(3, 'helpSigninTitle'));
  content.append(h('p', { class: 'small muted' }, t('helpSigninD')));

  const recBody = h('div', { class: 'small muted' });
  recBody.append(
    h('p', { style: { margin: '0 0 8px' } }, t('helpRecoveryD')),
    stepRow(1, t('helpRecoveryStep1T'), t('helpRecoveryStep1D')),
    stepRow(2, t('helpRecoveryStep2T'), ''),
  );
  recBody.append(recoveryCopyLine('SELECT username FROM users;'));
  recBody.append(stepRow(3, t('helpRecoveryStep3T'), ''));
  recBody.append(...recoveryFreshBlock());
  recBody.append(stepRow(4, t('helpRecoveryStep4T'), t('helpRecoveryStep4D')));
  recBody.append(h('p', { style: { margin: '8px 0 0' } }, t('helpRecoveryWarn')));
  content.append(h('details', { class: 'guide' },
    h('summary', {}, t('helpForgotQ')),
    recBody,
  ));

  // 4 — the inbox and its management surfaces (v3.1.5)
  content.append(head3(4, 'helpInboxTitle'));
  content.append(h('div', { class: 'step-list' },
    stepRow(1, t('helpInboxStep1T'), t('helpInboxStep1D')),
    stepRow(2, t('helpInboxStep2T'), t('helpInboxStep2D')),
  ));

  // 5 — official PDF export (v3.1.5)
  content.append(head3(5, 'helpPdfTitle'));
  content.append(h('p', { class: 'small muted' }, t('helpPdfD')));

  // 6 — domains: the dossier and its troubleshooting (v3.1.5)
  content.append(head3(6, 'helpDomainsTitle'));
  content.append(h('p', { class: 'small muted' }, t('helpDomainsD')));

  // 7 — troubleshooting
  content.append(head3(7, 'helpTroubleTitle'));

  const q = (summary, ...children) => h('details', { class: 'guide' }, h('summary', {}, summary), ...children);

  content.append(
    q(t('helpNoMailQ'),
      h('p', { class: 'small muted' }, t('helpNoMailD')),
      recoveryCopyLine('npx wrangler tail')),
    q(t('helpSendFailQ'),
      h('p', { class: 'small muted' }, t('helpSendFailD')),
    ),
    q(t('helpDeployFailQ'),
      h('p', { class: 'small muted' }, t('helpDeployFailD')),
      recoveryCopyLine('npm run db:migrate:remote')),
    q(t('helpMultiDomainQ'),
      h('p', { class: 'small muted' }, t('helpMultiDomainD')),
    ),
  );

  view.append(searchCard);
  view.append(shortcuts);
  view.append(content);
  root.append(view);
}
