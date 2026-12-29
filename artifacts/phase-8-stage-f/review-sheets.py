"""Assemble matched Stage F workspace and Office renders."""
from importlib.util import module_from_spec, spec_from_file_location
import json
from pathlib import Path


ROOT = Path(__file__).resolve().parent
spec = spec_from_file_location('stage_e_sheets', ROOT.parent / 'phase-8-stage-e' / 'review-sheets.py')
tools = module_from_spec(spec)
spec.loader.exec_module(tools)
tools.OUT = ROOT / 'sheets'
tools.OUT.mkdir(exist_ok=True)
manifest = json.loads((ROOT / 'stage-f-all.json').read_text(encoding='utf-8'))

for deck in manifest:
    name = deck['theme']
    for start in range(0, len(deck['slides']), 7):
        tiles = [
            (tools.capture(ROOT, name, index + 1, surface), f'{surface} · {deck["slides"][index]["title"]}')
            for index in range(start, min(start + 7, len(deck['slides'])))
            for surface in ('browser', 'powerpoint')
        ]
        suffix = f'-{start // 7 + 1}' if len(deck['slides']) > 7 else ''
        tools.sheet(f'{name}{suffix}', f'{name.replace("-", " ").title()} / workspace and Office', tiles, 2, 500)

tools.sheet('stage-e-vs-stage-f', 'Same data, same theme / Stage E and Stage F', [
    (tools.capture(ROOT, 'native-chart-atlas', page, surface), f'{stage} · {surface}')
    for surface in ('browser', 'powerpoint') for page, stage in ((1, 'Stage E'), (2, 'Stage F'))
], 2, 560)
