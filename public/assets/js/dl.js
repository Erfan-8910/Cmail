// Cmail — the honest download pipeline (v3.2.6).
// The old way handed the browser a bare <a href download> and prayed: in
// several real-world places (in-app webviews that hand the navigation to an
// external browser without the session cookie, dead sessions, odd webview
// download managers) what landed in the Downloads folder was a useless file —
// a JSON error body, or a nameless fragment named after the attachment id.
// The pipeline answers all of it with one ordered ritual:
//   1. fetch() with same-origin credentials — the session always rides along
//   2. refuse everything that is not the file itself (ok + content-type guard)
//   3. name the file from the server's RFC 5987 content-disposition, with a
//      content-type-derived extension fallback — never a nameless blob
//   4. save through an object URL in a synthetic click, then revoke it
//   5. fall back to the plain navigation when Blob URLs are unavailable
// Every surface that can save a file rides this: the player, the attachment
// cards, the lightbox and the video/pdf/text viewers.
import { t } from './i18n.js';
import { toast, vibrate } from './ui.js';

// content families → extension, for the rare body without a disposition name
const EXT_OF = {
  'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/webm': 'weba',
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif',
  'application/pdf': 'pdf', 'text/plain': 'txt', 'application/zip': 'zip',
};

const parseDispositionName = (res) => {
  try {
    const cd = res.headers.get('content-disposition') ?? '';
    const star = cd.match(/filename\*=UTF-8''([^;]+)/i);   // RFC 5987 — Persian names survive
    if (star) return decodeURIComponent(star[1].trim());
    const plain = cd.match(/filename="?([^";]+)"?/i);
    if (plain) return plain[1].trim();
  } catch { /* a header the platform hides — fall through */ }
  return '';
};

const extFor = (ct, name) => {
  if (/\.[a-z0-9]{1,5}$/i.test(name)) return '';             // name already carries one
  const base = String(ct ?? '').toLowerCase().split(';')[0].trim();
  return EXT_OF[base] ? `.${EXT_OF[base]}` : '';
};

const safeName = (n) => String(n ?? '').replace(/[\r\n"\\/|:*?<>]+/g, '_').trim() || 'file';

// the save itself: an object URL, one synthetic click, immediate revoke
function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 4000);
}

// download(url, { name, kind }) — the one entry every caller rides.
//  · url   the forced-download twin (?disp=attach), never the inline stream
//  · name  the display name from the attachment row (the server's own
//          disposition name still wins — it is the truth the worker served)
//  · kind  a short label for the toast ('audio' | filename …) — optional
export async function download(url, { name = '', fallbackHref = null } = {}) {
  vibrate(6);
  // Blob-less engines (very old webviews) take the classic road — the honest
  // navigation, whose content-disposition still names the file server-side
  if (typeof URL === 'undefined' || !('createObjectURL' in URL)) {
    const a = document.createElement('a');
    a.href = fallbackHref ?? url;
    a.download = safeName(name);
    document.body.append(a);
    a.click();
    a.remove();
    return;
  }
  let res;
  try {
    res = await fetch(url, { credentials: 'same-origin' });
  } catch {
    toast(t('dlOffline'), 'err', 3000);
    return;
  }
  // a dead session / revoked guest answered JSON, not the file — say so
  // plainly instead of parking a useless .json in the Downloads folder
  const ct = (res.headers.get('content-type') ?? '').toLowerCase();
  if (!res.ok || ct.includes('application/json')) {
    if (res.status === 401 || res.status === 403) {
      window.dispatchEvent(new CustomEvent('cmail:unauthorized'));
      toast(t('dlAuthExpired'), 'err', 4200);
    } else {
      toast(t('dlFailed'), 'err', 3000);
    }
    return;
  }
  try {
    const blob = await res.blob();
    if (!blob.size) { toast(t('dlFailed'), 'err', 3000); return; }
    const served = parseDispositionName(res);
    const finalName = safeName(served || name || 'file') + extFor(ct, served || name || '');
    saveBlob(blob, finalName);
    const mb = blob.size >= 1_048_576
      ? `${(blob.size / 1_048_576).toFixed(1)} MB`
      : `${Math.max(1, Math.round(blob.size / 1024))} KB`;
    toast(`${finalName} · ${mb}`, 'ok', 2600);
  } catch {
    // Blob assembly refused — last resort, the classic navigation
    const a = document.createElement('a');
    a.href = fallbackHref ?? url;
    a.download = safeName(name);
    document.body.append(a);
    a.click();
    a.remove();
  }
}
