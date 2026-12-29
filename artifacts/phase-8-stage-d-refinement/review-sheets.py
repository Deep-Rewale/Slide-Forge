"""Assemble review sheets from the Stage B studies and actual renderer captures."""
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps


ROOT = Path(__file__).resolve().parent
STUDIES = ROOT.parent / 'phase-8-stage-b'
BASELINE = ROOT.parent / 'phase-8-stage-d'
OUT = ROOT / 'sheets'
THEMES = {
    'boardroom': 'Boardroom', 'swiss-grid': 'Swiss Grid', 'data-intelligence': 'Data Intelligence',
    'cinematic': 'Cinematic', 'venture': 'Venture', 'dispatch': 'Dispatch', 'research-folio': 'Research Folio',
    'obsidian-systems': 'Obsidian Systems', 'studio-pop': 'Studio Pop', 'atelier': 'Atelier',
    'campaign-signal': 'Campaign Signal',
}
STUDY_ROWS = [
    ['boardroom', 'obsidian-systems', 'venture', 'dispatch'],
    ['data-intelligence', 'studio-pop', 'research-folio', 'cinematic'],
    ['swiss-grid', 'atelier', 'campaign-signal'],
]
SLIDES = {1: 'Cover', 3: 'Section', 5: 'Narrative', 8: 'Evidence', 13: 'Image', 14: 'Conclusion'}
ATLAS = ['Cover', 'Agenda', 'Section', 'Summary', 'Narrative', 'Comparison', 'Metric', 'Chart',
         'Table', 'Timeline', 'Process', 'Quote', 'Image', 'Conclusion', 'Appendix']


def png(directory, surface, deck, slide):
    return directory / surface / deck / f'slide-{slide:02}.png'


def office(id, slide, genre=False):
    return png(ROOT, 'powerpoint', f'{id}-genre' if genre else id, slide)


def browser(id, slide):
    return png(ROOT, 'browser', id, slide)


def sheet(filename, title, tiles, columns=3, width=458, gray=False):
    height = round(width * 9 / 16)
    pitch_x, pitch_y = width + 16, height + 40
    row_count = (len(tiles) + columns - 1) // columns
    page = Image.new('RGB', (columns * pitch_x + 16, 78 + row_count * pitch_y), '#161c23')
    pen = ImageDraw.Draw(page)
    pen.text((16, 18), title, font=ImageFont.truetype('segoeuib.ttf', 27), fill='#ffffff')
    caption_face = ImageFont.truetype('segoeui.ttf', 17)
    for i, (source, caption) in enumerate(tiles):
        x, y = 16 + (i % columns) * pitch_x, 70 + (i // columns) * pitch_y
        image = source if isinstance(source, Image.Image) else Image.open(source)
        thumb = image.convert('RGB').resize((width, height), Image.Resampling.LANCZOS)
        if gray:
            thumb = ImageOps.grayscale(thumb)
        page.paste(thumb, (x, y))
        pen.text((x, y + height + 6), caption, font=caption_face, fill='#e3e9f1')
        if not isinstance(source, Image.Image):
            image.close()
    page.save(OUT / f'{filename}.png')


def study_comparisons():
    for set_index, rows in enumerate(STUDY_ROWS, 1):
        with Image.open(STUDIES / f'comparison-0{set_index}.png') as studies:
            for index, id in enumerate(rows):
                tiles = []
                for col, slide in enumerate((1, 3, 7 if id in ('cinematic', 'atelier') else 8, 14)):
                    # The three Stage B sheets share a print grid at 1400 CSS px.
                    px = [50, 378, 706, 1034][col]
                    py = [240, 541, 842, 1143][index]
                    study = studies.crop((px, py, px + 315, py + 178))
                    label = SLIDES.get(slide, 'Metric')
                    tiles.extend([(study, f'Stage B study / {label}'),
                                  (png(BASELINE, 'powerpoint', id, slide), f'Stage D Office / {label}'),
                                  (office(id, slide), f'Refined Office / {label}')])
                sheet(f'{id}-progression', f'{THEMES[id]} / composition development', tiles)


if __name__ == '__main__':
    OUT.mkdir(exist_ok=True)
    study_comparisons()
    for id, name in THEMES.items():
        sheet(f'{id}-atlas', f'{name} / refined 15-slide PowerPoint atlas',
              [(office(id, i), f'{i:02} / {label}') for i, label in enumerate(ATLAS, 1)])
        sheet(f'{id}-genre', f'{name} / synthetic genre example',
              [(office(id, i, True), f'{i:02} / {label}') for i, label in enumerate(ATLAS, 1)])
    for index, role in SLIDES.items():
        sheet(role.lower(), f'Refined PowerPoint / same brief / {role}',
              [(office(id, index), name) for id, name in THEMES.items()])
    all_roles = [(office(id, i), f'{name} / {role}') for id, name in THEMES.items() for i, role in SLIDES.items()]
    sheet('system-color', 'Eleven refined versions / same brief / six slide roles', all_roles, 6, 330)
    sheet('system-grayscale', 'Eleven refined versions / color removed / six slide roles', all_roles, 6, 330, gray=True)
    sheet('genre-overview', 'Genre examples / synthetic content and original illustrations',
          [(office(id, 1, True), name) for id, name in THEMES.items()])
    for wave, ids in enumerate((list(THEMES)[:4], list(THEMES)[4:8], list(THEMES)[8:]), 1):
        tiles = [(png(ROOT, side, id, i), f'{THEMES[id]} / {SLIDES[i]} / {side}')
                 for id in ids for i in (1, 8) for side in ('browser', 'powerpoint')]
        sheet(f'browser-office-{wave}', f'Authenticated workspace and Office / group {wave}', tiles, 2, 605)
    type_faces = {
        'boardroom': 'Manrope + Inter + Plex Mono', 'swiss-grid': 'Inter + Plex Mono',
        'data-intelligence': 'Plex Sans + Plex Mono', 'cinematic': 'Space Grotesk + Manrope', 'venture': 'Manrope + Inter',
        'dispatch': 'Source Serif 4 28pt + Inter', 'research-folio': 'Source Serif 4 28pt + Noto Sans',
        'obsidian-systems': 'Space Grotesk + Plex Sans + Plex Mono', 'studio-pop': 'Space Grotesk + Inter',
        'atelier': 'Bodoni Moda 48pt + Inter', 'campaign-signal': 'Manrope + Plex Sans',
    }
    sheets = [(image, label) for id in THEMES for image, label in (
        (png(BASELINE, 'powerpoint', id, 1), f'{THEMES[id]} / Stage D'),
        (office(id, 1), type_faces[id]),
    )]
    sheet('typography', 'Display typography / original pin and refined static face', sheets, 2, 550)
    portable = [(image, label) for id in ('studio-pop', 'atelier', 'campaign-signal') for image, label in (
        (office(id, 1), type_faces[id]),
        (office(f'{id}-portable', 1), f'{THEMES[id]} / explicit portable pin'),
    )]
    sheet('portable-fonts', 'PowerPoint / optional portable profile', portable, 2, 550)
