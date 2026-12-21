#!/usr/bin/env python3
"""Generate PWA PNG icons (192/512/maskable) with stdlib only.

The snapshot push route used for this repo accepts UTF-8 text only, so the
binary PNGs are generated in GitHub Actions from this script and committed
back by the workflow in .github/workflows/generate-icons.yml.
"""
import math, struct, zlib, pathlib

OUT = pathlib.Path(__file__).resolve().parent.parent / "public"

def lerp(a, b, t): return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))
CYAN, VIOLET, AMBER, BG = (34, 211, 238), (139, 92, 246), (245, 158, 11), (7, 13, 31)

def gradient(x, y, size):
    t = (x + y) / (2 * size)
    return lerp(CYAN, VIOLET, t * 2) if t < 0.5 else lerp(VIOLET, AMBER, (t - 0.5) * 2)

def star_points(cx, cy, outer, inner):
    pts = []
    for i in range(8):
        r = outer if i % 2 == 0 else inner
        a = -math.pi / 2 + i * math.pi / 4
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts

def inside(px, py, pts):
    c = False
    j = len(pts) - 1
    for i in range(len(pts)):
        xi, yi = pts[i]; xj, yj = pts[j]
        if ((yi > py) != (yj > py)) and (px < (xj - xi) * (py - yi) / (yj - yi) + xi):
            c = not c
        j = i
    return c

def render(size, maskable=False):
    pad = size * (0.20 if maskable else 0.06)
    inner = size - 2 * pad
    star = star_points(size / 2, size * 0.47, inner * 0.34, inner * 0.13)
    rows = []
    radius = size * (0.5 if maskable else 0.21)
    for y in range(size):
        row = bytearray()
        for x in range(size):
            # rounded-rect background (full bleed for maskable)
            if maskable:
                col = BG
            else:
                dx = max(radius - x, x - (size - radius), 0)
                dy = max(radius - y, y - (size - radius), 0)
                col = BG if dx * dx + dy * dy <= radius * radius else (0, 0, 0)
                alpha = 255 if dx * dx + dy * dy <= radius * radius else 0
            if maskable: alpha = 255
            if inside(x, y, star):
                col = gradient(x, y, size)
            # center hole + bottom bar, like icon.svg
            if (x - size / 2) ** 2 + (y - size * 0.47) ** 2 < (inner * 0.065) ** 2:
                col = BG
            if abs(y - size * 0.82) < size * 0.025 and size * 0.24 < x < size * 0.76:
                col = gradient(x, y, size)
            row += bytes((*col, alpha))
        rows.append(b"\x00" + bytes(row))
    raw = b"".join(rows)
    def chunk(kind, data):
        c = struct.pack(">I", len(data)) + kind + data
        return c + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
    png = (b"\x89PNG\r\n\x1a\n"
           + chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
           + chunk(b"IDAT", zlib.compress(raw, 9))
           + chunk(b"IEND", b""))
    return png

if __name__ == "__main__":
    for name, size, maskable in [("icon-192.png", 192, False), ("icon-512.png", 512, False), ("icon-maskable-512.png", 512, True)]:
        (OUT / name).write_bytes(render(size, maskable))
        print(name, size)
