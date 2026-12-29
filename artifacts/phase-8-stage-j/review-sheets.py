"""Rebuild Stage J contact sheets from the native Office and browser captures."""
import argparse
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

from PIL import Image, ImageDraw, ImageFont, ImageOps

ROOT = Path(__file__).resolve().parent
FONT_ROOT = Path("C:/Windows/Fonts")
THEMES = [
    ["boardroom", "obsidian-systems", "venture", "dispatch"],
    ["data-intelligence", "studio-pop", "research-folio", "cinematic"],
    ["swiss-grid", "atelier", "campaign-signal"],
]
TITLES = {"obsidian-systems": "Obsidian Systems", "data-intelligence": "Data Intelligence",
          "studio-pop": "Studio Pop", "research-folio": "Research Folio", "swiss-grid": "Swiss Grid",
          "campaign-signal": "Campaign Signal"}


def font(size, bold=False):
    try:
        return ImageFont.truetype(str(FONT_ROOT / ("segoeuib.ttf" if bold else "segoeui.ttf")), size)
    except OSError:
        return ImageFont.load_default(size)


def slide(root, surface, theme, number):
    return root / surface / theme / f"slide-{number:02}.png"


def compose(path, title, description, rows, *, width=330, gray=False):
    gap = 14
    height = round(width * 9 / 16)
    row_height = height + 32
    canvas = Image.new("RGB", (gap + max(len(row) for row in rows) * (gap + width),
                              97 + len(rows) * row_height), "#151b23")
    draw = ImageDraw.Draw(canvas)
    draw.text((gap, 12), title, font=font(25, True), fill="#f9f8ff")
    draw.text((gap, 47), description, font=font(15), fill="#c5cedb")
    for y, row in enumerate(rows):
        for x, (image, caption) in enumerate(row):
            left, top = gap + x * (gap + width), 80 + y * row_height
            if isinstance(image, Path):
                with Image.open(image) as source:
                    image = source.convert("RGB")
            if gray:
                image = ImageOps.grayscale(image).convert("RGB")
            image = ImageOps.contain(image, (width, height), Image.Resampling.LANCZOS)
            canvas.paste(image, (left, top))
            draw.text((left, top + height + 5), caption, font=font(13), fill="#e4e9f4")
    path.parent.mkdir(exist_ok=True)
    canvas.save(path, optimize=True)


def index_renders(root, manifest):
    lines = ["# Full-resolution slide renders", "", "[Review package](README.md)", "",
             "The browser captures are 2030 pixels wide. The desktop PowerPoint captures are 1920 × 1080. "
             "Each pair uses the same saved slide revision.", ""]
    checksums = []
    office = json.loads((root / "office.json").read_text(encoding="utf-8-sig"))
    by_deck = {deck["name"]: deck for deck in office["decks"]}
    assert set(by_deck) == {entry["theme"] for entry in manifest}
    for entry in manifest:
        name = entry["theme"]
        title = TITLES.get(name, name.replace("-", " ").title())
        deck = root / "decks" / f"{name}.pptx"
        digest = hashlib.sha256(deck.read_bytes()).hexdigest()
        assert digest == entry["export"]["sha256"], f"Worker checksum mismatch: {name}"
        expected = len(entry["slides"])
        assert by_deck[name]["count"] == expected and by_deck[name]["slideshow"]
        with ZipFile(deck) as archive:
            assert len([path for path in archive.namelist() if path.startswith("ppt/slides/slide")
                        and path.endswith(".xml")]) == expected, name
        checksums.append(f"{digest}  {deck.relative_to(root).as_posix()}")
        lines.extend([f"## {title}", "",
                      f"[Editable PowerPoint](decks/{name}.pptx) · [Office PDF](powerpoint/{name}/font-proof.pdf)", "",
                      "| Slide | Title | Browser | PowerPoint |", "| ---: | --- | --- | --- |"])
        for surface in ("browser", "powerpoint"):
            assert len(list((root / surface / name).glob("slide-*.png"))) == expected, (surface, name)
        for page, item in enumerate(entry["slides"], 1):
            browser, native = [slide(root, surface, name, page) for surface in ("browser", "powerpoint")]
            with Image.open(browser) as image:
                assert image.width == 2030, browser
            with Image.open(native) as image:
                assert image.size == (1920, 1080), native
            caption = item["title"].replace("|", r"\|").replace("\n", " ")
            lines.append(f"| {page:02} | {caption} | [PNG]({browser.relative_to(root).as_posix()}) "
                         f"| [PNG]({native.relative_to(root).as_posix()}) |")
        lines.append("")
    (root / "RENDERS.md").write_text("\n".join(lines), encoding="utf-8")
    (root / "SHA256SUMS.txt").write_text("\n".join(checksums) + "\n", encoding="ascii")


