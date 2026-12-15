// Cmail — outgoing email via HTTP providers (Brevo / Resend)
import type { Env } from './util';
import { getSetting, getSettings, openText } from './util';

export type SendResult = { ok: true; id?: string } | { ok: false; error: string };

// v3.3.2 — a sending identity: one provider account + one API key + one
// sender email. The composer may only use mailboxes whose DOMAIN matches a
// stored identity — that is the provider's own rule (an unregistered sender
// domain is exactly what made the provider answer 422 while the user stared
// at a "the email form is wrong" toast). Many identities, many domains.
export type SendingIdentity = {
  id: string;
  provider: 'brevo' | 'resend';
  api_key: string; // sealed 'v1.…' at rest — opened only at call time
  from_email: string;
  from_name: string;
};

export function domainOf(addr: string): string {
  return String(addr).split('@')[1]?.trim().toLowerCase() ?? '';
}

// identities are the source of truth; the four legacy single-sender settings
// keep working — an instance set up before 3.3.2 answers as one identity
// until the settings page saves the list for the first time.
export async function getIdentities(env: Env): Promise<SendingIdentity[]> {
  const raw = await getSetting(env, 'sending_identities');
  if (raw) {
    try {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        return (arr as Record<string, unknown>[])
          .map((x, i) => ({
            id: typeof x.id === 'string' && x.id ? x.id.slice(0, 40) : `ident_${i + 1}`,
            provider: x.provider === 'resend' ? 'resend' : 'brevo',
            api_key: typeof x.api_key === 'string' ? x.api_key.slice(0, 400) : '',
            from_email: typeof x.from_email === 'string' ? x.from_email.trim().toLowerCase().slice(0, 120) : '',
            from_name: typeof x.from_name === 'string' ? x.from_name.slice(0, 60) : 'Cmail',
          }));
      }
    } catch { /* a broken list falls back to the legacy four below */ }
  }
  const cfg = await getSettings(env, ['sending_provider', 'sending_api_key', 'sending_from_email', 'sending_from_name']);
  const provider = cfg.sending_provider ?? 'none';
  if ((provider === 'brevo' || provider === 'resend') && cfg.sending_api_key && cfg.sending_from_email) {
    return [{
      id: 'ident_legacy',
      provider,
      api_key: cfg.sending_api_key,
      from_email: cfg.sending_from_email.trim().toLowerCase(),
      from_name: cfg.sending_from_name || 'Cmail',
    }];
  }
  return [];
}

// an identity can actually carry a letter only with a key and a sender email
export const identUsable = (i: SendingIdentity): boolean => !!i.api_key && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.from_email);

// v3.1.5 — the provider call gets a hard ceiling: a hanging HTTP connection
// used to pin the composer's spinner forever. 20s and the attempt is over,
// with an honest error instead of an eternal "sending…".
const PROVIDER_TIMEOUT_MS = 20_000;

// v3.3.3 — the letter rides with its own honest paperwork. A well-formed
// Message-ID rooted at the SENDER's domain and an X-Mailer mark go out as
// custom headers — both providers pass them through (Brevo: the `headers`
// object; Resend: the `headers` object). A complete, standard header set is
// one fewer reason for a spam filter to squint at the letter; the other
// reasons (SPF/DKIM/DMARC at the DNS, warmed reputation) are explained in
// the settings pane's deliverability card.
function smtpHeaders(fromEmail: string): Record<string, string> {
  const host = domainOf(fromEmail) || 'localhost';
  const token = `${Date.now().toString(36)}.${Math.random().toString(36).slice(2, 10)}`;
  return {
    'Message-ID': `<${token}@${host}>`,
    'X-Mailer': 'Cmail — self-hosted on Cloudflare Workers',
  };
}

// plain text still deserves a real letter shape — a styled block that wraps
// and breathes, not a bare <pre> strip (v3.1.5)
function textToHtml(text: string): string {
  return `<div style="font:14px/1.85 -apple-system,'Segoe UI',Tahoma,sans-serif;color:#1f2937;white-space:pre-wrap;max-width:640px">${escapeHtml(text)}</div>`;
}

