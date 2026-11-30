#!/usr/bin/env python3
"""내 삶 대시보드 PWA 아이콘 생성 (icon.svg와 같은 도안).

사용:
    python3 tools/make-icons.py
결과:
    icons/icon-192.png, icons/icon-512.png, icons/maskable-512.png
Pillow만 있으면 됩니다.
"""
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "icons"
S = 1024          # 작업 해상도
BG_A = (59, 107, 255)
BG_B = (123, 63, 242)


def gradient(size: int) -> Image.Image:
    img = Image.new("RGB", (size, size))
    px = img.load()
    for y in range(size):
        for x in range(size):
            t = (x + y) / (2 * (size - 1))
            px[x, y] = (
                round(BG_A[0] + (BG_B[0] - BG_A[0]) * t),
                round(BG_A[1] + (BG_B[1] - BG_A[1]) * t),
                round(BG_A[2] + (BG_B[2] - BG_A[2]) * t),
            )
    return img


def draw_art(layer: Image.Image, ox: int, oy: int, scale: float) -> None:
    """512 좌표계 기준으로 그림을 그린다."""
    d = ImageDraw.Draw(layer)

    def r(x):
        return round(r * scale) + ox

    def bar(x, y, w, h, radius=20):
        d.rounded_rectangle(
            [ox + round(x * scale), oy + round(y * scale),
             ox + round((x + w) * scale), oy + round((y + h) * scale)],
            radius=max(6, round(radius * scale)),
            fill=(255, 255, 255, 255),
        )

    # 장식 원
    d.ellipse([ox + round(346 * scale), oy + round(74 * scale),
               ox + round(438 * scale), oy + round(166 * scale)],
              fill=(255, 255, 255, 46))
    d.ellipse([ox + round(56 * scale), oy + round(340 * scale),
               ox + round(184 * scale), oy + round(468 * scale)],
              fill=(255, 255, 255, 30))

    # 막대 그래프
    bar(108, 286, 56, 118)
    bar(188, 214, 56, 190)
    bar(268, 150, 56, 254)
    bar(348, 248, 56, 156)

    # 상승 꺾은선
    pts = [(112, 172), (196, 132), (268, 168), (388, 96)]
    d.line([(ox + round(x * scale), oy + round(y * scale)) for x, y in pts],
           fill=(255, 255, 255, 235), width=max(6, round(20 * scale)), joint="curve")
    d.ellipse([ox + round(372 * scale), oy + round(80 * scale),
               ox + round(404 * scale), oy + round(112 * scale)],
              fill=(255, 255, 255, 255))


def make(name: str, size: int, rounded: bool, inner_scale: float) -> None:
    base = gradient(S).convert("RGBA")
    layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    if rounded:
        mask = Image.new("L", (S, S), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=round(112 / 512 * S), fill=255)
        base.putalpha(mask)

    side = round(S * inner_scale)
    draw_art(layer, (S - side) // 2, (S - side) // 2, side / 512)

    out = Image.alpha_composite(base, layer)
    out = out.resize((size, size), Image.LANCZOS)
    OUT.mkdir(parents=True, exist_ok=True)
    out.save(OUT / name, "PNG", optimize=True)
    print("saved", OUT / name, out.size)


if __name__ == "__main__":
    make("icon-512.png", 512, rounded=True, inner_scale=1.0)
    make("icon-192.png", 192, rounded=True, inner_scale=1.0)
    make("maskable-512.png", 512, rounded=False, inner_scale=0.78)
