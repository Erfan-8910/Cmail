// Cmail v3.3.1 — visual proof of the rebuilt island: closed pill + open card.
import { chromium } from 'playwright';

const BASE = 'http://127.0.0.1:8787';
const sr = 8000, n = 100;
const hdr = Buffer.alloc(44);
hdr.write('RIFF', 0); hdr.writeUInt32LE(36 + n, 4); hdr.write('WAVE', 8);
hdr.write('fmt ', 12); hdr.writeUInt32LE(16, 16); hdr.writeUInt16LE(1, 20); hdr.writeUInt16LE(1, 22);
hdr.writeUInt32LE(sr, 24); hdr.writeUInt32LE(sr, 28); hdr.writeUInt16LE(1, 32); hdr.writeUInt16LE(8, 34);
hdr.write('data', 36); hdr.writeUInt32LE(n, 40);
const wav = 'data:audio/wav;base64,' + Buffer.concat([hdr, Buffer.alloc(n, 128)]).toString('base64');

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1180, height: 760 }, locale: 'fa-IR' });
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.waitForTimeout(700);

await page.evaluate(async (wav) => {
  const m = await import('/assets/js/player.js?v=shot');
  m.playTrack({
    url: wav, title: 'آهنگِ کنفرانس.mp3', subtitle: 'نامهٔ علی · امروز',
    mail: { from: 'علی · ali@test.local', subject: 'فایل صوتی کنفرانس', date: Date.now() },
  });
}, wav);
await page.waitForTimeout(900);
await page.screenshot({ path: '/tmp/render/island-closed.png' });

await page.evaluate(() => document.getElementById('audio-island').querySelector('.island__mini').click());
await page.waitForTimeout(600);
await page.screenshot({ path: '/tmp/render/island-open.png' });

// a phone viewport — the pill must stay a pill
const phone = await browser.newPage({ viewport: { width: 390, height: 780 }, locale: 'fa-IR' });
await phone.goto(BASE, { waitUntil: 'networkidle' });
await phone.waitForTimeout(600);
await phone.evaluate(async (wav) => {
  const m = await import('/assets/js/player.js?v=shot');
  m.playTrack({ url: wav, title: 'یک عنوانِ نسبتاً بلند برای آهنگ.mp3', subtitle: 'صندوق موقت' });
}, wav);
await phone.waitForTimeout(900);
await phone.screenshot({ path: '/tmp/render/island-phone.png' });

await browser.close();
console.log('shots saved');
