#!/usr/bin/env python3
import math
import os
import random
import struct
import zlib

random.seed(23)
ASSET_DIR = os.path.join(os.path.dirname(__file__), "assets")
os.makedirs(ASSET_DIR, exist_ok=True)


def clamp(v, lo=0, hi=255):
    return max(lo, min(hi, int(v)))


def lerp(a, b, t):
    return a + (b - a) * t


def mix(c1, c2, t):
    return tuple(clamp(lerp(a, b, t)) for a, b in zip(c1, c2))


def write_png(path, w, h, pixels):
    raw = bytearray()
    for y in range(h):
        raw.append(0)
        for x in range(w):
            r, g, b, a = pixels[y * w + x]
            raw.extend([clamp(r), clamp(g), clamp(b), clamp(a)])

    def chunk(tag, data):
        c = struct.pack(">I", len(data)) + tag + data
        return c + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    out = bytearray(b"\x89PNG\r\n\x1a\n")
    out.extend(chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 6, 0, 0, 0)))
    out.extend(chunk(b"IDAT", zlib.compress(bytes(raw), 9)))
    out.extend(chunk(b"IEND", b""))
    with open(path, "wb") as f:
        f.write(out)


def blank(w, h, color=(0, 0, 0, 0)):
    return [color for _ in range(w * h)]


def set_px(px, w, h, x, y, color):
    if 0 <= x < w and 0 <= y < h:
        px[y * w + x] = color


def get_px(px, w, h, x, y):
    if 0 <= x < w and 0 <= y < h:
        return px[y * w + x]
    return (0, 0, 0, 0)


def blend_px(px, w, h, x, y, color):
    if not (0 <= x < w and 0 <= y < h):
        return
    br, bg, bb, ba = get_px(px, w, h, x, y)
    sr, sg, sb, sa = color
    sa_f = sa / 255.0
    ba_f = ba / 255.0
    out_a = sa_f + ba_f * (1 - sa_f)
    if out_a <= 0:
        set_px(px, w, h, x, y, (0, 0, 0, 0))
        return
    out_r = (sr * sa_f + br * ba_f * (1 - sa_f)) / out_a
    out_g = (sg * sa_f + bg * ba_f * (1 - sa_f)) / out_a
    out_b = (sb * sa_f + bb * ba_f * (1 - sa_f)) / out_a
    set_px(px, w, h, x, y, (clamp(out_r), clamp(out_g), clamp(out_b), clamp(out_a * 255)))


def fill_circle(px, w, h, cx, cy, r, color_fn):
    for y in range(int(cy - r - 2), int(cy + r + 2)):
        for x in range(int(cx - r - 2), int(cx + r + 2)):
            dx, dy = (x + 0.5 - cx) / r, (y + 0.5 - cy) / r
            d = math.sqrt(dx * dx + dy * dy)
            if d <= 1.0:
                c = color_fn(dx, dy, d)
                if c is not None:
                    blend_px(px, w, h, x, y, c)


def fill_ellipse(px, w, h, cx, cy, rx, ry, color_fn):
    for y in range(int(cy - ry - 2), int(cy + ry + 2)):
        for x in range(int(cx - rx - 2), int(cx + rx + 2)):
            dx, dy = (x + 0.5 - cx) / rx, (y + 0.5 - cy) / ry
            d = math.sqrt(dx * dx + dy * dy)
            if d <= 1.0:
                c = color_fn(dx, dy, d)
                if c is not None:
                    blend_px(px, w, h, x, y, c)


def fill_rect(px, w, h, x0, y0, rw, rh, color_fn):
    for y in range(int(y0), int(y0 + rh)):
        for x in range(int(x0), int(x0 + rw)):
            c = color_fn(x - x0, y - y0, x, y)
            if c is not None:
                blend_px(px, w, h, x, y, c)


def draw_shadow(px, w, h, cx, cy, rx, ry, alpha=90):
    fill_ellipse(px, w, h, cx, cy, rx, ry, lambda dx, dy, d: (8, 10, 12, clamp(alpha * (1 - d * d))))


