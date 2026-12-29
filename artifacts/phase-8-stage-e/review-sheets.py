"""Build the review sheets from downloaded deck renders and original Stage B studies."""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps


ROOT = Path(__file__).resolve().parent
STUDIES = ROOT.parent / 'phase-8-stage-b'
D1 = ROOT.parent / 'phase-8-stage-d-refinement'
OUT = ROOT / 'sheets'
STUDY_ROWS = [
    ['boardroom', 'obsidian-systems', 'venture', 'dispatch'],
    ['data-intelligence', 'studio-pop', 'research-folio', 'cinematic'],
    ['swiss-grid', 'atelier', 'campaign-signal'],
]
ROLES = ['Cover', 'Agenda', 'Section', 'Summary', 'Narrative', 'Comparison', 'Metric', 'Chart',
         'Table', 'Timeline', 'Process', 'Quote', 'Image', 'Close', 'Appendix']


def capture(base, deck, page, surface='powerpoint'):
    return base / surface / deck / f'slide-{page:02}.png'


def sheet(filename, title, tiles, columns=3, width=415, gray=False):
    tile_height = round(width * 9 / 16)
    pitch_x, pitch_y = width + 16, tile_height + 33
    rows = (len(tiles) + columns - 1) // columns
    canvas = Image.new('RGB', (columns * pitch_x + 16, 68 + rows * pitch_y), '#18202a')
    draw = ImageDraw.Draw(canvas)
    heading = ImageFont.truetype('segoeuib.ttf', 24)
    body = ImageFont.truetype('segoeui.ttf', 15)
    draw.text((16, 16), title, font=heading, fill='white')
    for n, (source, label) in enumerate(tiles):
        x, y = 16 + (n % columns) * pitch_x, 60 + (n // columns) * pitch_y
        if isinstance(source, Image.Image):
            tile = source.copy()
        else:
            with Image.open(source) as image:
                tile = image.convert('RGB')
        tile = tile.resize((width, tile_height), Image.Resampling.LANCZOS)
        canvas.paste(ImageOps.grayscale(tile) if gray else tile, (x, y))
        draw.text((x, y + tile_height + 3), label, font=body, fill='#e3e9f1')
    canvas.save(OUT / f'{filename}.png', optimize=True)


def report(profile):
    return json.loads((ROOT / f'stage-e-{profile}-all.json').read_text(encoding='utf-8'))


def review():
    OUT.mkdir(exist_ok=True)
    common, genre, proofs = (report(profile) for profile in ('common', 'genre', 'proofs'))
    for entry in common:
        deck = entry['theme']
        theme = deck.replace('-', ' ').title()
        tiles = [(capture(base, deck, page), f'{version} / {page:02} · {role}')
                 for page, role in enumerate(ROLES, 1) for base, version in [(D1, 'D.1'), (ROOT, 'E')]]
        sheet(f'{deck}-comparison', f'{theme} / controlled sequence / Office', tiles, 2, 465)
    for entry in genre:
        deck = entry['theme']
        theme = deck.removesuffix('-genre').replace('-', ' ').title()
        sheet(deck, f'{theme} / synthetic genre sequence / Office',
              [(capture(ROOT, deck, page), f'{page:02} · {role} / {entry["slides"][page - 1]["family"]}')
               for page, role in enumerate(ROLES, 1)])
    overview = [(capture(ROOT, entry['theme'], n), f'{entry["theme"]} / {ROLES[n - 1]}')
                for entry in common for n in (1, 5, 8, 13, 14)]
    sheet('system-color', 'Eleven Stage E themes / same brief', overview, 5, 322)
    sheet('system-grayscale', 'Eleven Stage E themes / color removed', overview, 5, 322, gray=True)
    for n, ids in enumerate(STUDY_ROWS, 1):
        with Image.open(STUDIES / f'comparison-0{n}.png') as studies:
            for row, deck in enumerate(ids):
                cells = []
                for col, page in enumerate((1, 3, 7 if deck in ('cinematic', 'atelier') else 8, 14)):
                    x, y = 50 + 328 * col, 240 + 301 * row
                    cells.extend([
                        (studies.crop((x, y, x + 315, y + 178)), f'B study / {ROLES[page - 1]}'),
                        (capture(D1, deck, page), f'D.1 Office / {ROLES[page - 1]}'),
                        (capture(ROOT, deck, page), f'E Office / {ROLES[page - 1]}'),
                    ])
                sheet(f'{deck}-progression', f'{deck.replace("-", " ").title()} / research to native output', cells)
    for entry in proofs:
        deck = entry['theme']
        slides = entry['slides']
        for start in range(0, len(slides), 8):
            tiles = [(capture(ROOT, deck, n + 1, surface), f'{surface} / {n + 1:02} · {slides[n]["family"]}')
                     for n in range(start, min(start + 8, len(slides))) for surface in ('browser', 'powerpoint')]
            suffix = f'-{start // 8 + 1}' if len(slides) > 8 else ''
            sheet(f'{deck}{suffix}', f'{deck.replace("-", " ").title()} / browser and Office', tiles, 2, 465)


if __name__ == '__main__':
    review()
