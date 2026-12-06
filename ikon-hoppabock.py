#!/usr/bin/env python3
"""Ikon och delningsbild för Hoppa bock: en bock står framåtböjd på gräset och
ett barn hoppar i en båge över honom. Körs var som helst:
    python3 ikon-hoppabock.py
"""
import math
from PIL import Image, ImageDraw

UT = '/opt/data/workspace/enzos-spel/spel/hoppabock/'
HIM1, HIM2 = (191, 230, 247), (234, 247, 228)
GRAS1, GRAS2, GRAS3 = (168, 222, 136), (124, 194, 94), (96, 165, 74)
BOCK, BOCK_M, BOCK_K = (232, 215, 184), (211, 189, 151), (168, 141, 99)
HORN = (192, 166, 125)
SKIN, HAIR = (243, 201, 164), (108, 74, 52)
TROJA = (99, 189, 168)
GULD, VIT, SKUGG = (255, 210, 74), (255, 253, 246), (86, 122, 66)


def himmel(d, w, h, mark):
    for y in range(0, mark):
        t = y / mark
        d.line([(0, y), (w, y)], fill=tuple(int(HIM1[i] + (HIM2[i] - HIM1[i]) * t) for i in range(3)))
    for y in range(mark, h):
        t = (y - mark) / max(1, h - mark)
        d.line([(0, y), (w, y)], fill=tuple(int(GRAS1[i] + (GRAS2[i] - GRAS1[i]) * t) for i in range(3)))


def grasstrån(d, w, h, mark, skala):
    for i in range(0, w, int(38 * skala)):
        x = i + int(10 * skala)
        y = h - int(8 * skala)
        d.line([(x, y), (x + int(9 * skala), y - int(40 * skala))], fill=(110, 178, 84), width=max(3, int(6 * skala)))
        d.line([(x + int(15 * skala), y), (x + int(27 * skala), y - int(28 * skala))], fill=(110, 178, 84), width=max(3, int(6 * skala)))


def bock(d, cx, bas, s):
    """framåtböjd bock, sedd från sidan, huvudet nedåt till höger"""
    d.ellipse([cx - s * 1.05, bas - s * 0.16, cx + s * 1.05, bas + s * 0.10], fill=SKUGG)
    # ben
    for dx in (-0.62, -0.34, 0.40, 0.66):
        d.line([(cx + s * dx, bas - s * 0.42), (cx + s * (dx + 0.06), bas - s * 0.02)],
               fill=BOCK_M, width=max(4, int(s * 0.13)))
    # kropp: båge
    d.arc([cx - s * 0.80, bas - s * 0.92, cx + s * 0.80, bas - s * 0.14],
          190, 350, fill=BOCK, width=max(8, int(s * 0.30)))
    d.arc([cx - s * 0.74, bas - s * 0.98, cx + s * 0.74, bas - s * 0.22],
          200, 340, fill=(255, 255, 255), width=max(3, int(s * 0.06)))
    # hals + huvud nedåt
    hx, hy = cx + s * 0.92, bas - s * 0.40
    d.line([(cx + s * 0.62, bas - s * 0.78), (hx, hy)], fill=BOCK, width=max(6, int(s * 0.18)))
    d.ellipse([hx - s * 0.16, hy - s * 0.14, hx + s * 0.22, hy + s * 0.16], fill=BOCK)
    d.ellipse([hx + s * 0.08, hy + s * 0.02, hx + s * 0.24, hy + s * 0.14], fill=BOCK_M)
    # horn
    d.arc([hx - s * 0.26, hy - s * 0.42, hx + s * 0.02, hy - s * 0.10], 190, 320, fill=HORN, width=max(3, int(s * 0.05)))
    d.arc([hx - s * 0.04, hy - s * 0.46, hx + s * 0.24, hy - s * 0.12], 220, 350, fill=HORN, width=max(3, int(s * 0.05)))
    # slutet öga
    d.arc([hx - s * 0.10, hy - s * 0.12, hx + s * 0.04, hy - s * 0.02], 200, 340, fill=(74, 58, 40), width=max(2, int(s * 0.03)))
    # halsduk
    d.rounded_rectangle([hx - s * 0.16, hy - s * 0.20, hx + s * 0.06, hy - s * 0.06],
                        radius=int(s * 0.04), fill=(226, 87, 79))


