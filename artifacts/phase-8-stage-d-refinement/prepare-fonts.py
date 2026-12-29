"""Make reproducible desktop/web font cuts from the licensed upstream inputs.

Provide the Google Fonts family directories, each with OFL.txt, and the
unpacked IBM Plex 6.4.0 Sans and Mono release archives as Plex-Sans/Plex-Mono.
Run with FontTools and Brotli. This script does not install fonts.
"""
from pathlib import Path
import json
from shutil import copyfile
from sys import argv

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools import subset


SOURCE = Path(argv[1])
DESKTOP = Path(argv[2])
WEB = Path(__file__).resolve().parents[2] / 'client/src/components/presentation/design-fonts'
METRICS = Path(__file__).resolve().parents[2] / 'server/src/services/presentation/design/premium/fontAdvances.js'
VARIABLE = {
    'manrope': ('Manrope', {}),
    'inter': ('Inter', {'opsz': 14}),
    'sourceserif4': ('Source Serif 4', {'opsz': 28}),
    'spacegrotesk': ('Space Grotesk', {}),
    'bodonimoda': ('Bodoni Moda', {'opsz': 48}),
    'notosans': ('Noto Sans', {'wdth': 100}),
}
CUTS = {}


def save_faces(key, family, release=None, axes=None):
    copyfile(SOURCE / key / 'OFL.txt', DESKTOP / f'{family} - OFL.txt')
    copyfile(SOURCE / key / 'OFL.txt', WEB / f'{key}-OFL.txt')
    for weight, name in [(400, 'Regular'), (700, 'Bold')]:
        path = DESKTOP / f'{family}-{name}.ttf'
        if release:
            stem = 'IBMPlex' + release + '-' + name + '.ttf'
            candidates = sorted((SOURCE / ('Plex-' + release)).rglob(stem))
            copyfile(candidates[0], path)
        else:
            font = TTFont(next((SOURCE / key).glob('*.ttf')))
            instantiateVariableFont(font, {'wght': weight, **axes}, inplace=True, updateFontNames=True)
            font.save(path)
        font = TTFont(path)
        cmap, metrics, em = font.getBestCmap(), font['hmtx'].metrics, font['head'].unitsPerEm
        CUTS[f'{font["name"].getDebugName(1)}/{weight}'] = [
            round(1000 * metrics[cmap[code]][0] / em) if code in cmap else 640 for code in range(32, 127)
        ]
        if release:
            web = sorted((SOURCE / ('Plex-' + release)).rglob(stem.replace('.ttf', '.woff2')))
            if web:
                copyfile(web[0], WEB / f'{key}-{weight}.woff2')
                continue
        if not release:
            slicer = subset.Subsetter()
            slicer.populate(unicodes=set(range(0x20, 0x530)) | set(range(0x2000, 0x2070)) | {0x20ac, 0x2212})
            slicer.subset(font)
        font.flavor = 'woff2'
        font.save(WEB / f'{key}-{weight}.woff2')


WEB.mkdir(parents=True, exist_ok=True)
DESKTOP.mkdir(parents=True, exist_ok=True)
for key, (name, settings) in VARIABLE.items():
    save_faces(key, name, axes=settings)
for key in ('Sans', 'Mono'):
    save_faces(f'ibmplex{key.lower()}', f'IBM Plex {key}', release=key)
METRICS.write_text('// ASCII advances, in thousandths of an em, from the reviewed static font cuts.\n'
                   'export const fontAdvances = {\n'
                   + ''.join(f'  {json.dumps(face)}: {json.dumps(values)},\n' for face, values in sorted(CUTS.items()))
                   + '};\n', encoding='utf-8')
