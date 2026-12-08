#!/usr/bin/env python3
"""
Render the generated deck to PNG with Pillow and report text overflow.

There is no PowerPoint/LibreOffice in this environment, so this is a faithful
approximation of the slide: real geometry, real fills, real text wrapping with
the same font families. It exists to catch collisions and clipped text before
the deck is submitted, not to replace opening the file in PowerPoint.

Run: python3 tools/preview_deck.py
Out: deliverables/deck-preview/slide-1..5.png + overflow report
"""
from __future__ import annotations

import os
from PIL import Image, ImageDraw, ImageFont
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE
from pptx.enum.text import MSO_ANCHOR, PP_ALIGN

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "deliverables", "Swiggy-CampusCircle-Pitch-Deck.pptx")
OUTDIR = os.path.join(ROOT, "deliverables", "deck-preview")
FONTS = os.path.join(ROOT, "tools", "fonts")
DPI = 144
WARNINGS: list[str] = []

FONT_MAP = {
    "georgia": os.path.join(FONTS, "Serif-Regular.ttf"),
    "arial": os.path.join(FONTS, "NotoSans-Regular.ttf"),
    "arialb": os.path.join(FONTS, "NotoSans-Bold.ttf"),
    "consolas": os.path.join(FONTS, "NotoSans-Regular.ttf"),
}
_cache: dict[tuple[str, int], ImageFont.FreeTypeFont] = {}


def font_for(name: str, bold: bool, size_px: int) -> ImageFont.FreeTypeFont:
    key = (f"{name}{'b' if bold else ''}", max(6, size_px))
    if key in _cache:
        return _cache[key]
    family = (name or "arial").lower()
    if "georgia" in family or "serif" in family:
        path = FONT_MAP["georgia"]
    elif "consolas" in family or "mono" in family:
        path = FONT_MAP["consolas"]
    else:
        path = FONT_MAP["arialb"] if bold else FONT_MAP["arial"]
    f = ImageFont.truetype(path, max(6, size_px))
    _cache[key] = f
    return f


def px(emu) -> float:
    return emu / 914400 * DPI


def solid_color(shape):
    try:
        if shape.fill.type != 1:
            return None
        rgb = shape.fill.fore_color.rgb
        return (rgb[0], rgb[1], rgb[2])
    except Exception:
        return None


def alpha_of(shape) -> int:
    try:
        el = shape._element
        node = el.find(".//{http://schemas.openxmlformats.org/drawingml/2006/main}alpha")
        if node is not None:
            return int(int(node.get("val")) / 1000 * 255 / 100)
    except Exception:
        pass
    return 255


def line_color(shape):
    try:
        if shape.line.fill.type != 1:
            return None
        rgb = shape.line.color.rgb
        return (rgb[0], rgb[1], rgb[2])
    except Exception:
        return None


