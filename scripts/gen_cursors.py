#!/usr/bin/env python3
# Cmail v3.2.9 — the animated cursor wardrobe (APNG generator).
# CSS rasterizes SVG cursors once, so a static SVG can never move. Every
# face below is therefore drawn frame by frame at 4x and downscaled into a
# 32px APNG — Chrome and Firefox play animated APNG cursors natively, the
# first frame degrades gracefully everywhere else. No network, no runtime
# cost: the files ship inside the bundle.
#
#   python3 scripts/gen_cursors.py
# writes public/assets/img/cursors/<id>-<face>.png  (main/hand/busy/press)
import math
import os
from PIL import Image, ImageDraw

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                   'public', 'assets', 'img', 'cursors')
SS = 3                 # supersample factor (128px stage, 32px asset)
S = 32 * SS            # stage size
C = S / 2              # stage center

def ease(t):
    return 0.5 - 0.5 * math.cos(2 * math.pi * t)

def canvas():
    return Image.new('RGBA', (S, S), (0, 0, 0, 0))

def down(frames):
    return [f.resize((32, 32), Image.LANCZOS) for f in frames]

def quant(frames):
    # APNG over one adaptive palette: an 8-frame 32px face lands at a few KB
    # instead of tens — the bundle stays honest about its weight
    pal = frames[0].quantize(colors=128, method=Image.FASTOCTREE)
    out = [pal]
    for f in frames[1:]:
        out.append(f.quantize(palette=pal, dither=Image.NONE))
    return out

def save(frames, name):
    d = os.path.join(OUT, name)
    frames = down(frames)
    frames[0].save(d, save_all=True, append_images=frames[1:],
                   duration=110, loop=0, disposal=1, optimize=True)
    return d

