"""Assemble Stage G workspace and PowerPoint renders in matching order."""
from importlib.util import module_from_spec, spec_from_file_location
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
spec = spec_from_file_location('stage_e_sheets', ROOT.parent / 'phase-8-stage-e' / 'review-sheets.py')
tools = module_from_spec(spec)
spec.loader.exec_module(tools)
tools.OUT = ROOT / 'sheets'
tools.OUT.mkdir(exist_ok=True)

for deck in json.loads((ROOT / 'stage-g-all.json').read_text('utf-8')):
    name = deck['theme']
    tools.sheet(name, f'{name.replace("-", " ").title()} / workspace and PowerPoint', [
        (tools.capture(ROOT, name, index, surface), f'{surface} · {slide["title"]}')
        for index, slide in enumerate(deck['slides'], 1) for surface in ('browser', 'powerpoint')
    ], 2, 550)