def render_slide(slide, index: int):
    img = Image.new("RGB", (int(13.333 * DPI), int(7.5 * DPI)), (11, 12, 17))
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)

    for shape in slide.shapes:
        x, y = px(shape.left), px(shape.top)
        w, h = px(shape.width), px(shape.height)
        kind = shape.shape_type

        # connectors
        if kind == MSO_SHAPE_TYPE.LINE or shape.__class__.__name__ == "Connector":
            col = line_color(shape) or (42, 43, 54)
            d.line([(x, y), (x + w, y + h)], fill=col + (255,), width=2)
            continue

        # pictures: crop to the shape's crop values, then cover the box
        if kind == MSO_SHAPE_TYPE.PICTURE:
            try:
                from io import BytesIO
                pic = Image.open(BytesIO(shape.image.blob)).convert("RGB")
                cl, cr = shape.crop_left or 0, shape.crop_right or 0
                ct, cb = shape.crop_top or 0, shape.crop_bottom or 0
                iw, ih = pic.size
                pic = pic.crop((int(iw * cl), int(ih * ct), int(iw * (1 - cr)), int(ih * (1 - cb))))
                tw, th = max(1, int(w)), max(1, int(h))
                pic = pic.resize((tw, th), Image.LANCZOS)
                layer.paste(pic, (int(x), int(y)))
            except Exception as exc:
                WARNINGS.append(f"slide {index}: picture failed ({exc})")
            continue

        fill = solid_color(shape)
        a = alpha_of(shape) if fill else 0
        outline = line_color(shape)
        outline_w = max(1, int((shape.line.width or 0) / 12700 * DPI / 72)) if shape.line else 1

        if kind == MSO_SHAPE_TYPE.AUTO_SHAPE:
            name = ""
            try:
                name = shape._element.spPr.find(
                    "{http://schemas.openxmlformats.org/drawingml/2006/main}prstGeom"
                ).get("prst")
            except Exception:
                pass
            box = [x, y, x + w, y + h]
            if name == "ellipse":
                if fill:
                    d.ellipse(box, fill=fill + (a,), outline=outline + (255,) if outline else None, width=outline_w)
            elif name == "roundRect":
                rad = 0.06
                try:
                    rad = float(shape.adjustments[0])
                except Exception:
                    pass
                r = max(1, min(w, h) * rad)
                if fill:
                    d.rounded_rectangle(box, radius=r, fill=fill + (a,), outline=outline + (255,) if outline else None, width=outline_w)
                elif outline:
                    d.rounded_rectangle(box, radius=r, outline=outline + (255,), width=outline_w)
            else:
                if fill:
                    d.rectangle(box, fill=fill + (a,), outline=outline + (255,) if outline else None, width=outline_w)

        if not shape.has_text_frame:
            continue

        tf = shape.text_frame
        raw = tf.text.strip()
        if raw == "":
            continue

        avail_w = w - px(tf.margin_left) - px(tf.margin_right)
        cursor_y = y + px(tf.margin_top)
        para_heights = []

        # measure total height first for middle anchoring
        measured = []
        for p in tf.paragraphs:
            if not p.runs:
                measured.append((p, [], 0))
                continue
            size_pt = (p.runs[0].font.size or 1200) / 12700
            lh = size_pt * 2 * 1.2 * (p.line_spacing or 1.0)
            text = "".join(r.text for r in p.runs)
            f = font_for(str(p.runs[0].font.name or "arial"), bool(p.runs[0].font.bold), int(size_pt * 2))
            words = text.split(" ")
            lines, cur = [], ""
            for word in words:
                trial = (cur + " " + word).strip()
                if f.getlength(trial) <= avail_w or not cur:
                    cur = trial
                else:
                    lines.append(cur)
                    cur = word
            if cur or not lines:
                lines.append(cur)
            measured.append((p, lines, lh))
            para_heights.append(lh * len(lines) + (p.space_after.pt * 2 if p.space_after else 0))

        total = sum(para_heights)
        anchor = tf.vertical_anchor
        if anchor == MSO_ANCHOR.MIDDLE:
            cursor_y = y + (h - total) / 2
        elif anchor == MSO_ANCHOR.BOTTOM:
            cursor_y = y + h - total - px(tf.margin_bottom)

        if total > h + 4:
            WARNINGS.append(
                f"slide {index}: text overflows its box by {total - h:.0f}px — "
                f"{raw[:60].replace(os.linesep, ' ')}…"
            )

        for p, lines, lh in measured:
            if not p.runs:
                cursor_y += lh
                continue
            run = p.runs[0]
            size_pt = (run.font.size or 1200) / 12700
            color = (247, 245, 242)
            try:
                c = run.font.color.rgb
                color = (c[0], c[1], c[2])
            except Exception:
                pass
            f = font_for(str(run.font.name or "arial"), bool(run.font.bold), int(size_pt * 2))
            for line in lines:
                tw = f.getlength(line)
                if p.alignment == PP_ALIGN.CENTER:
                    tx = x + (w - tw) / 2
                elif p.alignment == PP_ALIGN.RIGHT:
                    tx = x + w - tw - px(tf.margin_right)
                else:
                    tx = x + px(tf.margin_left)
                d.text((tx, cursor_y + size_pt * 0.18), line, font=f, fill=color + (255,))
                cursor_y += lh
            if p.space_after:
                cursor_y += p.space_after.pt * 2

    out = Image.alpha_composite(img.convert("RGBA"), layer).convert("RGB")
    os.makedirs(OUTDIR, exist_ok=True)
    path = os.path.join(OUTDIR, f"slide-{index}.png")
    out.save(path)
    return path


def main():
    prs = Presentation(SRC)
    for i, slide in enumerate(prs.slides, start=1):
        p = render_slide(slide, i)
        print(f"rendered {p}")
    print()
    if WARNINGS:
        print(f"{len(WARNINGS)} layout warning(s):")
        for w in WARNINGS:
            print("  -", w)
    else:
        print("no overflow detected")


if __name__ == "__main__":
    main()