def review(root, browser_only):
    manifest = json.loads((root / "stage-j-all.json").read_text(encoding="utf-8"))
    by_theme = {entry["theme"]: entry for entry in manifest}
    surfaces = ["browser"] if browser_only else ["browser", "powerpoint"]
    final = surfaces[-1]
    previous_e = ROOT.parent / "phase-8-stage-e"
    previous_d = ROOT.parent / "phase-8-stage-d-refinement"
    studio = ROOT.parent / "phase-8-stage-b"
    controls = list(enumerate([theme for wave in THEMES for theme in wave], 1))
    sheet = root / "sheets"
    for entry in manifest:
        name = entry["theme"]
        if name == "same-content-bookends":
            continue
        rows = [[(slide(root, surface, name, page), f"{page:02} · {surface.title()}")
                 for surface in surfaces] for page in range(1, len(entry["slides"]) + 1)]
        compose(sheet / f"{name}.png", TITLES.get(name, name.replace("-", " ").title()),
                "Complete sequence in order · compare hierarchy, pacing and readability", rows, width=550)
    control = "same-content-bookends"
    for gray in [False, True]:
        # Four roles: holding copy constant at the bookends; use original
        # Stage J scenario evidence and imagery to show interior variety.
        rows = []
        for n, theme in controls:
            cover = slide(root, final, control, n * 2 - 1)
            close = slide(root, final, control, n * 2)
            chart = next(i for i, page in enumerate(by_theme[theme]["slides"], 1) if page["type"] == "chart")
            image = next(i for i, page in enumerate(by_theme[theme]["slides"], 1) if page["type"] == "image")
            rows.append([(cover, f"{TITLES.get(theme, theme.title())} · Cover"),
                         (slide(root, final, theme, chart), "Evidence · authored scenario"),
                         (slide(root, final, theme, image), "Image · authored scenario"),
                         (close, "Close · controlled copy")])
        compose(sheet / f"theme-{'grayscale' if gray else 'color'}.png",
                f"Eleven premium themes · {'grayscale' if gray else 'color'}", "Matched bookends; genre-specific evidence and imagery", rows, gray=gray)

    for wave, names in enumerate(THEMES, 1):
        with Image.open(studio / f"comparison-{wave:02}.png") as file:
            source = file.convert("RGB")
        rows = []
        y_starts = [240, 541, 842, 1143] if wave != 3 else [240, 541, 842]
        for name, top in zip(names, y_starts, strict=True):
            index = next(n for n, theme in controls if theme == name)
            for role, left, prior, current in [("cover", 50, 1, index * 2 - 1), ("close", 1034, 14, index * 2)]:
                study = source.crop((left, top, left + 315, top + 177))
                rows.append([(study, f"{TITLES.get(name, name.title())} · Stage B {role}"),
                             (slide(previous_d, "powerpoint", name, prior), "D.1 · approved study implementation"),
                             (slide(previous_e, "powerpoint", name, prior), "E · advanced shared frame"),
                             (slide(root, final, control, current), f"J · {final} bookend")])
        compose(sheet / f"study-to-final-{wave}.png", f"Original studies to final design · {wave}/3",
                "SlideForge-authored studies and same-copy exports. Publisher references are linked separately.", rows)
    if not browser_only:
        index_renders(root, manifest)


if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--root", default=ROOT, type=Path)
    args.add_argument("--browser-only", action="store_true")
    options = args.parse_args()
    review(options.root, options.browser_only)
