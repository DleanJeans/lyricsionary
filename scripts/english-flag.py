"""Draws assets/flags/english.png, the half US, half British flag for English (LYR-657).

No emoji has both, so it's drawn here from the two flags' shapes: the US one above the
diagonal, which keeps its stars' corner, and the British one below. Needs Pillow:
    python3 scripts/english-flag.py
"""
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / 'assets' / 'flags' / 'english.png'
# Drawn large, then scaled down to 3x of the 22x16 it shows at
W, H = 660, 480
SIZE = (66, 48)


def us() -> Image.Image:
    img = Image.new('RGBA', (W, H), '#FFFFFF')
    d = ImageDraw.Draw(img)
    stripe = H / 9
    for i in range(0, 9, 2):
        d.rectangle([0, i * stripe, W, (i + 1) * stripe], fill='#B22234')
    cw, ch = W * 0.52, stripe * 5
    d.rectangle([0, 0, cw, ch], fill='#3C3B6E')
    # Dots for stars: they're under 1 px at the size shown
    for row in range(3):
        for col in range(4):
            x, y = cw * (col + 0.5) / 4, ch * (row + 0.5) / 3
            d.ellipse([x - 22, y - 22, x + 22, y + 22], fill='#FFFFFF')
    return img


def british() -> Image.Image:
    img = Image.new('RGBA', (W, H), '#012169')
    d = ImageDraw.Draw(img)
    for width, color in ((96, '#FFFFFF'), (44, '#C8102E')):
        d.line([0, 0, W, H], fill=color, width=width)
        d.line([0, H, W, 0], fill=color, width=width)
    for half, color in ((80, '#FFFFFF'), (48, '#C8102E')):
        d.rectangle([W / 2 - half, 0, W / 2 + half, H], fill=color)
        d.rectangle([0, H / 2 - half, W, H / 2 + half], fill=color)
    return img


def main() -> None:
    img = british()
    upper = Image.new('L', (W, H), 0)
    ImageDraw.Draw(upper).polygon([(0, 0), (W, 0), (0, H)], fill=255)
    img.paste(us(), (0, 0), upper)
    ImageDraw.Draw(img).line([W, 0, 0, H], fill='#FFFFFF', width=16)
    corners = Image.new('L', (W, H), 0)
    ImageDraw.Draw(corners).rounded_rectangle([0, 0, W - 1, H - 1], radius=64, fill=255)
    img.putalpha(corners)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    img.resize(SIZE, Image.LANCZOS).save(OUT, optimize=True)


if __name__ == '__main__':
    main()
