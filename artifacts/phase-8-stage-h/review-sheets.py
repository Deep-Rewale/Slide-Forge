"""Assemble compact Stage H browser and PowerPoint comparison sheets."""
from importlib.util import module_from_spec, spec_from_file_location
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
spec = spec_from_file_location('stage_e_sheets', ROOT.parent / 'phase-8-stage-e' / 'review-sheets.py')
tools = module_from_spec(spec)
spec.loader.exec_module(tools)
tools.OUT = ROOT / 'sheets'
tools.OUT.mkdir(exist_ok=True)

decks = json.loads((ROOT / 'stage-h-all.json').read_text('utf-8'))
for names, title, file in [
    (('corporate-standard', 'corporate-automatic'), 'Same source / standard and mock-selected briefing', 'standard-vs-mock'),
    (('review-before', 'review-after'), 'Reviewed evidence / saved and mock-selected', 'review-before-after'),
    (('financial-automatic', 'research-preferred', 'product-automatic'), 'Document genres / recommended and explicit themes', 'document-genres'),
    (('provider-fallback',), 'Provider unavailable / deterministic recommendation', 'provider-fallback'),
]:
    tiles = []
    for name in names:
        deck = next(item for item in decks if item['theme'] == name)
        pages = range(1, len(deck['slides']) + 1) if file == 'review-before-after' else (1, min(4, len(deck['slides'])))
        for index in pages:
            for surface in ('browser', 'powerpoint'):
                tiles.append((tools.capture(ROOT, name, index, surface), f'{name} · {index} · {surface}'))
    tools.sheet(file, title, tiles, 2, 500)
