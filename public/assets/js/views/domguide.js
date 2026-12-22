// Cmail — the domain connection guide (v3.3.4 round 3)
// One shared, exact source of truth for adding, connecting and checking a
// domain: the add-domain modal, the connect wizard, the DNS guide modal and
// the domain dossier all read from here, so the words never drift apart.
import { h, icon, copyText, toast } from '../ui.js';
import { t } from '../i18n.js';

// the four records a healthy Cmail domain carries, exactly as Cloudflare
// writes them for Email Routing
export const DNS_ROWS = [
  { type: 'MX', name: '@', value: 'route1.mx.cloudflare.net', priority: '10' },
  { type: 'MX', name: '@', value: 'route2.mx.cloudflare.net', priority: '20' },
  { type: 'MX', name: '@', value: 'route3.mx.cloudflare.net', priority: '30' },
  { type: 'TXT', name: '@', value: 'v=spf1 include:_spf.mx.cloudflare.net ~all', priority: '' },
];

export const SPF_VALUE = 'v=spf1 include:_spf.mx.cloudflare.net ~all';

// turns whatever the user pasted (a full URL, a trailing slash, capitals,
// spaces) into the bare lower-case hostname; never throws
export function normalizeDomain(raw) {
  let s = String(raw ?? '').trim().toLowerCase();
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');   // drop https:// or any scheme
  s = s.replace(/^\/+/, '');
  s = s.replace(/[/?#].*$/, '');                 // drop path, query, hash
  s = s.replace(/:\d+$/, '');                    // drop a port
  s = s.replace(/^\*\./, '');                    // drop a wildcard prefix
  s = s.replace(/^www\./, '');                   // www is not a mail host
  s = s.replace(/\.+$/, '').replace(/^\.+/, '');
  s = s.replace(/\s+/g, '');
  return s;
}

// a strict hostname check: two or more labels, Latin letters/digits/hyphens,
// no leading or trailing hyphen, a real TLD, 253 characters at most
export function isValidDomain(name) {
  const s = String(name ?? '');
  if (!s || s.length > 253) return false;
  if (!/^(?=.{3,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(s)) return false;
  return true;
}

// one small copy button per value — the whole point of exact records
export function copyValue(text, label) {
  return h('button', {
    class: 'icon-btn dns-copy', type: 'button', title: label || t('copy'), 'aria-label': label || t('copy'),
    onclick: async (e) => {
      e?.stopPropagation?.();
      try { await copyText(text); toast(t('copied'), 'ok', 1300); } catch { toast(t('error'), 'err'); }
    },
  }, icon('copy'));
}

// the records card: type badge, name, priority, value and its own copy key
export function dnsRecordsCard({ title = t('dnsRecordsT') } = {}) {
  const rows = DNS_ROWS.map((r) => h('div', { class: `dns-rec ${r.type === 'TXT' ? 'dns-rec--txt' : ''}` },
    h('div', { class: 'dns-rec__top' },
      h('span', { class: `dns-badge dns-badge--${r.type.toLowerCase()}` }, r.type),
      h('span', { class: 'dns-rec__k' }, t('dnsColName')),
      h('code', { class: 'dns-rec__name ltr' }, r.name),
      r.priority
        ? h('span', { class: 'dns-rec__prio' },
            h('span', { class: 'dns-rec__k' }, t('dnsColPriority')),
            h('code', { class: 'ltr' }, r.priority))
        : null),
    h('div', { class: 'dns-rec__valrow' },
      h('div', { class: 'dns-rec__val' },
        h('span', { class: 'dns-rec__k' }, t('dnsColValue')),
        h('code', { class: 'dns-rec__value ltr' }, r.value)),
      copyValue(r.value, `${t('copy')} ${r.type}`))));
  return h('div', { class: 'dns-card' },
    h('div', { class: 'dns-card__head' }, icon('server'), h('span', {}, title)),
    h('div', { class: 'dns-card__rows' }, ...rows),
    h('p', { class: 'dns-card__note' }, icon('info'), h('span', {}, t('domGuideRecNote'))));
}

// the full step-by-step guide: what a domain does here, the four Cloudflare
// steps, the exact records, how to check, the three result states and the
// mistakes that cost people the most time
export function domainGuide({ name = '' } = {}) {
  const dash = h('a', { class: 'btn btn--sm dns-guide__link', href: 'https://dash.cloudflare.com', target: '_blank', rel: 'noopener' },
    icon('external'), t('domGuideDash'));
  const step = (n, icn, tk, dk, extra) => h('div', { class: 'dns-step' },
    h('span', { class: 'dns-step__n' }, String(n)),
    h('div', { class: 'dns-step__body' },
      h('div', { class: 'dns-step__t' }, icon(icn), h('span', {}, t(tk))),
      h('p', { class: 'dns-step__d' }, t(dk)),
      extra || null));
  return h('div', { class: 'dns-guide' },
    h('div', { class: 'dns-guide__what' },
      h('span', { class: 'dns-guide__icn' }, icon('globe')),
      h('div', {},
        h('div', { class: 'dns-guide__wt' }, t('domGuideWhatT')),
        h('p', { class: 'dns-guide__wd' }, t('domGuideWhatD').replace('{d}', name || 'your-domain.com')))),
    h('div', { class: 'dns-guide__h' }, icon('zap'), h('span', {}, t('domGuideStepsT'))),
    h('div', { class: 'dns-steps' },
      step(1, 'globe', 'domGuideS1T', 'domGuideS1D', h('div', { class: 'dns-guide__row' }, dash)),
      step(2, 'mail', 'domGuideS2T', 'domGuideS2D'),
      step(3, 'shield', 'domGuideS3T', 'domGuideS3D'),
      step(4, 'check', 'domGuideS4T', 'domGuideS4D')),
    h('div', { class: 'dns-guide__h' }, icon('server'), h('span', {}, t('domGuideRecT'))),
    h('p', { class: 'dns-guide__p' }, t('domGuideRecD')),
    dnsRecordsCard({ title: t('dnsRecordsT') }),
    h('div', { class: 'dns-guide__h' }, icon('check'), h('span', {}, t('domGuideCheckT'))),
    h('p', { class: 'dns-guide__p' }, t('domGuideCheckD')),
    h('div', { class: 'dns-states' },
      h('div', { class: 'dns-state is-ok' }, icon('check'),
        h('div', {}, h('b', {}, t('domGuideStateOkT')), h('span', {}, t('domGuideStateOkD')))),
      h('div', { class: 'dns-state is-warm' }, icon('clock'),
        h('div', {}, h('b', {}, t('domGuideStatePendT')), h('span', {}, t('domGuideStatePendD')))),
      h('div', { class: 'dns-state is-bad' }, icon('x'),
        h('div', {}, h('b', {}, t('domGuideStateBadT')), h('span', {}, t('domGuideStateBadD'))))),
    h('div', { class: 'dns-guide__h' }, icon('alarm'), h('span', {}, t('domGuideMistT'))),
    h('ul', { class: 'dns-mistakes' },
      ...[1, 2, 3, 4, 5].map((i) => h('li', {}, h('span', { class: 'dns-mistakes__icn' }, icon('x')), h('span', {}, t(`domGuideM${i}`))))));
}

// one shared renderer for a live DNS check result: green banner, per-record
// verdicts, the fix list when something is wrong, and (optionally) the records
// card so the user can copy the exact value from the same screen
export function dnsCheckResult(c, { records = true } = {}) {
  const check = c ?? {};
  const ok = !!check.mx_cloudflare && !!check.spf_cloudflare;
  const any = !!check.mx_ok || !!check.spf_ok;
  const state = ok ? 'ok' : any ? 'warm' : 'bad';
  const banner = h('div', { class: `dns-result is-${state}` },
    h('span', { class: 'dns-result__icn' }, icon(ok ? 'check' : any ? 'clock' : 'x')),
    h('div', {}, h('b', {}, t(ok ? 'dnsResOkT' : any ? 'dnsResPendT' : 'dnsResBadT')), h('span', {}, t(ok ? 'dnsResOkD' : any ? 'dnsResPendD' : 'dnsResBadD'))));

  const verdict = (good, okTxt, badTxt, warmTxt) => {
    const cls = good ? 'is-ok' : (warmTxt ? 'is-warm' : 'is-bad');
    const headline = good ? okTxt : (warmTxt || badTxt);
    return h('div', { class: `dns-line ${cls}` },
      h('span', { class: 'dns-line__icn' }, icon(good ? 'check' : 'x')),
      h('div', {}, h('b', {}, headline), !good && warmTxt ? h('span', { class: 'small muted' }, badTxt) : ''));
  };

  const found = (labelKey, value, copyLabel) => h('div', { class: 'dns-found' },
    h('span', { class: 'dns-found__k' }, t(labelKey)),
    h('code', { class: 'ltr' }, value),
    copyLabel ? copyValue(value, copyLabel) : null);

  const fixes = [];
  if (!check.mx_cloudflare) {
    fixes.push(h('div', { class: 'dns-fix' },
      h('span', { class: 'dns-fix__n' }, '1'),
      h('div', {}, h('b', {}, t('dnsFixMxT')), h('span', {}, t('dnsFixMxD')))));
  }
  if (!check.spf_cloudflare) {
    fixes.push(h('div', { class: 'dns-fix' },
      h('span', { class: 'dns-fix__n' }, '2'),
      h('div', {}, h('b', {}, t('dnsFixSpfT')), h('span', {}, t('dnsFixSpfD')))));
  }

  return h('div', { class: 'dns-check__res' },
    banner,
    h('div', { class: 'dns-check__verdicts' },
      verdict(!!check.mx_cloudflare, t('dnsMxOk'), t('dnsMxBad'), check.mx_ok ? t('dnsMxOther') : ''),
      check.mx_records?.length ? found('dnsFoundMx', check.mx_records.join('  ·  ')) : null,
      verdict(!!check.spf_cloudflare, t('dnsSpfOk'), t('dnsSpfBad'), check.spf_ok ? t('dnsSpfOther') : ''),
      check.spf_record ? found('dnsFoundSpf', check.spf_record, `${t('copy')} SPF`) : null),
    ok ? null : h('div', { class: 'dns-fixes' },
      h('div', { class: 'dns-fixes__h' }, icon('zap'), h('span', {}, t('dnsFixT'))),
      ...fixes),
    records ? h('div', { class: 'dns-check__recs' }, dnsRecordsCard({ title: t('dnsRecordsT') })) : null,
    h('p', { class: 'small faint dns-check__note' }, icon('info'), h('span', {}, t('dnsCheckNote'))));
}