def make_table():
    w, h = 600, 900
    px = blank(w, h)
    for y in range(h):
        for x in range(w):
            dx = (x - w * 0.44) / (w * 0.8)
            dy = (y - h * 0.34) / (h * 0.85)
            d = math.sqrt(dx * dx + dy * dy)
            glow = max(0, 1 - d) * 34
            n = (random.random() - 0.5) * 11 + math.sin(x * 0.018) * 3 + math.cos(y * 0.013) * 3
            r = clamp(14 + n * 0.4 + glow * 0.2)
            g = clamp(35 + n + glow * 0.8)
            b = clamp(33 + n * 0.7 + glow * 0.5)
            vignette = max(0, d - 0.55) * 55
            r = clamp(r - vignette * 0.4)
            g = clamp(g - vignette)
            b = clamp(b - vignette * 0.8)
            px[y * w + x] = (r, g, b, 255)

    fill_rect(px, w, h, 0, 0, w, 16, lambda x, y, ax, ay: (18, 42, 66, 255))
    fill_rect(px, w, h, 0, h - 18, w, 18, lambda x, y, ax, ay: (12, 30, 48, 255))
    fill_rect(px, w, h, 0, 0, 16, h, lambda x, y, ax, ay: (18, 42, 66, 255))
    fill_rect(px, w, h, 548, 120, 16, h - 158, lambda x, y, ax, ay: (16, 38, 60, 255))
    fill_rect(px, w, h, 14, 14, w - 28, 3, lambda x, y, ax, ay: (80, 180, 230, 150))
    fill_rect(px, w, h, 14, h - 18, w - 28, 3, lambda x, y, ax, ay: (60, 140, 190, 120))
    fill_rect(px, w, h, 14, 14, 3, h - 32, lambda x, y, ax, ay: (70, 160, 210, 120))
    fill_rect(px, w, h, 548, 120, 3, h - 154, lambda x, y, ax, ay: (70, 160, 210, 110))

    for cx, cy, r in [(300, 210, 150), (300, 460, 110), (300, 690, 90)]:
        for y in range(cy - r, cy + r):
            for x in range(cx - r, cx + r):
                d = math.sqrt((x - cx) ** 2 + (y - cy) ** 2)
                if 0.965 * r < d < r:
                    blend_px(px, w, h, x, y, (70, 160, 190, clamp(120 - abs(d - r) * 3)))

    for y in range(150, h - 80, 110):
        for x in range(80, 520, 90):
            fill_circle(px, w, h, x, y, 2.2, lambda dx, dy, d: (180, 220, 230, 70))
            fill_circle(px, w, h, x, y, 1.0, lambda dx, dy, d: (240, 250, 255, 120))

    for x in range(70, 520, 78):
        for i in range(9):
            y = 760 - i * 8
            fill_rect(px, w, h, x - 1, y, 2, 5, lambda ax, ay, gx, gy: (255, 190, 70, clamp(150 - i * 12)))

    for i in range(14):
        x = 60 + i * 34
        fill_circle(px, w, h, x, 96, 5, lambda dx, dy, d: (210, 60, 70, clamp(180 - d * 60)) if d < 1 else None)

    write_png(os.path.join(ASSET_DIR, "table.png"), w, h, px)


def make_ball():
    w = h = 48
    px = blank(w, h)
    cx = cy = 24
    for y in range(h):
        for x in range(w):
            dx, dy = (x + 0.5 - cx) / 21.0, (y + 0.5 - cy) / 21.0
            d = math.sqrt(dx * dx + dy * dy)
            if d > 1.0:
                continue
            light = max(0, 1 - math.sqrt((dx + 0.36) ** 2 + (dy + 0.4) ** 2) * 1.25)
            rim = max(0, d - 0.83) * 120
            base = 115 + light * 120 - rim
            n = (random.random() - 0.5) * 8
            px[y * w + x] = (clamp(base + n), clamp(base + n + 4), clamp(base + n + 12), 255)
    fill_circle(px, w, h, 18, 17, 5.5, lambda dx, dy, d: (255, 255, 255, clamp(180 * (1 - d))))
    fill_circle(px, w, h, 31, 32, 8, lambda dx, dy, d: (35, 45, 60, clamp(55 * (1 - d))))
    write_png(os.path.join(ASSET_DIR, "ball.png"), w, h, px)


