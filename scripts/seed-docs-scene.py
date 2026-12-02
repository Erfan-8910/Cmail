#!/usr/bin/env python3
"""Cmail docs demo world — seeds the local dev DB with the letters the
screenshot scenes need (a music letter with a real mp3, a video letter, a
photo album, and a plain inbox filler). Idempotent per letter id."""
import glob
import base64
import sqlite3
import struct
import time
import zlib

DB = [d for d in glob.glob('.wrangler/state/v3/d1/miniflare-D1DatabaseObject/*.sqlite') if not d.endswith('db.sqlite')][0]
con = sqlite3.connect(DB, timeout=15)


def png(w, h):
    def chunk(t, d):
        c = t + d
        return struct.pack('>I', len(d)) + c + struct.pack('>I', zlib.crc32(c) & 0xffffffff)
    rows = b''
    for y in range(h):
        rows += b'\x00' + bytes(v for x in range(w) for v in ((x * 3 + y * 2) % 256, (y * 5) % 256, 150))
    return (b'\x89PNG\r\n\x1a\n'
            + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(rows)) + chunk(b'IEND', b''))


uid = con.execute("SELECT id FROM users WHERE username='erfan'").fetchone()
if not uid:
    raise SystemExit('run scripts/bootstrap-dev.sh first (erfan missing)')
uid = uid[0]
aid = con.execute("SELECT id, address FROM addresses WHERE user_id=? LIMIT 1", (uid,)).fetchone()
aid = aid[0]
now = int(time.time() * 1000)

tone = base64.b64encode(open('/tmp/render/tone.mp3', 'rb').read()).decode()
clip = base64.b64encode(open('/tmp/render/clip.mp4', 'rb').read()).decode()
p1 = base64.b64encode(png(640, 420)).decode()
p2 = base64.b64encode(png(580, 400)).decode()

letters = [
    ('em_music_scene', 'Midnight Radio', 'radio@studio.fm', 'The midnight session — 6 min', 'voice note', [
        ('midnight-session.mp3', 'audio/mpeg', tone),
    ]),
    ('em_video_scene', 'Camera Roll', 'film@camera.io', 'Sunset clip from the weekend', 'video clip', [
        ('sunset-clip.mp4', 'video/mp4', clip),
    ]),
    ('em_album_scene', 'Album', 'photos@album.io', 'Two photos from the trip', 'photos', [
        ('valley-01.png', 'image/png', p1),
        ('valley-02.png', 'image/png', p2),
    ]),
]
filler = [
    ('em_f1', 'Cmail Weekly', 'weekly@cmail.dev', 'This week in your panel', 'digest'),
    ('em_f2', 'Cloudflare', 'noreply@cloudflare.com', 'Your Worker usage report', 'report'),
    ('em_f3', 'Old Friend', 'sara@letters.net', 'Long time no write', 'hello'),
]

for em, frm, faddr, subj, prev in filler:
    con.execute("INSERT OR IGNORE INTO emails (id, address_id, user_id, from_name, from_addr, to_addr, subject, preview, size, is_read, received_at, direction) VALUES (?,?,?,?,?,?,?, '...', 900, 1, ?, 'in')",
                (em, aid, uid, frm, faddr, 'you@probe.dev', subj, now - 86400_000))

for em, frm, faddr, subj, prev, atts in letters:
    con.execute("INSERT OR REPLACE INTO emails (id, address_id, user_id, from_name, from_addr, to_addr, subject, preview, text_body, size, is_read, received_at, direction) VALUES (?,?,?,?,?,?,?, ?, 'A small scene letter for the docs gallery.', ?, 0, ?, 'in')",
                (em, aid, uid, frm, faddr, 'you@probe.dev', subj, prev, len(''.join(a[2] for a in atts)) // 4, now - 60_000))
    con.execute("DELETE FROM attachments WHERE email_id=?", (em,))
    for n, (fn, ct, b64) in enumerate(atts):
        con.execute("INSERT INTO attachments (id, email_id, filename, content_type, size, content_b64, chunks, content_id) VALUES (?,?,?,?,?,?,0,NULL)",
                    (f'att_{em}_{n}', em, fn, ct, len(b64) * 3 // 4, b64))

con.commit()
print('demo world ready:', [l[0] for l in letters])
