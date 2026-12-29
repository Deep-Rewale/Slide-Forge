"""Check actual Office PDF glyph faces; the PDF files stay in the temp directory."""
import json
from pathlib import Path
from sys import argv

import pymupdf


PDFS = Path(argv[1])
ROOT = Path(__file__).resolve().parent
FACES = {
    'boardroom': 'Manrope-Bold', 'swiss-grid': 'Inter-Bold', 'data-intelligence': 'IBMPlexSans-Bold',
    'cinematic': 'SpaceGrotesk-Bold', 'venture': 'Manrope-Bold', 'dispatch': 'SourceSerif4',
    'research-folio': 'SourceSerif4', 'obsidian-systems': 'SpaceGrotesk-Bold',
    'studio-pop': 'SpaceGrotesk-Bold', 'atelier': 'BodoniModa', 'campaign-signal': 'Manrope-Bold',
}
PORTABLE = {'studio-pop': 'Arial', 'atelier': 'Georgia', 'campaign-signal': 'Arial'}


def spans(page):
    return [span for block in page.get_text('dict')['blocks']
            for line in block.get('lines', []) for span in line['spans'] if span['text'].strip()]


def inspect(deck, face):
    with pymupdf.open(PDFS / f'{deck}.pdf') as document:
        cover = spans(document[0])
        assert any(span['size'] > 24 and face in span['font'] for span in cover), (deck, face, cover)
        # The complete set includes captions, axes and normal prose, not just the title.
        fonts = sorted({span['font'] for page in document for span in spans(page)})
        return {'deck': deck, 'display': face, 'renderedFaces': fonts}


report = [inspect(f'{theme}{suffix}', face) for theme, face in FACES.items() for suffix in ('', '-genre')]
report.extend(inspect(f'{theme}-portable', face) for theme, face in PORTABLE.items())
(ROOT / 'office-font-faces.json').write_text(json.dumps(report, indent=2) + '\n', encoding='utf-8')
print(f'Actual Office display faces verified in {len(report)} exports.')
