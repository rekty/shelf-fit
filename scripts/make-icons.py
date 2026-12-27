"""Draws the Shelf Fit extension icons (a clothes hanger on a teal tile).

Usage: python scripts/make-icons.py
Requires Pillow. The PNG files are committed; run this only to change them.
"""
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "extension" / "icons"
SIZES = (16, 32, 48, 128)
SCALE = 8  # draw large, then downscale for clean edges


def draw_icon(size: int) -> Image.Image:
    edge = size * SCALE
    img = Image.new("RGBA", (edge, edge), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)

    pad = int(edge * 0.05)
    d.rounded_rectangle(
        (pad, pad, edge - pad, edge - pad),
        radius=int(edge * 0.22),
        fill=(31, 93, 78, 255),
    )

    stroke = max(1, int(edge * 0.075))
    cream = (255, 253, 247, 255)

    # Hook: small arc above the neck
    hook_box = (
        int(edge * 0.44),
        int(edge * 0.16),
        int(edge * 0.60),
        int(edge * 0.36),
    )
    d.arc(hook_box, start=190, end=430, fill=cream, width=stroke)

    # Hanger shoulders
    left = (int(edge * 0.16), int(edge * 0.70))
    right = (int(edge * 0.84), int(edge * 0.70))
    neck = (int(edge * 0.50), int(edge * 0.42))
    bottom = (int(edge * 0.50), int(edge * 0.80))
    d.line([left, neck, right], fill=cream, width=stroke, joint="curve")
    d.line([left, bottom, right], fill=cream, width=stroke, joint="curve")

    return img.resize((size, size), Image.LANCZOS)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for size in SIZES:
        icon = draw_icon(size)
        path = OUT / f"icon-{size}.png"
        icon.save(path)
        print(f"wrote {path.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