def make_flipper():
    w, h = 144, 42
    px = blank(w, h)
    draw_shadow(px, w, h, 76, 25, 60, 13, alpha=110)
    fill_rect(px, w, h, 16, 8, 104, 24, lambda x, y, ax, ay: (
        clamp(40 + (1 - y / 24) * 45),
        clamp(110 + (1 - y / 24) * 45),
        clamp(170 + (1 - y / 24) * 40),
        255))
    fill_ellipse(px, w, h, 18, 20, 17, 17, lambda dx, dy, d: (
        clamp(55 + (1 - d) * 55),
        clamp(130 + (1 - d) * 50),
        clamp(190 + (1 - d) * 35),
        255))
    fill_ellipse(px, w, h, 120, 20, 19, 18, lambda dx, dy, d: (
        clamp(50 + (1 - d) * 50),
        clamp(120 + (1 - d) * 55),
        clamp(180 + (1 - d) * 35),
        255))
    for y in range(11, 29):
        for x in range(18, 123):
            if px[y * w + x][3] > 0 and y < 17:
                blend_px(px, w, h, x, y, (190, 235, 255, 90))
    fill_circle(px, w, h, 18, 20, 5, lambda dx, dy, d: (16, 28, 42, 255))
    write_png(os.path.join(ASSET_DIR, "flipper.png"), w, h, px)


def make_bumper(hit=False):
    w = h = 96
    px = blank(w, h)
    draw_shadow(px, w, h, 49, 53, 38, 32, alpha=110)
    colors = [(210, 60, 70), (255, 120, 50)] if hit else [(160, 35, 55), (230, 80, 90)]
    fill_circle(px, w, h, 48, 48, 42, lambda dx, dy, d: (
        clamp(colors[0][0] + (1 - d) * 55),
        clamp(colors[0][1] + (1 - d) * 20),
        clamp(colors[0][2] + (1 - d) * 25),
        255))
    fill_circle(px, w, h, 48, 48, 33, lambda dx, dy, d: (
        clamp(35 + (1 - d) * 30),
        clamp(40 + (1 - d) * 45),
        clamp(55 + (1 - d) * 55),
        255))
    fill_circle(px, w, h, 48, 48, 23, lambda dx, dy, d: (
        clamp(colors[1][0] + (1 - d) * 40),
        clamp(colors[1][1] + (1 - d) * 30),
        clamp(colors[1][2] + (1 - d) * 20),
        255))
    fill_circle(px, w, h, 41, 39, 10, lambda dx, dy, d: (255, 255, 255, clamp(150 * (1 - d))))
    for y in range(7, h - 7):
        for x in range(7, w - 7):
            dx, dy = (x - 48) / 42.0, (y - 48) / 42.0
            d = math.sqrt(dx * dx + dy * dy)
            if 0.84 < d < 0.92:
                blend_px(px, w, h, x, y, (255, 200, 140, clamp(150 if hit else 90)))
    name = "bumper_hit.png" if hit else "bumper.png"
    write_png(os.path.join(ASSET_DIR, name), w, h, px)


def make_target(down=False):
    w, h = 46, 68
    px = blank(w, h)
    draw_shadow(px, w, h, 23, 58, 18, 7, alpha=90)
    if not down:
        fill_rect(px, w, h, 5, 8, 36, 52, lambda x, y, ax, ay: (
            clamp(30 + (1 - y / 52) * 45),
            clamp(120 + (1 - y / 52) * 70),
            clamp(190 + (1 - y / 52) * 45),
            255))
        fill_rect(px, w, h, 8, 11, 30, 3, lambda x, y, ax, ay: (210, 245, 255, 180))
        fill_circle(px, w, h, 23, 34, 10, lambda dx, dy, d: (235, 210, 70, clamp(220 * (1 - d * 0.5))))
        fill_circle(px, w, h, 23, 34, 5, lambda dx, dy, d: (40, 55, 70, 255))
    else:
        fill_rect(px, w, h, 5, 34, 36, 24, lambda x, y, ax, ay: (
            clamp(18 + (1 - y / 24) * 20),
            clamp(55 + (1 - y / 24) * 30),
            clamp(85 + (1 - y / 24) * 40),
            255))
        fill_rect(px, w, h, 8, 35, 30, 3, lambda x, y, ax, ay: (80, 140, 180, 140))
    name = "target_down.png" if down else "target.png"
    write_png(os.path.join(ASSET_DIR, name), w, h, px)