def barn(d, cx, cy, s, vinkel=0.0):
    """barnet i luften, armar upp, benen indragna"""
    # kropp
    d.ellipse([cx - s * 0.26, cy - s * 0.20, cx + s * 0.26, cy + s * 0.42], fill=TROJA)
    # ben
    for sx in (-1, 1):
        d.line([(cx + sx * s * 0.10, cy + s * 0.30), (cx + sx * s * 0.30, cy + s * 0.52)],
               fill=(76, 110, 150), width=max(4, int(s * 0.12)))
        d.ellipse([cx + sx * s * 0.26, cy + s * 0.44, cx + sx * s * 0.44, cy + s * 0.60]
                  if sx > 0 else [cx + sx * s * 0.44, cy + s * 0.44, cx + sx * s * 0.26, cy + s * 0.60],
                  fill=(60, 62, 70))
    # armar upp
    for sx in (-1, 1):
        d.line([(cx + sx * s * 0.16, cy - s * 0.06), (cx + sx * s * 0.44, cy - s * 0.40)],
               fill=TROJA, width=max(4, int(s * 0.11)))
        hx0, hy0 = cx + sx * s * 0.47, cy - s * 0.43
        d.ellipse([hx0 - s * 0.07, hy0 - s * 0.07, hx0 + s * 0.07, hy0 + s * 0.07], fill=SKIN)
    # huvud
    d.ellipse([cx - s * 0.28, cy - s * 0.72, cx + s * 0.28, cy - s * 0.16], fill=SKIN)
    # hår
    d.chord([cx - s * 0.30, cy - s * 0.78, cx + s * 0.30, cy - s * 0.22], 180, 360, fill=HAIR)
    # ögon + leende
    for sx in (-1, 1):
        d.ellipse([cx + sx * s * 0.13 - s * 0.035, cy - s * 0.50 - s * 0.045,
                   cx + sx * s * 0.13 + s * 0.035, cy - s * 0.50 + s * 0.045], fill=(60, 46, 34))
    d.arc([cx - s * 0.10, cy - s * 0.46, cx + s * 0.10, cy - s * 0.30], 20, 160, fill=(60, 46, 34), width=max(2, int(s * 0.03)))


def båge(d, w, h, x0, x1, topp, mark, skala):
    n = 44
    for i in range(n):
        u0, u1 = i / n, (i + 0.55) / n
        if u1 > 1:
            break
        p0 = (x0 + (x1 - x0) * u0, mark - 4 * topp * u0 * (1 - u0))
        p1 = (x0 + (x1 - x0) * u1, mark - 4 * topp * u1 * (1 - u1))
        d.line([p0, p1], fill=VIT, width=max(4, int(7 * skala)))


def ikon(storlek, sokvag):
    s = storlek
    img = Image.new('RGB', (s, s), HIM1)
    d = ImageDraw.Draw(img)
    mark = int(s * 0.68)
    himmel(d, s, s, mark)
    # sol
    d.ellipse([s * 0.74, s * 0.06, s * 0.74 + s * 0.14, s * 0.06 + s * 0.14], fill=(255, 226, 122))
    grasstrån(d, s, s, mark, s / 512)
    sk = s / 512
    båge(d, s, s, int(s * 0.10), int(s * 0.90), s * 0.30, mark + int(8 * sk), sk)
    bock(d, s * 0.47, mark + int(6 * sk), s * 0.115)
    # barnet i bågens topp
    barn(d, s * 0.50, mark - s * 0.30, s * 0.20)
    # stjärna
    cx, cy, r = s * 0.845, s * 0.30, s * 0.075
    punkter = []
    for i in range(10):
        a = -math.pi / 2 + i * math.pi / 5
        rad = r if i % 2 == 0 else r * 0.46
        punkter.append((cx + math.cos(a) * rad, cy + math.sin(a) * rad))
    d.polygon(punkter, fill=GULD, outline=(221, 165, 42))
    img.save(UT + sokvag)
    print('skrev', sokvag)


def delningsbild():
    w, h = 1200, 630
    img = Image.new('RGB', (w, h), HIM1)
    d = ImageDraw.Draw(img)
    mark = int(h * 0.72)
    himmel(d, w, h, mark)
    d.ellipse([w * 0.78, h * 0.08, w * 0.78 + h * 0.18, h * 0.08 + h * 0.18], fill=(255, 226, 122))
    grasstrån(d, w, h, mark, 1.15)
    båge(d, w, h, int(w * 0.12), int(w * 0.88), h * 0.34, mark, 1.15)
    bock(d, w * 0.50, mark + 8, h * 0.135)
    barn(d, w * 0.50, mark - h * 0.34, h * 0.235)
    # tre stjärnor till höger
    for i, (fx, fy, fr) in enumerate(((0.86, 0.20, 0.045), (0.93, 0.32, 0.036), (0.80, 0.34, 0.030))):
        cx, cy, r = w * fx, h * fy, h * fr
        p = []
        for k in range(10):
            a = -math.pi / 2 + k * math.pi / 5
            rad = r if k % 2 == 0 else r * 0.46
            p.append((cx + math.cos(a) * rad, cy + math.sin(a) * rad))
        d.polygon(p, fill=GULD, outline=(221, 165, 42))
    img.save(UT + 'delningsbild.png')
    print('skrev delningsbild.png (1200x630)')


ikon(512, 'icon-512.png')
ikon(180, 'icon-180.png')
delningsbild()
