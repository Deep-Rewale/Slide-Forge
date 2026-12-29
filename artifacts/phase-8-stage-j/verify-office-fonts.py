"""Compare actual PDF glyph faces to the corresponding native PowerPoint title."""
import json
import re
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

import pymupdf

ROOT = Path(__file__).resolve().parent
NS = {"a": "http://schemas.openxmlformats.org/drawingml/2006/main",
      "p": "http://schemas.openxmlformats.org/presentationml/2006/main"}


def normalize(text):
    return " ".join(text.split())


def font_key(face):
    # OpenType PS names add style suffixes that PowerPoint family fields omit.
    face = re.sub(r"^[A-Z]{6}\+", "", face)
    face = face.replace("SourceSerif4Roman-28pt", "SourceSerif4-28pt")
    return re.sub(r"[^a-z0-9]", "", face.lower())


def title_spans(page, title, origin):
    lines = [line for block in page.get_text("dict")["blocks"] for line in block.get("lines", [])]
    candidates = []
    for index, line in enumerate(lines):
        spans = []
        for next_line in lines[index:]:
            spans.extend(next_line["spans"])
            text = normalize(" ".join(span["text"] for span in spans))
            if text == title:
                x, y = line["bbox"][:2]
                candidates.append((abs(x - origin[0]) + abs(y - origin[1]), spans))
                break
            if not title.startswith(text + " "):
                break
    return min(candidates, key=lambda candidate: candidate[0])[1] if candidates else []


def inspect():
    manifest = json.loads((ROOT / "stage-j-all.json").read_text(encoding="utf-8"))
    results = []
    for entry in manifest:
        theme = entry["theme"]
        pdf_path = ROOT / "powerpoint" / theme / "font-proof.pdf"
        with pymupdf.open(pdf_path) as pdf, ZipFile(ROOT / "decks" / f"{theme}.pptx") as deck:
            for n, item in enumerate(entry["slides"], 1):
                root = ET.fromstring(deck.read(f"ppt/slides/slide{n}.xml"))
                title = normalize(item["title"])
                requested = []
                origin = (0, 0)
                for obj in root.findall(".//p:sp", NS):
                    name = obj.find("p:nvSpPr/p:cNvPr", NS).get("name")
                    text = normalize(" ".join(t.text or "" for t in obj.findall(".//a:t", NS)))
                    if name.endswith("/title") or text == title:
                        requested.extend(x.get("typeface") for x in obj.findall(".//a:rPr/a:latin", NS))
                        offset = obj.find("p:spPr/a:xfrm/a:off", NS)
                        if offset is not None:
                            origin = tuple(int(offset.get(axis)) / 12700 for axis in ("x", "y"))
                        break
                matches = [span["font"] for span in title_spans(pdf[n - 1], title, origin)]
                expected = sorted(set(requested))
                actual = sorted(set(matches))
                status = "matched" if expected and actual and all(any(
                    font_key(face).startswith(font_key(want)) for want in expected) for face in actual
                ) else "review"
                results.append(dict(deck=theme, slide=n, title=title, expected=expected, actual=actual, status=status))
    (ROOT / "office-title-faces.json").write_text(json.dumps(results, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"{sum(item['status'] == 'matched' for item in results)}/{len(results)} actual title-font readings matched.")
    for item in results:
        if item["status"] == "review":
            print(item)
    return all(item["status"] == "matched" for item in results)


if __name__ == "__main__":
    raise SystemExit(0 if inspect() else 1)