// since v3.1.0 the provider key is stored SEALED (AES-GCM). Legacy plaintext
// values keep working — and get sealed on the next settings save.
async function sendingKey(env: Env, stored: string): Promise<string> {
  if (!stored) return '';
  if (stored.startsWith('v1.')) {
    try { return await openText(env, stored); } catch { return ''; }
  }
  return stored;
}

export async function sendViaProvider(
  env: Env,
  opts: { to: string; toName?: string; cc?: string[]; bcc?: string[]; subject: string; text: string; html?: string; replyTo?: string;
          attachments?: { filename: string; content_type: string; content_b64: string }[] },
  ident?: SendingIdentity | null,
): Promise<SendResult> {
  // v3.3.2 — the identity that matched the composer's mailbox domain carries
  // the letter; without one the legacy single-sender settings still answer.
  let provider: string;
  let apiKey: string;
  let fromEmail: string;
  let fromName: string;
  if (ident) {
    provider = ident.provider;
    apiKey = await sendingKey(env, ident.api_key);
    fromEmail = ident.from_email;
    fromName = ident.from_name || 'Cmail';
  } else {
    const cfg = await getSettings(env, ['sending_provider', 'sending_api_key', 'sending_from_email', 'sending_from_name']);
    provider = cfg.sending_provider ?? 'none';
    apiKey = await sendingKey(env, cfg.sending_api_key ?? '');
    fromEmail = cfg.sending_from_email ?? '';
    fromName = cfg.sending_from_name ?? 'Cmail';
  }

  if (provider === 'none') return { ok: false, error: 'sending_not_configured' };
  if (!apiKey || !fromEmail) return { ok: false, error: 'sending_not_configured' };

  // v3.2.0 — attachments ride along: base64 payloads accepted by both
  // provider APIs (Brevo: attachment[{name,content}], Resend:
  // attachments[{filename,content}]). The stored copy in D1 keeps the
  // original content-type so the reader's download row stays honest.
  // v3.2.5 — the payload slice finally matches the compose budget (20):
  // the old .slice(0, 4) silently dropped files 5-20 AFTER the server had
  // validated, stored and charged for them — stored but never delivered.
  const atts = (opts.attachments ?? []).filter((a) => a && a.content_b64).slice(0, 20);
  const ccList = (opts.cc ?? []).filter(Boolean).slice(0, 10);
  const bccList = (opts.bcc ?? []).filter(Boolean).slice(0, 10);

  try {
    if (provider === 'brevo') {
      const res = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          sender: { email: fromEmail, name: fromName },
          to: [{ email: opts.to, name: opts.toName ?? opts.to }],
          ...(ccList.length ? { cc: ccList.map((email) => ({ email })) } : {}),
          ...(bccList.length ? { bcc: bccList.map((email) => ({ email })) } : {}),
          subject: opts.subject,
          textContent: opts.text,
          htmlContent: opts.html || textToHtml(opts.text),
          replyTo: opts.replyTo ? { email: opts.replyTo } : undefined,
          headers: smtpHeaders(fromEmail),
          attachment: atts.length ? atts.map((a) => ({ name: a.filename, content: a.content_b64 })) : undefined,
        }),
        signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        return { ok: false, error: `brevo_${res.status}: ${body.slice(0, 300)}` };
      }
      const data = await res.json<{ messageId?: string }>();
      return { ok: true, id: data.messageId };
    }

    if (provider === 'resend') {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          from: fromName ? `${fromName} <${fromEmail}>` : fromEmail,
          to: [opts.to],
          ...(ccList.length ? { cc: ccList } : {}),
          ...(bccList.length ? { bcc: bccList } : {}),
          subject: opts.subject,
          text: opts.text,
          html: opts.html || textToHtml(opts.text),
          reply_to: opts.replyTo,
          headers: smtpHeaders(fromEmail),
          attachments: atts.length ? atts.map((a) => ({ filename: a.filename, content: a.content_b64 })) : undefined,
        }),
        signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        return { ok: false, error: `resend_${res.status}: ${body.slice(0, 300)}` };
      }
      const data = await res.json<{ id?: string }>();
      return { ok: true, id: data.id };
    }

    return { ok: false, error: 'unknown_provider' };
  } catch (e) {
    return { ok: false, error: `network: ${(e as Error).message.slice(0, 200)}` };
  }
}