def orb_draw(d, t, hand=False):
    # pulsing glass sphere with a roaming highlight; the hand face adds a
    # slowly rotating dashed ring
    pulse = 0.5 + 0.5 * math.sin(2 * math.pi * t)
    r = (10.5 + 1.1 * pulse) * SS
    glow = int(70 + 60 * pulse)
    d.ellipse([C-r-2.4*SS, C-r-2.4*SS, C+r+2.4*SS, C+r+2.4*SS], fill=(70, 170, 230, glow//3))
    d.ellipse([C-r, C-r, C+r, C+r], fill=(60, 175, 235, 235), outline=(255, 255, 255, 235), width=int(1.5*SS))
    # highlight
    ha = 2.6 * SS
    hy = C - r * 0.45 - 0.8*SS * math.sin(2*math.pi*t)
    hx = C - r * 0.4
    d.ellipse([hx-ha, hy-ha*0.62, hx+ha, hy+ha*0.62], fill=(255, 255, 255, 190))
    if hand:
        rr = r + 3.6 * SS
        for k in range(8):
            a0 = 2*math.pi*k/8 + 2*math.pi*t
            a1 = a0 + 2*math.pi/8 * 0.55
            d.arc([C-rr, C-rr, C+rr, C+rr], math.degrees(a0), math.degrees(a1),
                  fill=(255, 255, 255, 150), width=int(1.2*SS))

def heart_draw(d, t, hand=False):
    # a heartbeat: lub-dub — two quick swells per cycle
    tt = t % 1.0
    pulse = 0.0
    if tt < 0.18: pulse = math.sin(tt/0.18 * math.pi)
    elif tt < 0.36: pulse = 0.7 * math.sin((tt-0.18)/0.18 * math.pi)
    s = 1.0 + 0.13 * pulse
    if hand:
        rr = 13.4 * SS * s
        d.ellipse([C-rr, C-rr, C+rr, C+rr], outline=(255, 255, 255, 120), width=int(1.1*SS))
    pts = []
    for i in range(64):
        a = 2*math.pi*i/64
        # classic heart curve
        x = 16 * math.sin(a)**3
        y = 13 * math.cos(a) - 5*math.cos(2*a) - 2*math.cos(3*a) - math.cos(4*a)
        pts.append((C + x*SS*s*0.78, C - y*SS*s*0.78))
    d.polygon(pts, fill=(232, 52, 109, 235), outline=(255, 255, 255, 225))
    ha = 2.4*SS*s
    d.ellipse([C-5*SS-ha, C-6.5*SS-ha*0.6, C-5*SS+ha, C-6.5*SS+ha*0.6], fill=(255, 255, 255, 170))

def star_draw(d, t, hand=False):
    # a twinkling star: rotation sway + alternating sparkle intensity
    rot = math.sin(2*math.pi*t) * 9
    tw = 0.75 + 0.25 * math.sin(4*math.pi*t + 1.2)
    if hand:
        rr = 13.5 * SS
        d.ellipse([C-rr, C-rr, C+rr, C+rr], outline=(255, 255, 255, 110), width=int(1.1*SS))
    pts = []
    for i in range(10):
        ang = math.pi/5 * i - math.pi/2 + math.radians(rot)
        rr = (13 if i % 2 == 0 else 5.6) * SS
        pts.append((C + rr*math.cos(ang), C + rr*math.sin(ang)))
    col = (240, 175, 45, int(225*tw) + 30)
    d.polygon(pts, fill=col, outline=(255, 255, 255, 225))
    d.ellipse([C-1.9*SS, C-4.2*SS, C+1.9*SS, C-0.4*SS], fill=(255, 255, 255, int(200*tw)))

def paw_draw(d, t, hand=False):
    # a paw that rocks gently, toes squishing alternately (all shapes are
    # placed with their own sway offset — no second canvas, no rotate)
    sway = math.sin(2*math.pi*t) * 1.1*SS
    if hand:
        rr = 13.8 * SS
        d.ellipse([C-rr+sway, C-rr, C+rr+sway, C+rr], outline=(255, 255, 255, 110), width=int(1.1*SS))
    def ellipse_r(cx, cy, rx, ry):
        d.ellipse([cx-rx, cy-ry, cx+rx, cy+ry], fill=(150, 100, 240, 235), outline=(255, 255, 255, 215), width=int(1.1*SS))
    ellipse_r(C+sway, C+3.6*SS, 6.2*SS, 5.2*SS)
    toes = [(-7.0, -4.6), (-2.2, -7.6), (2.6, -7.6), (7.2, -4.4)]
    for i, (dx, dy) in enumerate(toes):
        sq = 1 + 0.14 * math.sin(2*math.pi*t + i*1.4)
        ellipse_r(C+dx*SS+sway, C+dy*SS, 2.5*SS*sq, 3.0*SS*sq)

def gem_draw(d, t, hand=False):
    # a gem whose facets take turns catching the light
    if hand:
        rr = 13.8 * SS
        d.ellipse([C-rr, C-rr, C+rr, C+rr], outline=(255, 255, 255, 110), width=int(1.1*SS))
    ph = 2*math.pi*t
    def shade(i):
        return int(140 + 90 * (0.5 + 0.5*math.sin(ph + i*1.3)))
    top = [(10, 7.6), (22, 7.6)]
    mid = [(26.4, 14.4), (16, 25.4), (5.6, 14.4)]
    pts = [(C+(x-16)*SS, C+(y-16)*SS) for x, y in top + mid]
    # facets: crown triangles + pavilion wedges, each with its own light
    cx1, cy1 = pts[0]; cx2, cy2 = pts[1]
    l1, l2, l3 = pts[2], pts[3], pts[4]
    apex = (C, C + 9.8*SS)
    g1, g2, g3 = shade(0), shade(1), shade(2)
    d.polygon([cx1, cy1, cx2, cy2, l1[0], l1[1], l2[0], l2[1], l3[0], l3[1]], fill=(23, 169, 181, 235), outline=(255, 255, 255, 230))
    d.polygon([cx1, cy1, (cx1+cx2)/2, cy2, apex[0], apex[1], l2[0], l2[1]], fill=(30, g1//2+90, 190, 235))
    d.polygon([cx2, cy2, l1[0], l1[1], apex[0], apex[1]], fill=(15, g2//2+80, 160, 235))
    d.polygon([cx1, cy1, l3[0], l3[1], apex[0], apex[1]], fill=(40, g3//2+100, 200, 235))
    sp = (0.5 + 0.5*math.sin(ph*1.7))
    d.ellipse([C-1.6*SS-2*SS*sp, C-5.6*SS, C-1.6*SS+2*SS*sp, C-2.6*SS], fill=(255, 255, 255, int(180*sp)))

def comet_draw(d, t, hand=False):
    # a comet whose tail breathes while the head glows
    if hand:
        rr = 13.6 * SS
        d.ellipse([C-rr, C-rr, C+rr, C+rr], outline=(255, 255, 255, 100), width=int(1.1*SS))
    wave = 0.6 + 0.4 * math.sin(2*math.pi*t)
    hx, hy = C+6.2*SS, C-5.6*SS
    # the tail: a tapering triangle with a breathing alpha
    tail = [(hx - 1.2*SS, hy + 1.4*SS), (hx - 15*SS*wave - 2*SS, hy + 15.5*SS), (hx + 2.6*SS, hy + 1.6*SS)]
    d.polygon(tail, fill=(47, 216, 194, int(120 + 90*wave)))
    r = 6.6*SS
    glow = int(90 + 70*wave)
    d.ellipse([hx-r-2*SS, hy-r-2*SS, hx+r+2*SS, hy+r+2*SS], fill=(87, 230, 207, glow//3))
    d.ellipse([hx-r, hy-r, hx+r, hy+r], fill=(110, 235, 214, 240), outline=(255, 255, 255, 235), width=int(1.5*SS))
    d.ellipse([hx-2*SS, hy-2.4*SS, hx+0.6*SS, hy+0.2*SS], fill=(255, 255, 255, 210))

# every design: (drawer, hotspots). main/hand keep the design's own pointer
# tip; busy and press stay exactly on it so the pointer never jumps.
DESIGNS = [
    ('orb',   orb_draw,   (16, 16), (16, 16)),
    ('heart', heart_draw, (16, 11), (16, 11)),
    ('star',  star_draw,  (16, 14), (16, 14)),
    ('paw',   paw_draw,   (16, 16), (16, 16)),
    ('gem',   gem_draw,   (16, 16), (16, 16)),
    ('comet', comet_draw, (22, 10), (22, 10)),
]

FRAMES = 8

def orbit_burst(draw_base, hand, style, n=FRAMES, center=None):
    # busy = an orbiting spark; press = an expanding burst ring. Both ride
    # ON TOP of the design's own face, centered on its pointer tip so the
    # eye never loses the point (the comet's tip is its head, not the middle).
    cx = C if center is None else center[0] * SS
    cy = C if center is None else center[1] * SS
    frames = []
    for f in range(n):
        t = f / n
        im = canvas()
        d = ImageDraw.Draw(im)
        draw_base(d, t, hand)
        if style == 'busy':
            a = 2*math.pi*t
            rr = 12.4*SS
            sx, sy = cx + rr*math.cos(a), cy + rr*math.sin(a)
            d.ellipse([sx-2.2*SS, sy-2.2*SS, sx+2.2*SS, sy+2.2*SS], fill=(255, 255, 255, 235))
            d.arc([cx-12.4*SS, cy-12.4*SS, cx+12.4*SS, cy+12.4*SS], math.degrees(a)+30, math.degrees(a)+140,
                  fill=(255, 255, 255, 120), width=int(1.1*SS))
        else:
            p = ease(t)
            rr = (6 + 9*p) * SS
            alpha = int(230 * (1 - p))
            d.ellipse([cx-rr, cy-rr, cx+rr, cy+rr], outline=(255, 255, 255, alpha), width=int(1.8*SS*(1-p)+1))
        frames.append(im)
    return frames

def main():
    os.makedirs(OUT, exist_ok=True)
    made = []
    for name, draw, hot_main, hot_hand in DESIGNS:
        # main face
        frames = []
        for f in range(6):
            im = canvas(); d = ImageDraw.Draw(im)
            draw(d, f/6, False)
            frames.append(im)
        made.append(save(frames, f'{name}-main.png'))
        # hand face
        frames = []
        for f in range(6):
            im = canvas(); d = ImageDraw.Draw(im)
            draw(d, f/6, True)
            frames.append(im)
        made.append(save(frames, f'{name}-hand.png'))
        # busy + press (a burst is over in a blink — four frames suffice);
        # both orbits center on the design's pointer tip
        made.append(save(orbit_burst(draw, False, 'busy', center=hot_main), f'{name}-busy.png'))
        made.append(save(orbit_burst(draw, False, 'press', n=4, center=hot_main), f'{name}-press.png'))
    print(f'wrote {len(made)} cursor faces to {OUT}')

if __name__ == '__main__':
    main()
