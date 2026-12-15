"""Draws the Microsoft Store package's icons (build/appx) from assets/icons/icon-512.png.

    python3 scripts/appx-assets.py      (needs Pillow)

electron-builder's appx target packs every file in build/appx and, because the names carry
scale-/targetsize- qualifiers, builds resources.pri so Windows picks the right size: the tiles
and the Store logo at each display scale, and the taskbar / Start list icon (targetsize, without
a coloured plate) at each pixel size. Run again when the icon changes; the files are committed.
"""

from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / 'assets/icons/icon-512.png'
OUT = ROOT / 'build/appx'

# base size (100%) of each logo the manifest names, and the scales drawn (the source is 512 px:
# nothing is drawn larger than that)
LOGOS = {'Square44x44Logo': (44, 44), 'Square150x150Logo': (150, 150), 'StoreLogo': (50, 50),
         'Wide310x150Logo': (310, 150)}
SCALES = (100, 125, 150, 200, 400)
TARGETS = (16, 20, 24, 30, 32, 36, 40, 48, 60, 64, 72, 80, 96, 256)


def fit(icon, width, height, share):
    """The icon centred on a transparent canvas, its longer side `share` of the canvas height."""
    canvas = Image.new('RGBA', (width, height), (0, 0, 0, 0))
    side = max(1, round(height * share))
    canvas.alpha_composite(icon.resize((side, side), Image.LANCZOS), ((width - side) // 2, (height - side) // 2))
    return canvas


def main():
    icon = Image.open(SOURCE).convert('RGBA')
    icon = icon.crop(icon.getbbox())            # the source's own transparent margin goes
    w, h = icon.size
    square = Image.new('RGBA', (max(w, h),) * 2, (0, 0, 0, 0))
    square.alpha_composite(icon, ((max(w, h) - w) // 2, (max(w, h) - h) // 2))
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob('*.png'):
        old.unlink()
    for name, (width, height) in LOGOS.items():
        # the small app icon fills its square; tiles and the Store logo keep a margin
        share = 0.92 if name == 'Square44x44Logo' else 0.66
        for scale in SCALES:
            size = (round(width * scale / 100), round(height * scale / 100))
            if max(size) > 512 * 1.25:
                continue
            fit(square, *size, share).save(OUT / f'{name}.scale-{scale}.png')
    for size in TARGETS:
        image = fit(square, size, size, 0.92 if size < 48 else 0.88)
        for form in ('', '_altform-unplated', '_altform-lightunplated'):
            image.save(OUT / f'Square44x44Logo.targetsize-{size}{form}.png')
    print(f'{OUT}: {len(list(OUT.glob("*.png")))} files')


if __name__ == '__main__':
    main()