export async function testProvider(env: Env, to: string, ident?: SendingIdentity | null): Promise<SendResult> {
  return sendViaProvider(env, {
    to,
    subject: '✉️ Cmail — test message',
    text: 'This is a test message from your Cmail instance. If you received it, outgoing mail works!',
    html: '<div style="font:15px/1.7 sans-serif">This is a <b>test message</b> from your Cmail instance.<br>If you received it, outgoing mail works! ✉️</div>',
  }, ident);
}

// ---------- v3.3.2 — the API check: look the provider in the eye ----------
// the user asked to SEE the truth with their own eyes: does the key open the
// account, and is the sender email / its domain actually registered there?
// Both providers answer over their own read endpoints — no letter is sent.
export type CheckResult = {
  ran: boolean;            // the provider was actually reached and answered
  provider: string;
  key_valid: boolean;      // the key opened the account (2xx)
  registered: boolean;     // the sender email / its domain is known to the provider
  items: { label: string; state: string }[]; // what the provider listed — shown as-is
  detail?: string;         // why the check could not run, trimmed
};

const CHECK_TIMEOUT_MS = 15_000;

function parseBrevoSenders(data: unknown): { email: string; verified: boolean }[] {
  const list = (data as { senders?: unknown[] })?.senders;
  if (!Array.isArray(list)) return [];
  return list.map((s) => {
    const x = s as { email?: string; verified?: boolean; activated?: boolean };
    return { email: String(x.email ?? '').toLowerCase(), verified: x.verified === true || x.activated === true };
  }).filter((s) => s.email);
}

function parseResendDomains(data: unknown): { name: string; verified: boolean }[] {
  const list = (data as { data?: unknown[] })?.data;
  if (!Array.isArray(list)) return [];
  return list.map((d) => {
    const x = d as { name?: string; status?: string };
    return { name: String(x.name ?? '').toLowerCase(), verified: String(x.status ?? '') === 'verified' };
  }).filter((d) => d.name);
}

export async function checkIdentity(env: Env, ident: SendingIdentity, typedKey?: string): Promise<CheckResult> {
  const provider = ident.provider;
  const key = typedKey ? typedKey.trim() : await sendingKey(env, ident.api_key);
  const base: CheckResult = { ran: false, provider, key_valid: false, registered: false, items: [] };
  if (!key) return { ...base, detail: 'no_key' };
  try {
    if (provider === 'brevo') {
      const res = await fetch('https://api.brevo.com/v3/senders', {
        headers: { 'api-key': key, accept: 'application/json' },
        signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        if (res.status === 401 || res.status === 403) return { ...base, ran: true, detail: `brevo_${res.status}` };
        return { ...base, detail: `brevo_${res.status}: ${body.slice(0, 200)}` };
      }
      const senders = parseBrevoSenders(await res.json());
      const target = ident.from_email.toLowerCase();
      return {
        ran: true, provider, key_valid: true,
        registered: senders.some((s) => s.email === target && s.verified),
        items: senders.slice(0, 12).map((s) => ({ label: s.email, state: s.verified ? 'verified' : 'pending' })),
      };
    }
    if (provider === 'resend') {
      const res = await fetch('https://api.resend.com/domains', {
        headers: { Authorization: `Bearer ${key}`, accept: 'application/json' },
        signal: AbortSignal.timeout(CHECK_TIMEOUT_MS),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        if (res.status === 401 || res.status === 403) return { ...base, ran: true, detail: `resend_${res.status}` };
        return { ...base, detail: `resend_${res.status}: ${body.slice(0, 200)}` };
      }
      const domains = parseResendDomains(await res.json());
      const target = domainOf(ident.from_email);
      return {
        ran: true, provider, key_valid: true,
        registered: domains.some((d) => d.name === target && d.verified),
        items: domains.slice(0, 12).map((d) => ({ label: d.name, state: d.verified ? 'verified' : 'pending' })),
      };
    }
    return { ...base, detail: 'unknown_provider' };
  } catch (e) {
    return { ...base, detail: `network: ${(e as Error).message.slice(0, 150)}` };
  }
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
