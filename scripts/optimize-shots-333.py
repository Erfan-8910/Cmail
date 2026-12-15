#!/usr/bin/env python3
# Cmail v3.3.3 — bring the new sending-room shots into docs/img at the
# house style: retina-ish width 1440, PNG optimized.
from PIL import Image
import os

os.chdir('/home/z/my-project/cmail')

def save(src, dst, width=1440, quality=None):
    im = Image.open(src).convert('RGB')
    if im.width > width:
        h = round(im.height * width / im.width)
        im = im.resize((width, h), Image.LANCZOS)
    im.save(dst, 'PNG', optimize=True)
    print(dst, im.size, f'{os.path.getsize(dst)/1024:.0f} KB')

save('/tmp/render/sending-fa-top.png', 'docs/img/fa/sending.png')
save('/tmp/render/sending-fa-deliv.png', 'docs/img/fa/sending-deliverability.png', width=1280)
save('/tmp/render/sending-en-top.png', 'docs/img/en/sending.png')
save('/tmp/render/compose-fa.png', 'docs/img/fa/compose-via.png')
