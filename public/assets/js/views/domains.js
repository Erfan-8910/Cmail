// Cmail — domains view (admin)
// No more flat table: every domain gets a card of its own — big name, a live
// status pill with a pulse, the lifecycle as a small progress trail, the two
// switches right on the card, and the numbers underneath. The page opens with
// a stat strip so the whole fleet is visible in one glance.
import { api, errText } from '../api.js';
import { t, lang } from '../i18n.js';
import { h, clear, icon, toast, modal, confirmBox, copyText, timeAgo, vibrate } from '../ui.js';
import { openDomainWizard } from './domwiz.js';
import { domainGuide, dnsCheckResult, normalizeDomain, isValidDomain } from './domguide.js';

export async function renderDomains(root) {
  const view = h('div', { class: 'view' });
  view.append(h('div', { class: 'page-head' },
    h('div', {}, h('div', { class: 'eyebrow' }, t('eyebrowDomains')), h('h2', { class: 'page-title' }, t('domainsTitle')), h('div', { class: 'page-sub' }, t('domainsSub'))),
    h('button', { class: 'btn btn--primary', onclick: () => addModal(load) }, icon('plus'), t('addDomain')),
  ));

  const stats = h('div', { class: 'dom-stats' });
  const grid = h('div', { class: 'dom-grid', id: 'dom-grid' });
  view.append(stats, grid, h('div', { class: 'mt-2' }, routingHelp()));
  root.append(view);

  async function load() {
    try {
      const r = await api.get('/api/addresses/domains');
      draw(r.domains ?? []);
    } catch (e) { toast(errText(e), 'err'); }
  }

  function draw(domains) {
    if (!grid?.isConnected) return;   // stale render — touch nothing
    const verified = domains.filter((d) => d.status === 'verified' || d.status === 'unverified').length;
    const pending = domains.filter((d) => d.status === 'draft' || d.status === 'verifying').length;
    const boxes = domains.reduce((s, d) => s + (d.address_count ?? 0), 0);
    clear(stats);
    stats.append(
      domStat('domStatTotal', domains.length, 'globe', ''),
      domStat('domStatVerified', verified, 'shield', verified ? 'is-ok' : ''),
      domStat('domStatPending', pending, 'clock', pending ? 'is-warm' : ''),
      domStat('domStatBoxes', boxes, 'mail', ''),
    );

    const g = clear(grid);
    if (!domains.length) {
      g.append(h('div', { class: 'glass card', style: { gridColumn: '1/-1' } },
        h('div', { class: 'empty' }, icon('globe'),
          h('div', { class: 'empty__t' }, t('domEmptyT')),
          h('div', { class: 'empty__d' }, t('domEmptyD')),
          h('button', { class: 'btn btn--primary mt-2', onclick: () => addModal(load) }, icon('plus'), t('addDomain')))));
      return;
    }
    for (const d of domains) g.append(domainCard(d));
  }

  function domStat(key, n, icn, cls) {
    return h('div', { class: `dom-stat glass ${cls}` },
      h('span', { class: 'dom-stat__icn' }, icon(icn)),
      h('div', {}, h('div', { class: 'dom-stat__n' }, String(n)), h('div', { class: 'dom-stat__l' }, t(key))));
  }

  // one card per domain — registration state first, live health after it
  function domainCard(d) {
    const unfinished = d.status === 'draft' || d.status === 'verifying';
    const stage = d.status === 'draft' ? 1 : d.status === 'verifying' ? 2 : 3;

    // the lifecycle trail: saved → code → live
    const trail = h('div', { class: 'dom-card__trail' });
    const stages = [['domTrailSaved', 1], ['domTrailCode', 2], ['domTrailLive', 3]];
    stages.forEach(([key, n], idx) => {
      if (idx > 0) trail.append(h('span', { class: 'dom-trail__sep' }));
      trail.append(h('span', { class: `dom-trail ${n <= stage ? 'is-done' : ''} ${n === stage && unfinished ? 'is-now' : ''}` }, h('i'), h('span', {}, t(key))));
    });

    const head = h('div', { class: 'dom-card__head' },
      h('span', { class: 'dom-card__globe' }, icon('globe')),
      h('div', { class: 'dom-card__namebox' },
        h('div', { class: 'dom-card__name mono', onclick: async () => { await copyText(d.name); toast(t('copied'), 'ok', 1300); }, title: t('copy') }, h('span', { class: 'dom-card__txt' }, d.name), icon('copy')),
        h('div', { class: 'dom-card__status' }, statusChip(d))),
    );
    if (unfinished) {
      head.append(h('button', { class: 'btn btn--sm btn--primary', onclick: () => continueWizard(d) }, icon('zap'), t('domContinue')));
    }

    const swActive = h('div', { class: `switch ${d.active ? 'is-on' : ''}` });
    swActive.onclick = async () => {
      try { await api.patch(`/api/addresses/domains/${d.id}`, { active: !d.active }); load(); } catch (er) { toast(errText(er), 'err'); }
    };
    const swCatch = h('div', { class: `switch ${d.catch_all ? 'is-on' : ''}` });
    swCatch.onclick = async () => {
      try { await api.patch(`/api/addresses/domains/${d.id}`, { catch_all: !d.catch_all }); load(); } catch (er) { toast(errText(er), 'err'); }
    };

    const nums = h('div', { class: 'dom-card__nums' },
      h('div', { class: 'dom-card__num' }, h('b', {}, String(d.address_count ?? 0)), h('span', {}, t('addressesN'))),
      h('div', { class: 'dom-card__num' }, h('b', {}, d.last_mail ? timeAgo(d.last_mail, t) : '—'), h('span', {}, t('lastMail'))),
    );

    const actions = h('div', { class: 'dom-card__actions' },
      h('button', { class: 'btn btn--sm', onclick: () => domainDetails(d) }, icon('info'), h('span', { class: 'hide-sm' }, t('domDetails'))),
      h('button', { class: 'btn btn--sm', onclick: () => dnsCheckModal(d) }, icon('zap'), h('span', { class: 'hide-sm' }, t('dnsCheckBtn'))),
      h('button', { class: 'btn btn--sm', onclick: () => dnsModal(d.name) }, icon('help'), h('span', { class: 'hide-sm' }, t('dnsGuide'))),
      h('span', { style: { flex: '1' } }),
      h('button', { class: 'icon-btn', title: t('delete'), onclick: () => confirmBox(t('confirm'), async () => {
        try { await api.del(`/api/addresses/domains/${d.id}`); load(); } catch (er) { toast(errText(er), 'err'); }
      }) }, icon('trash')),
    );

    const card = h('div', { class: `dom-card glass ${unfinished ? 'dom-card--wip' : ''} ${!unfinished && d.last_mail ? 'is-alive' : ''}` },
      trail, head,
      h('div', { class: 'dom-card__switches' },
        h('div', { class: 'set-row set-row--card' },
          h('div', {}, h('div', { class: 'set-row__t' }, t('active')), h('div', { class: 'set-row__d' }, t('domActiveD'))), swActive),
        h('div', { class: 'set-row set-row--card' },
          h('div', {}, h('div', { class: 'set-row__t' }, t('catchAll')), h('div', { class: 'set-row__d' }, t('domCatchD'))), swCatch)),
      nums, actions);
    return card;
  }

  // registration lifecycle first (draft → verifying → verified / skipped),
  // then the running health of a live domain
  function statusChip(d) {
    if (d.status === 'draft') return chip('dom-st--draft', 'domDraft', 'edit');
    if (d.status === 'verifying') return chip('dom-st--verify', 'domVerifying', 'clock');
    if (d.status === 'unverified') return chip('dom-st--unv', 'domUnverified', 'shield');
    const st = !d.active ? ['dom-st--off', 'domOff']
      : !d.catch_all ? ['dom-st--warn', 'domNoCatch']
      : d.last_mail ? ['dom-st--ok', 'domHealthy']
      : ['dom-st--warn', 'domAwaiting'];
    const kids = [h('i'), h('span', {}, t(st[1]))];
    if (st[0] === 'dom-st--ok' && d.last_mail) {
      kids.push(h('span', { class: 'faint', style: { fontWeight: 600 } }, `· ${timeAgo(d.last_mail, t)}`));
    }
    return h('span', { class: `dom-st ${st[0]}`, title: t(st[1]) }, ...kids);
  }

  function chip(cls, key, icn) {
    return h('span', { class: `dom-st ${cls}`, title: t(key) }, h('i'), icon(icn), h('span', {}, t(key)));
  }

  // an unfinished domain reopens the wizard exactly where it stopped —
  // the rail inside tells the owner what is still missing
  function continueWizard(d) {
    openDomainWizard(d, { onDone: () => load(), onExit: () => load() });
  }

  function addModal(onDone) {
    const name = h('input', {
      class: 'input ltr', type: 'text', inputmode: 'url', autocomplete: 'off', autocapitalize: 'off',
      autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'next', placeholder: 'mail.example.com',
      'aria-label': t('addDomNameLabel'), 'aria-describedby': 'adddom-name-hint',
    });
    const err = h('div', { class: 'st-ident__err', 'aria-live': 'polite' });
    const label = h('input', { class: 'input', placeholder: t('label'), autocomplete: 'off', 'aria-label': t('label') });
    const pvMail = h('code', { class: 'adddom__pv-mail ltr' });
    const pvSub = h('div', { class: 'adddom__pv-sub small faint' });
    const catchAll = h('div', { class: 'switch is-on', role: 'switch', 'aria-checked': 'true', tabindex: '0' });
    let cleaned = '';
    const saveBtn = h('button', { class: 'btn btn--primary', type: 'button', disabled: '' }, icon('plus'), t('save'));
    const validate = () => {
      cleaned = normalizeDomain(name.value);
      clear(err);
      name.classList.remove('is-invalid'); name.removeAttribute('aria-invalid');
      const raw = name.value.trim();
      if (!raw) {
        saveBtn.disabled = true;
        pvMail.textContent = 'hello@…';
        pvSub.textContent = t('addDomPreviewNone');
        return false;
      }
      if (!isValidDomain(cleaned)) {
        name.classList.add('is-invalid'); name.setAttribute('aria-invalid', 'true');
        saveBtn.disabled = true;
        err.append(icon('x'), h('span', {}, t('addDomErrBad')));
        pvMail.textContent = 'hello@…';
        pvSub.textContent = t('addDomPreviewNone');
        return false;
      }
      saveBtn.disabled = false;
      pvMail.textContent = `hello@${cleaned}`;
      const catchOn = catchAll.classList.contains('is-on');
      pvSub.textContent = (catchOn ? t('addDomPreviewCatch') : t('addDomPreviewNoCatch')).replace('{d}', cleaned);
      return true;
    };
    name.addEventListener('input', validate);
    name.addEventListener('blur', () => {
      const n2 = normalizeDomain(name.value);
      if (n2 && n2 !== name.value) name.value = n2;
      validate();
    });
    const toggleCatch = () => {
      const on = !catchAll.classList.contains('is-on');
      catchAll.classList.toggle('is-on', on);
      catchAll.setAttribute('aria-checked', String(on));
      validate();
      vibrate(4);
    };
    catchAll.addEventListener('click', toggleCatch);
    catchAll.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); toggleCatch(); } });
    validate();

    const submit = async () => {
      if (!validate()) { name.focus(); return; }
      saveBtn.disabled = true;
      try {
        const r = await api.post('/api/addresses/domains', {
          name: cleaned, label: label.value.trim(), catch_all: catchAll.classList.contains('is-on'),
        });
        toast(t('saved'), 'ok', 1400);
        vibrate(10);
        m.close();
        onDone();
        // the moment it exists, the connect wizard takes over —
        // that is where the real guide lives
        openDomainWizard(r.domain, { onDone, onExit: onDone });
      } catch (e) {
        saveBtn.disabled = false;
        name.classList.add('is-invalid'); name.setAttribute('aria-invalid', 'true');
        clear(err).append(icon('x'), h('span', {}, errText(e)));
        name.focus();
      }
    };
    saveBtn.addEventListener('click', submit);
    name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });

    const m = modal({
      title: t('addDomain'), iconName: 'globe', wide: true,
      body: [
        h('div', { class: 'adddom' },
          h('div', { class: 'adddom__intro' }, icon('info'),
            h('div', {}, h('b', {}, t('addDomIntroT')), h('span', {}, t('addDomIntroD')))),
          h('div', { class: 'st-ident__field' },
            h('label', {}, t('addDomNameLabel'), h('span', { class: 'st-ident__req' }, '*')),
            name,
            h('div', { class: 'st-ident__hint', id: 'adddom-name-hint' }, t('addDomNameHelp')),
            err),
          h('div', { class: 'adddom__preview' },
            h('div', { class: 'adddom__pv-t' }, icon('mail'), h('span', {}, t('addDomPreview'))),
            pvMail, pvSub),
          h('div', { class: 'st-ident__field' },
            h('label', {}, t('label')), label,
            h('div', { class: 'st-ident__hint' }, t('addDomLabelHelp'))),
          h('div', { class: 'set-row set-row--card adddom__catch' },
            h('div', {}, h('div', { class: 'set-row__t' }, t('catchAll')), h('div', { class: 'set-row__d' }, t('addDomCatchHelp'))),
            catchAll),
          h('div', { class: 'adddom__next' }, icon('zap'), h('span', {}, t('addDomNextD'))),
        ),
      ],
      footer: [
        h('button', { class: 'btn btn--ghost', onclick: () => m.close() }, t('cancel')),
        saveBtn,
      ],
    });
  }

  // v3.1.5 — the full dossier of one domain, in one place: the lifecycle
  // facts, the live DNS truth from a real resolver, and a diagnosis list
  // that names every problem together with its fix — the way a pro control
  // panel does it, not a guessing game.
  function domainDetails(d) {
    const unfinished = d.status === 'draft' || d.status === 'verifying';
    const fact = (icn, k, v) => h('div', { class: 'dom-fact' },
      h('span', { class: 'dom-fact__icn' }, icon(icn)),
      h('div', {}, h('div', { class: 'dom-fact__k' }, k), h('div', { class: 'dom-fact__v' }, v)));

    const facts = h('div', { class: 'dom-details__facts' },
      fact('mail', t('addressesN'), String(d.address_count ?? 0)),
      fact('clock', t('lastMail'), d.last_mail ? timeAgo(d.last_mail, t) : '—'),
      fact('zap', t('active'), d.active ? t('switchOn') : t('switchOff')),
      fact('users', t('catchAll'), d.catch_all ? t('switchOn') : t('switchOff')));

    // ---- live DNS, straight from the resolver (auto-runs once)
    let lastCheck = null;
    const dnsBox = h('div', { class: 'dom-details__dns' }, h('div', { class: 'small muted', style: { padding: '6px 2px' } }, t('loading')));
    const dnsBtn = h('button', { class: 'btn btn--sm', onclick: () => runDns(true) }, icon('refresh'), t('gateRecheck'));

    async function runDns(manual) {
      dnsBtn.disabled = true;
      clear(dnsBox).append(h('div', { class: 'small muted', style: { padding: '6px 2px' } }, t('loading')));
      let r;
      try { r = await api.get(`/api/addresses/domains/${d.id}/dns-check`); }
      catch (e) {
        clear(dnsBox).append(h('div', { class: 'dns-line is-bad' }, h('span', { class: 'dns-line__icn' }, icon('x')), h('div', {}, h('b', {}, t('error')), h('span', { class: 'small muted' }, errText(e)))));
        dnsBtn.disabled = false;
        return;
      }
      lastCheck = r.check;
      drawDns();
      drawDiag();
      dnsBtn.disabled = false;
      if (manual) toast(t('dnsCheckNote'), 'ok', 1600);
    }

    function drawDns() {
      const c = lastCheck;
      clear(dnsBox);
      if (!c) return;
      dnsBox.append(dnsCheckResult(c, { records: false }));
    }

    // ---- the diagnosis list: deterministic findings from the server's real
    // rows (v3.2.5), then the live DNS verdicts — every line names its fix
    const diag = h('div', { class: 'dom-details__diag' });
    function drawDiag() {
      clear(diag).append(h('div', { class: 'small muted', style: { padding: '6px 2px' } }, t('loading')));
      const v = (ok, txt, fix, warn) => diag.append(h('div', { class: `diag-line ${ok === true ? 'is-ok' : ok === null || warn ? 'is-warn' : 'is-bad'}` },
        h('span', { class: 'diag-line__icn' }, icon(ok === true ? 'check' : warn || ok === null ? 'info' : 'x')),
        h('div', {}, h('b', {}, txt), fix ? h('span', { class: 'small muted' }, fix) : '')));
      const faNums = (s) => lang === 'fa' ? String(s).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[+d]) : String(s);
      api.get(`/api/addresses/domains/${d.id}/diagnostics`).then((r) => {
        clear(diag);
        if (!r?.ok) { v(null, t('error'), '', true); return; }
        for (const it of (r.items ?? [])) {
          let txt = t(it.code) || it.code;
          if (it.params) {
            for (const [k, val] of Object.entries(it.params)) {
              txt = txt.replaceAll(`{${k}}`, k === 'n' && lang === 'fa' ? faNums(val) : String(val));
            }
          }
          v(it.level === 'ok', txt, '', it.level !== 'ok');
        }
        // the live DNS verdicts ride below the row facts
        if (lastCheck) {
          v(lastCheck.mx_ok && lastCheck.mx_cloudflare, t('diagMx'), lastCheck.mx_ok && lastCheck.mx_cloudflare ? '' : t('diagMxFix'));
          v(lastCheck.spf_ok && lastCheck.spf_cloudflare, t('diagSpf'), lastCheck.spf_ok && lastCheck.spf_cloudflare ? '' : t('diagSpfFix'));
        }
      }).catch(() => { clear(diag); v(null, t('error'), '', true); });
    }
    drawDiag();

    // ---- the exact records a healthy domain carries (copyable per value)
    const rec = h('div', { class: 'dom-details__rec' }, domainGuide({ name: d.name }));

    const m = modal({
      wide: true,
      title: `${t('domDetails')} — ${d.name}`, iconName: 'globe',
      body: [
        facts,
        h('div', { class: 'dom-details__sec' },
          h('div', { class: 'row', style: { justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' } },
            h('h4', { style: { margin: 0, fontSize: '13.5px' } }, icon('zap'), ' ', t('dnsLiveT')), dnsBtn),
          dnsBox),
        h('div', { class: 'dom-details__sec' },
          h('h4', { style: { margin: '0 0 6px', fontSize: '13.5px' } }, icon('life'), ' ', t('diagT')),
          diag),
        rec,
      ],
      footer: [
        unfinished ? h('button', { class: 'btn btn--primary', onclick: () => { m.close(); continueWizard(d); } }, icon('zap'), t('domContinue')) : '',
        h('span', { style: { flex: '1' } }),
        h('button', { class: 'btn btn--ghost', onclick: () => m.close() }, t('done')),
      ],
    });
    runDns(false);
  }

  // the live reality-check: the worker asks a real resolver (DNS-over-HTTPS)
  // whether MX and SPF actually exist right now — no guessing, no refresh
  function dnsCheckModal(d) {
    const box = h('div', { class: 'dns-check' }, h('div', { class: 'small muted', style: { padding: '10px 2px' } }, t('loading')));
    const reBtn = h('button', { class: 'btn', type: 'button', onclick: () => run() }, icon('refresh'), t('gateRecheck'));
    const m = modal({
      wide: true,
      title: `${t('dnsCheckT')} — ${d.name}`, iconName: 'zap',
      body: [box],
      footer: [
        reBtn,
        h('button', { class: 'btn btn--primary', onclick: () => m.close() }, t('done')),
      ],
    });

    async function run() {
      reBtn.disabled = true;
      clear(box).append(h('div', { class: 'small muted', style: { padding: '10px 2px' } }, t('loading')));
      let r;
      try { r = await api.get(`/api/addresses/domains/${d.id}/dns-check`); }
      catch (e) {
        clear(box).append(h('div', { class: 'dns-line is-bad' }, h('span', { class: 'dns-line__icn' }, icon('x')), h('div', {}, h('b', {}, t('error')), h('span', { class: 'small muted' }, errText(e)))));
        reBtn.disabled = false;
        return;
      }
      clear(box).append(dnsCheckResult(r.check));
      reBtn.disabled = false;
    }
    run();
  }

  function dnsModal(domain) {
    const m = modal({
      wide: true,
      title: `${t('dnsGuide')} — ${domain}`, iconName: 'help',
      body: [
        h('div', { class: 'dns-guide__domain' }, icon('globe'), h('b', { class: 'ltr' }, domain)),
        domainGuide({ name: domain }),
      ],
      footer: [h('button', { class: 'btn', onclick: () => m.close() }, t('cancel'))],
    });
  }

  function step(text) {
    return h('div', { class: 'step-row' }, h('span', { class: 'step-row__num' }, '•'), h('div', { class: 'step-row__body' }, h('p', {}, text)));
  }

  function routingHelp() {
    return h('details', { class: 'guide' },
      h('summary', {}, icon('info'), lang === 'fa' ? 'چطور چند دامنه اضافه کنم؟' : 'How do I add multiple domains?'),
      h('p', { class: 'small muted' },
        lang === 'fa'
          ? 'هر دامنه (یا ساب‌دامنه) باید روی همان اکانت Cloudflare ثبت باشد. برای هر کدام سه قدم کافی است: ۱) Email Routing را روشن کن ۲) دامنه را همین‌جا اضافه کن ۳) ویزارد وصل‌کردن را تا تأیید جلو ببر. اگر وسط کار ببینی و بروی، ثبتِ ناتمام در همین صفحه می‌ماند و از همان‌جا ادامه پیدا می‌کند؛ تا وقتی کامل نشده، برایش صندوق ساخته نمی‌شود. بعد از تأیید هم دکمهٔ «بررسی DNS» روی هر کارت، سلامت رکوردها را زنده نشان می‌دهد.'
          : 'Each domain (or subdomain) must live on your Cloudflare account. Three steps per domain: 1) enable Email Routing, 2) add the domain here, 3) walk the connect wizard through verification. Leave mid-way and the unfinished registration stays right here, resuming where it stopped — mailboxes stay locked until it completes. After verification, each card’s “DNS check” button shows the live health of its records.'));
  }

  await load();
}