def make_slingshot():
    w, h = 120, 88
    px = blank(w, h)
    draw_shadow(px, w, h, 60, 70, 44, 11, alpha=110)
    for y in range(h):
        for x in range(w):
            if 2 * x + y < 70 or 2 * x - y > 180 or y > 78:
                continue
            nx = x / w
            ny = y / h
            r = clamp(190 + (1 - ny) * 40)
            g = clamp(50 + nx * 60)
            b = clamp(50 + (1 - nx) * 40 + (1 - ny) * 30)
            px[y * w + x] = (r, g, b, 255)
    for y in range(8, 74):
        for x in range(8, 112):
            if 2 * x + y > 78 and 2 * x - y < 176 and y < 72:
                near = min(abs(2 * x + y - 78), abs(2 * x - y - 176), abs(y - 72))
                if near < 5:
                    blend_px(px, w, h, x, y, (255, 235, 160, 150))
    fill_circle(px, w, h, 20, 32, 6, lambda dx, dy, d: (230, 230, 240, 255))
    fill_circle(px, w, h, 92, 32, 6, lambda dx, dy, d: (230, 230, 240, 255))
    write_png(os.path.join(ASSET_DIR, "slingshot.png"), w, h, px)


def make_spinner():
    w, h = 72, 34
    px = blank(w, h)
    draw_shadow(px, w, h, 36, 23, 28, 7, alpha=80)
    fill_rect(px, w, h, 8, 6, 56, 20, lambda x, y, ax, ay: (
        clamp(45 + (1 - y / 20) * 60),
        clamp(70 + (1 - y / 20) * 70),
        clamp(95 + (1 - y / 20) * 85),
        255))
    for x in range(10, 64):
        for y in range(8, 24):
            if (x + y) % 8 < 2:
                blend_px(px, w, h, x, y, (210, 240, 255, 130))
    fill_circle(px, w, h, 36, 16, 4, lambda dx, dy, d: (20, 30, 45, 255))
    write_png(os.path.join(ASSET_DIR, "spinner.png"), w, h, px)


def make_plunger():
    w, h = 64, 180
    px = blank(w, h)
    fill_rect(px, w, h, 20, 4, 24, 168, lambda x, y, ax, ay: (
        clamp(35 + (1 - x / 24) * 40),
        clamp(50 + (1 - x / 24) * 50),
        clamp(70 + (1 - x / 24) * 60),
        255))
    fill_rect(px, w, h, 26, 4, 4, 168, lambda x, y, ax, ay: (160, 200, 230, 130))
    fill_rect(px, w, h, 12, 132, 40, 28, lambda x, y, ax, ay: (
        clamp(200 - y), clamp(180 - y), clamp(90 - y * 0.2), 255))
    write_png(os.path.join(ASSET_DIR, "plunger.png"), w, h, px)


def make_glow():
    w = h = 128
    px = blank(w, h)
    for y in range(h):
        for x in range(w):
            dx, dy = (x - 64) / 64.0, (y - 64) / 64.0
            d = math.sqrt(dx * dx + dy * dy)
            if d > 1:
                continue
            a = clamp(150 * (1 - d) ** 2)
            px[y * w + x] = (255, 220, 120, a)
    write_png(os.path.join(ASSET_DIR, "glow.png"), w, h, px)


def main():
    make_table()
    make_ball()
    make_flipper()
    make_bumper(False)
    make_bumper(True)
    make_target(False)
    make_target(True)
    make_slingshot()
    make_spinner()
    make_plunger()
    make_glow()
    print("generated", len(os.listdir(ASSET_DIR)), "assets")


if __name__ == "__main__":
    main()
