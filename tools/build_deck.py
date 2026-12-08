#!/usr/bin/env python3
"""
Swiggy CampusCircle — 5-slide pitch deck (direct-payment, timed-run release).

Five competition sections, dark editorial styling, real food photography.
Every number matches the product:
  · ₹29 hub / ₹59 door delivery, unlocks to ₹11
  · ₹25 late fee only for a sealed scheduled run
  · one order, one payer, one OTP handover
  · 620 meals/day campus model, 8 orders per rider run

Run:  python3 tools/build_deck.py
Out:  deliverables/Swiggy-CampusCircle-Pitch-Deck.pptx
"""
from __future__ import annotations

import os
from lxml import etree
from PIL import Image
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_CONNECTOR, MSO_SHAPE
from pptx.enum.text import PP_ALIGN
from pptx.oxml.ns import qn
from pptx.util import Inches, Pt

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "deliverables", "Swiggy-CampusCircle-Pitch-Deck.pptx")
FOOD = os.path.join(ROOT, "public", "food")
SHOTS = os.path.join(ROOT, "deliverables", "app-shots")

# ─── palette ────────────────────────────────────────────────────────────────
BG = RGBColor(0x0B, 0x0C, 0x11)
PANEL = RGBColor(0x14, 0x15, 0x1C)
PANEL2 = RGBColor(0x19, 0x1A, 0x22)
WHITE = RGBColor(0xF7, 0xF5, 0xF2)
SOFT = RGBColor(0xA9, 0xA7, 0xB4)
FAINT = RGBColor(0x74, 0x72, 0x81)
LINE = RGBColor(0x2A, 0x2B, 0x36)
ORANGE = RGBColor(0xFF, 0x6A, 0x00)
AMBER = RGBColor(0xFF, 0xB0, 0x3A)
MINT = RGBColor(0x46, 0xE0, 0xA1)
VIOLET = RGBColor(0x8C, 0x7C, 0xFF)
ROSE = RGBColor(0xFF, 0x6B, 0x8B)

SERIF = "Georgia"
SANS = "Arial"
MONO = "Consolas"

W, H = 13.333, 7.5
M = 0.62


# ─── primitives ─────────────────────────────────────────────────────────────
def _alpha(shape, pct: float) -> None:
    try:
        solid = shape.fill._xPr.find(qn("a:solidFill"))
        srgb = solid.find(qn("a:srgbClr"))
        a = etree.SubElement(srgb, qn("a:alpha"))
        a.set("val", str(int(pct * 1000)))
    except Exception:
        pass


def rect(slide, x, y, w, h, fill=None, line=None, radius=0.04, alpha=None, lw=0.9):
    shp = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(x), Inches(y), Inches(w), Inches(h))
    try:
        shp.adjustments[0] = radius
    except Exception:
        pass
    shp.shadow.inherit = False
    if fill is None:
        shp.fill.background()
    else:
        shp.fill.solid()
        shp.fill.fore_color.rgb = fill
        if alpha is not None:
            _alpha(shp, alpha)
    if line is None:
        shp.line.fill.background()
    else:
        shp.line.color.rgb = line
        shp.line.width = Pt(lw)
    shp.text_frame.word_wrap = True
    return shp


def oval(slide, x, y, d, fill, alpha=None, line=None, lw=1.0):
    shp = slide.shapes.add_shape(MSO_SHAPE.OVAL, Inches(x), Inches(y), Inches(d), Inches(d))
    shp.shadow.inherit = False
    shp.fill.solid()
    shp.fill.fore_color.rgb = fill
    if alpha is not None:
        _alpha(shp, alpha)
    if line is None:
        shp.line.fill.background()
    else:
        shp.line.color.rgb = line
        shp.line.width = Pt(lw)
    return shp


def hline(slide, x, y, w, color=LINE, thick=1.0):
    ln = slide.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(x), Inches(y), Inches(x + w), Inches(y))
    ln.line.color.rgb = color
    ln.line.width = Pt(thick)


def vline(slide, x, y, h, color=LINE, thick=1.0):
    ln = slide.shapes.add_connector(MSO_CONNECTOR.STRAIGHT, Inches(x), Inches(y), Inches(x), Inches(y + h))
    ln.line.color.rgb = color
    ln.line.width = Pt(thick)


def text(slide, x, y, w, h, s, size, color=WHITE, font=SANS, bold=False, align=PP_ALIGN.LEFT,
         line=1.12, track=None):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.word_wrap = True
    tf.margin_left = 0
    tf.margin_right = 0
    tf.margin_top = 0
    tf.margin_bottom = 0
    lines = str(s).split("\n")
    for i, ln_text in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        p.line_spacing = line
        run = p.add_run()
        run.text = ln_text
        f = run.font
        f.name = font
        f.size = Pt(size)
        f.bold = bold
        f.color.rgb = color
        if track:
            rPr = run._r.get_or_add_rPr()
            rPr.set("spc", str(track))
    return box


def eyebrow(slide, s, x=M, y=0.3, color=SOFT, w=7.0):
    text(slide, x, y, w, 0.22, s.upper(), 8, color, SANS, True, track=190)


def pill(slide, x, y, w, label, color=SOFT, fill=PANEL2, border=LINE, size=8):
    rect(slide, x, y, w, 0.27, fill, border, radius=0.5)
    text(slide, x, y + 0.075, w, 0.16, label, size, color, SANS, True, PP_ALIGN.CENTER, track=60)


def photo_cover(slide, path, x, y, w, h, border=LINE):
    if not os.path.exists(path):
        rect(slide, x, y, w, h, PANEL, border, radius=0.02)
        return
    pic = slide.shapes.add_picture(path, Inches(x), Inches(y), Inches(w), Inches(h))
    try:
        pic.crop_left = pic.crop_right = pic.crop_top = pic.crop_bottom = 0
    except Exception:
        pass
    pic.line.color.rgb = border
    pic.line.width = Pt(0.9)



def shot(slide, name, x, y, w, h, border=LINE, focus="top"):
    """Place a real app screenshot, cover-cropped into the frame."""
    path = os.path.join(SHOTS, name)
    if not os.path.exists(path):
        rect(slide, x, y, w, h, PANEL, border, radius=0.03)
        return None
    iw, ih = Image.open(path).size
    target, src = w / h, iw / ih
    pic = slide.shapes.add_picture(path, Inches(x), Inches(y), Inches(w), Inches(h))
    if src > target:
        keep = target / src
        crop = (1 - keep) / 2
        pic.crop_left = pic.crop_right = crop
    else:
        keep = src / target
        if focus == "top":
            pic.crop_bottom = 1 - keep
        elif focus == "bottom":
            pic.crop_top = 1 - keep
        else:
            crop = (1 - keep) / 2
            pic.crop_top = pic.crop_bottom = crop
    pic.line.color.rgb = border
    pic.line.width = Pt(0.9)
    return pic


def paint_bg(slide, fill=BG):
    """Paint the slide background. Without this a blank layout stays white and
    every light-on-dark label disappears in PowerPoint and Google Slides."""
    try:
        bg = slide.background
        bg.fill.solid()
        bg.fill.fore_color.rgb = fill
    except Exception:
        rect(slide, -0.05, -0.05, W + 0.1, H + 0.1, fill, None, radius=0)


def chrome(slide, num, section):
    paint_bg(slide)
    eyebrow(slide, "SWIGGY CAMPUSCIRCLE · SMART CAMPUS GROUP FOOD DELIVERY PLATFORM", M, 0.3, SOFT, 8.5)
    text(slide, 11.1, 0.3, 1.6, 0.2, f"{num:02d} / 05", 8, FAINT, MONO, False, PP_ALIGN.RIGHT, track=80)
    hline(slide, M, 7.12, W - 2 * M, LINE, 0.8)
    text(slide, M, 7.2, 7.2, 0.18, "INDEPENDENT STUDENT ENTRY · NOT AFFILIATED WITH SWIGGY · PRIVATE PREVIEW ONLY", 6.2, FAINT, SANS, False, track=40)
    text(slide, W - M - 3.4, 7.2, 3.4, 0.18, section.upper(), 6.2, FAINT, SANS, True, PP_ALIGN.RIGHT, track=80)


def notes(slide, body):
    slide.notes_slide.notes_text_frame.text = body


# ─── slide 1 · campus insight ───────────────────────────────────────────────
def slide_insight(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    chrome(s, 1, "Campus insight")

    pill(s, M, 0.9, 1.5, "FOOD FOR THOUGHT 2.0")
    pill(s, M + 1.6, 0.9, 1.12, "SWIGGY MCP", MINT, RGBColor(0x10, 0x1F, 0x1B), RGBColor(0x27, 0x4A, 0x3E))
    pill(s, M + 2.82, 0.9, 0.95, "n = 214", AMBER, RGBColor(0x22, 0x19, 0x08), RGBColor(0x4A, 0x34, 0x10))

    text(s, M, 1.34, 6.75, 1.85, "The campus doesn't\norder one meal\nat a time.", 33, WHITE, SERIF, line=0.99)
    text(s, M, 3.36, 6.55, 0.95,
         "Swiggy is priced for a single student. But 4,800 students already buy dinner\n"
         "together — in WhatsApp, on one person's card, with three friends settling up\n"
         "later. The unit of ordering is wrong, not the food.",
         10.5, SOFT, SANS, line=1.42)

    photo_cover(s, os.path.join(FOOD, "campus-circle.jpg"), 7.55, 0.95, 5.16, 2.72)
    text(s, 7.72, 3.22, 4.4, 0.2, "BLOCK C · 9:40 PM", 7, RGBColor(0xFF, 0xD9, 0xB8), SANS, True, track=130)

    rect(s, 7.55, 3.92, 5.16, 2.93, PANEL, LINE, radius=0.05)
    text(s, 7.78, 4.08, 4.7, 0.22, "WHAT 214 STUDENTS TOLD US", 8.5, AMBER, SANS, True, track=110)
    text(s, 7.78, 4.32, 4.7, 0.2, "3 campuses · walk-up survey + 14 hostel interviews · Feb–Mar", 7.5, FAINT, SANS)

    rows = [
        ("Abandoned an order at the fee screen", 71, ORANGE),
        ("Food arrives lukewarm at least half the time", 64, ORANGE),
        ("Ordered 'together' via WhatsApp last month", 58, AMBER),
    ]
    y = 4.62
    for label, val, col in rows:
        text(s, 7.78, y, 3.5, 0.22, label, 8.6, SOFT, SANS)
        text(s, 7.78, y, 4.7, 0.22, f"{val}%", 10.5, col, SANS, True, PP_ALIGN.RIGHT)
        rect(s, 7.78, y + 0.27, 4.7, 0.075, RGBColor(0x24, 0x25, 0x2E), None, radius=0.5)
        rect(s, 7.78, y + 0.27, 4.7 * val / 100, 0.075, col, None, radius=0.5)
        y += 0.53

    text(s, 7.78, 6.24, 4.7, 0.38,
         "The fee is the complaint. The coordination is the real cost: every group\n"
         "order has a payer, a messenger and a chase.",
         7.4, FAINT, SANS, line=1.3)

    rect(s, M, 4.56, 6.55, 1.06, PANEL, LINE, radius=0.05)
    vline(s, M, 4.56, 1.06, ORANGE, 2.4)
    text(s, M + 0.22, 4.68, 6.05, 0.8,
         "“By the time it reaches the gate, the fries are sad and\n"
         "the bill is ₹70 more than the food.”",
         10.5, WHITE, SERIF, line=1.25)
    text(s, M + 0.22, 5.33, 5.9, 0.2, "2ND-YEAR STUDENT · BLOCK A · 14 HOSTEL INTERVIEWS", 6.8, FAINT, SANS, track=100)

    facts = [
        ("₹59", "door fee on\na ₹178 meal"),
        ("9–14 km", "one rider trip,\none student"),
        ("8 orders", "one pass,\none rider"),
    ]
    x = M
    for val, label in facts:
        text(s, x, 5.92, 1.0, 0.36, val, 17, AMBER, SANS, True)
        text(s, x + 1.04, 5.96, 1.12, 0.5, label, 7.0, SOFT, SANS, line=1.15)
        x += 2.25

    rect(s, M, 6.6, 6.55, 0.34, RGBColor(0x1E, 0x13, 0x07), RGBColor(0x4A, 0x2C, 0x0C), radius=0.35)
    text(s, M + 0.16, 6.68, 6.2, 0.2,
         "ONE KITCHEN RUN INSTEAD OF THIRTY RIDER TRIPS · one pass, one rider, one payment per student.",
         7.2, RGBColor(0xFF, 0xC2, 0x8C), SANS, True)

    notes(s, "Open with the behaviour, not the product. This campus has 4,800 students, 2,100 of them in hostels, " \
             "and they already order together — in WhatsApp, on one person's card. We surveyed 214 students across " \
             "three campuses and interviewed fourteen hostel residents. Seventy-one percent have abandoned an order " \
             "at the fee screen; sixty-four percent say food arrives lukewarm at least half the time; fifty-eight " \
             "percent ordered together through WhatsApp in the last month. The fee is the visible complaint. The " \
             "hidden cost is coordination: every group order needs a payer, a messenger and someone to chase. So we " \
             "are not changing the food or the fleet. We are changing the unit of ordering: a time-limited run that " \
             "many students join with their own cart, one rider carries the batch, and each student pays for exactly " \
             "their own food, once.")


# ─── slide 2 · proposed solution ────────────────────────────────────────────
def slide_solution(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    chrome(s, 2, "Proposed solution")

    text(s, M, 0.95, 7.7, 1.55, "One run. Eight orders.\nOne payment each.", 32, WHITE, SERIF, line=1.0)
    text(s, M, 2.28, 7.45, 0.72,
         "A personal cart inside a time-limited kitchen run. No member list, no shared bill, no\n"
         "one fronting the money — the batch lowers the delivery fee, nothing else.",
         9.8, SOFT, SANS, line=1.35)

    photo_cover(s, os.path.join(FOOD, "hero-spread.jpg"), 8.55, 0.95, 4.16, 2.34)
    rect(s, 8.72, 2.78, 2.5, 0.3, BG, RGBColor(0x3A, 0x2A, 0x18), radius=0.5, alpha=88)
    text(s, 8.86, 2.86, 2.3, 0.2, "ONE KITCHEN PASS", 7, AMBER, SANS, True, track=90)

    cards = [
        ("01", "PERSONAL CART", "Your account, your dishes, your caps. No floor list, no member directory, no exposure.", "72 DISHES · 12 KITCHENS", ORANGE),
        ("02", "TIME + RUN RULES", "Cut-off, dispatch, arrival. Under ₹199 +₹15; 10 km+ kitchen +₹12; fresh-cook +₹8; late join +₹25. All itemised.", "3 RUNS / DAY · SERVER-PRICED", AMBER),
        ("03", "DIRECT PAYMENT", "A real UPI QR plus a 12-digit UTR verified by ops — or cash collected at the door. The browser cannot mark itself paid.", "1 ORDER · 1 PAYER · 0 DUES", MINT),
        ("04", "OTP HANDOVER", "Only the claimed rider, only with the 4 digits on the student's tracker, closes the order.", "4-DIGIT OTP · GPS · CHAT", VIOLET),
    ]
    x = M
    for num, title, desc, meta, col in cards:
        rect(s, x, 3.12, 2.9, 1.46, PANEL, LINE, radius=0.05)
        oval(s, x + 0.16, 3.26, 0.33, RGBColor(0x22, 0x1B, 0x12), None, col, 0.9)
        text(s, x + 0.16, 3.34, 0.33, 0.18, num, 7.2, col, SANS, True, PP_ALIGN.CENTER)
        text(s, x + 0.58, 3.31, 2.1, 0.24, title, 9.6, WHITE, SANS, True, track=20)
        text(s, x + 0.16, 3.74, 2.58, 0.62, desc, 8.2, SOFT, SANS, line=1.26)
        text(s, x + 0.16, 4.32, 2.58, 0.2, meta, 6.2, FAINT, SANS, True, track=60)
        x += 3.05

    # fee panel
    rect(s, M, 4.76, 7.55, 2.1, PANEL, LINE, radius=0.04)
    text(s, M + 0.2, 4.9, 5.6, 0.2, "THE FEE FALLS BECAUSE THE RUN SHARES A RIDER", 8.2, AMBER, SANS, True, track=90)
    text(s, M + 0.2, 5.12, 7.05, 0.36, "Door ₹59  ·  campus counter ₹29  ·  full basket ₹11", 15.5, WHITE, SANS, True)
    text(s, M + 0.2, 5.5, 6.4, 0.2,
         "Unlocks: 3 dishes -₹4 · 6 dishes -₹6 · ₹499 basket -₹4 · ₹799 basket -₹4. Floor ₹9.", 8, SOFT, SANS)

    ladder = [
        ("Door delivery · solo basket", "₹59", 1.0, ROSE),
        ("Campus counter · base", "₹29", 0.49, AMBER),
        ("6 dishes + ₹799 · one run", "₹11", 0.19, MINT),
    ]
    y = 5.78
    for label, price, frac, col in ladder:
        text(s, M + 0.2, y, 2.9, 0.2, label, 8, SOFT, SANS)
        text(s, M + 5.75, y, 0.85, 0.2, price, 9, col, SANS, True, PP_ALIGN.RIGHT)
        rect(s, M + 3.2, y + 0.04, 2.45, 0.09, RGBColor(0x24, 0x25, 0x2E), None, radius=0.5)
        rect(s, M + 3.2, y + 0.04, 2.45 * frac, 0.09, col, None, radius=0.5)
        y += 0.34

    # real checkout screenshot — payment is the trust moment
    shot(s, "checkout-v4-qr.png", 8.4, 4.76, 4.31, 2.1, RGBColor(0x4A, 0x34, 0x10), focus="middle")
    rect(s, 8.4, 6.42, 4.31, 0.44, BG, None, radius=0, alpha=82)
    text(s, 8.55, 6.55, 4.0, 0.22, "REAL CHECKOUT · QR + UTR OR CASH ON DELIVERY",
         6.4, RGBColor(0xFF, 0xD9, 0xB8), SANS, True, track=50)

    notes(s, "The product is four moves, all visible in the prototype. One: a personal cart — your account, your " \
             "dishes, hard caps. There is deliberately no member list, no floor directory, no shared bill; those were " \
             "privacy liabilities and social debt, so we removed them. Two: a time window — cut-off, dispatch, " \
             "arrival — validated on the server from the run id, not from a client timestamp. Joining after cut-off " \
             "is allowed but costs a twenty-five rupee late fee because the kitchen has already sealed. After " \
             "dispatch the run is closed. Three: direct payment — one authorisation per order, server-priced. Four: " \
             "an OTP handover — the rider typed four digits at the counter, and only that closes the order. And the " \
             "fee ladder is honest: fifty-nine at the door, twenty-nine at a campus counter, as low as eleven with a " \
             "full basket, because one rider is carrying eight orders. The main app now exposes the full run economics: " \
             "the live board shows each window and its cut-off; a small basket under one hundred ninety-nine rupees adds " \
             "fifteen, a kitchen over ten kilometres adds twelve, a dish cooked to order adds eight, and a late join adds " \
             "twenty-five. Every add-on is itemised in the cart, on the receipt and in the admin ledger. Three apps — " \
             "customer, partner, admin — sit on one backend, and a refresh control on every surface forces a fresh read " \
             "if a demo network drops the live stream.")


# ─── slide 3 · prototype ────────────────────────────────────────────────────
def slide_journey(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    chrome(s, 3, "Working prototype")

    text(s, M, 0.94, 7.8, 0.5, "Three apps. One live run.", 27, WHITE, SERIF, line=1.0)
    text(s, 8.35, 0.98, 4.35, 0.95,
         "These are screenshots of the running build — a student scans a real UPI QR, a rider claims the whole run, and an OTP updates all three apps at once.",
         8.8, SOFT, SANS, line=1.38)

    # customer — big visual anchor
    pill(s, M, 1.52, 1.9, "CUSTOMER APP · LIVE", ORANGE, RGBColor(0x22, 0x15, 0x06), RGBColor(0x4A, 0x2C, 0x0C))
    text(s, M + 2.0, 1.54, 4.4, 0.22, "Category > dishes > cart", 9.4, WHITE, SANS, True)
    rect(s, M, 1.86, 6.56, 3.35, PANEL, LINE, radius=0.03)
    shot(s, "store-category-v3.png", M + 0.07, 1.93, 6.42, 3.21, RGBColor(0x3A, 0x2A, 0x18))
    rect(s, M, 1.86, 6.56, 0.055, ORANGE, None, radius=0)

    # partner
    pill(s, 7.42, 1.52, 1.7, "PARTNER APP", MINT, RGBColor(0x10, 0x1F, 0x1B), RGBColor(0x27, 0x4A, 0x3E))
    text(s, 9.24, 1.54, 3.4, 0.22, "Claim run · GPS · OTP", 9.2, WHITE, SANS, True)
    shot(s, "delivery-v3.png", 7.42, 1.86, 5.3, 1.58, RGBColor(0x27, 0x4A, 0x3E))
    rect(s, 7.42, 1.86, 5.3, 0.05, MINT, None, radius=0)

    # admin
    pill(s, 7.42, 3.6, 1.35, "ADMIN", VIOLET, RGBColor(0x17, 0x14, 0x28), RGBColor(0x3B, 0x32, 0x5E))
    text(s, 8.9, 3.62, 3.8, 0.22, "Payment ledger · verify UTR", 9.2, WHITE, SANS, True)
    shot(s, "admin-transactions-v3.png", 7.42, 3.9, 5.3, 1.52, RGBColor(0x3B, 0x32, 0x5E), focus="middle")
    rect(s, 7.42, 3.9, 5.3, 0.05, VIOLET, None, radius=0)

    # one payment, visible everywhere
    rect(s, M, 5.52, 12.1, 1.42, PANEL2, LINE, radius=0.04)
    text(s, M + 0.2, 5.64, 3.2, 0.2, "ONE ORDER, FIVE LIVE HANDOFFS", 7.6, AMBER, SANS, True, track=100)
    steps = [
        ("SCAN", "UPI QR\nwith order ref", ORANGE),
        ("PROVE", "12-digit UTR\nops verifies", AMBER),
        ("CLAIM", "rider takes\nthe whole run", MINT),
        ("MOVE", "GPS + stage\nin real time", VIOLET),
        ("CLOSE", "OTP closes\nall 3 apps", ROSE),
    ]
    x = M + 0.22
    for i, (tag, detail, col) in enumerate(steps):
        oval(s, x, 5.98, 0.18, col)
        text(s, x + 0.27, 5.92, 1.15, 0.2, tag, 7.8, WHITE, SANS, True, track=60)
        text(s, x + 0.27, 6.14, 1.62, 0.42, detail, 7.2, SOFT, SANS, line=1.22)
        if i < len(steps) - 1:
            text(s, x + 1.92, 5.95, 0.3, 0.2, ">", 10, RGBColor(0x4A, 0x4B, 0x5A), SANS, True)
        x += 2.3

    notes(s, "This slide is the product, not a mock. Every panel is a screenshot of the running build. The customer " \
             "app browses categories that show actual dishes, builds a personal cart, and pays by scanning a real NPCI " \
             "UPI QR that carries the order reference. The browser cannot mark itself paid: the order needs a 12-digit " \
             "UTR, stored once and verified by ops in the admin ledger, or the student chooses cash on delivery and the " \
             "rider collects at handover. On the partner side a rider signs in with a phone and PIN, claims a whole run " \
             "atomically — it disappears for every other rider — shares GPS, advances stages and types the student's OTP. " \
             "The admin console is the control room: every order, every rider, every customer and every transaction, with " \
             "a payment ledger that can verify a UTR, mark cash collected or refund. The moment the OTP is verified, the " \
             "customer tracker, the rider app and the admin console all show the same delivered state, and the receipt " \
             "is emailed. Demo campus addresses are delivered to the operator's universal inbox so no demo mail bounces.")


# ─── slide 4 · business impact ──────────────────────────────────────────────
def slide_impact(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    chrome(s, 4, "Business impact")

    text(s, M, 0.95, 8.7, 1.3, "₹16 to move a meal.\nNot ₹55.", 30, WHITE, SANS, True, line=1.08)
    text(s, 8.9, 1.0, 3.8, 0.9,
         "One campus, 620 meals a day, 55% adoption. Same kitchens, same riders, eight orders per run.",
         9, SOFT, SANS, line=1.35)

    kpis = [
        ("₹16", "batch delivery cost per meal, down from ₹55", MINT),
        ("₹62", "contribution per ₹250 order, ~25% of GOV", AMBER),
        ("8×", "fewer rider trips: 620 trips become ~78 runs", WHITE),
        ("<6 mo", "pilot payback at 30% adoption", VIOLET),
    ]
    x = M
    for val, label, col in kpis:
        rect(s, x, 2.42, 2.95, 0.98, PANEL, LINE, radius=0.06)
        text(s, x + 0.16, 2.52, 2.6, 0.4, val, 18, col, SANS, True)
        text(s, x + 0.16, 2.95, 2.65, 0.36, label, 7.4, SOFT, SANS, line=1.2)
        x += 3.04

    # cost bars
    rect(s, M, 3.6, 5.62, 2.32, PANEL, LINE, radius=0.04)
    text(s, M + 0.2, 3.72, 4.8, 0.2, "DELIVERY COST PER MEAL", 7.8, AMBER, SANS, True, track=100)
    bars = [("Today · one rider, one order", "₹55", 1.0, ROSE), ("Circles · one rider, eight orders", "₹16", 0.29, MINT)]
    y = 4.04
    for label, val, frac, col in bars:
        text(s, M + 0.2, y, 3.9, 0.22, label, 8.6, SOFT, SANS)
        text(s, M + 4.9, y, 0.6, 0.22, val, 9.6, col, SANS, True, PP_ALIGN.RIGHT)
        rect(s, M + 0.2, y + 0.3, 4.9, 0.16, RGBColor(0x24, 0x25, 0x2E), None, radius=0.5)
        rect(s, M + 0.2, y + 0.3, 4.9 * frac, 0.16, col, None, radius=0.5)
        y += 0.92
    text(s, M + 0.2, 5.62, 5.1, 0.22,
         "Rider run ₹70 ÷ 8 orders + ₹7 counter + ₹5 support = ₹20.75; ~₹16 at a 10-order run.",
         7.4, FAINT, SANS)

    # unit economics table
    rect(s, 6.42, 3.6, 6.3, 2.32, PANEL, LINE, radius=0.04)
    text(s, 6.62, 3.72, 5.7, 0.2, "UNIT ECONOMICS · ONE ₹250 PERSONAL ORDER", 7.8, AMBER, SANS, True, track=70)
    rows = [
        ("Food basket", "₹250", "GOV", SOFT),
        ("Commission @ 20%", "₹50", "revenue", WHITE),
        ("Counter delivery fee", "₹29", "revenue", WHITE),
        ("Platform + GST share", "₹4", "revenue", WHITE),
        ("Rider + counter + support", "-₹20.75", "cost", ROSE),
        ("Contribution", "₹62.25", "~25% of GOV", MINT),
    ]
    y = 4.02
    for label, val, tag, col in rows:
        text(s, 6.62, y, 2.85, 0.2, label, 7.8, SOFT, SANS)
        text(s, 9.5, y, 1.05, 0.2, val, 8.2, col, SANS, True, PP_ALIGN.RIGHT)
        text(s, 10.7, y, 1.75, 0.2, tag, 7.0, FAINT, SANS, align=PP_ALIGN.RIGHT)
        hline(s, 6.62, y + 0.25, 5.85, RGBColor(0x22, 0x23, 0x2C), 0.6)
        y += 0.3

    rect(s, M, 6.06, 12.1, 0.66, PANEL, LINE, radius=0.05)
    text(s, M + 0.2, 6.17, 2.4, 0.2, "WHERE THE MONEY IS", 7.2, AMBER, SANS, True, track=100)
    text(s, M + 2.5, 6.14, 9.3, 0.44,
         "Delivery fee revenue covers the batch; commission carries margin. Late fee (₹25) is priority ops revenue, "
         "not a profit line — it exists to protect the kitchen cut-off.",
         8.2, SOFT, SANS, line=1.35)

    notes(s, "One number reframes the economics: it costs fifty-five rupees to move one student's meal today. In a " \
             "run, a rider carries eight personal orders for about seventy rupees, plus seven for the staffed counter " \
             "and five for support — roughly sixteen rupees a meal, a seventy-one percent reduction. The order is " \
             "still a normal Swiggy order: two hundred and fifty rupee basket, twenty percent commission, twenty-nine " \
             "rupee counter delivery fee, about sixty-two rupees of contribution after the batch cost. At 620 meals a " \
             "day and 55 percent adoption, that is roughly one point five lakh of GOV a day and thirty-eight thousand " \
             "of contribution on one campus. The late fee is not a profit centre — it protects the cut-off. The pilot " \
             "pays back inside six months even at 30 percent adoption.")


# ─── slide 5 · execution ────────────────────────────────────────────────────
def slide_execution(prs):
    s = prs.slides.add_slide(prs.slide_layouts[6])
    chrome(s, 5, "Execution plan")

    text(s, M, 0.95, 5.6, 1.75, "Three campuses.\nTwelve weeks.\nNineteen lakh rupees.", 29, WHITE, SERIF, line=1.02)
    text(s, M, 2.62, 5.25, 0.68,
         "One campus proves the frequency lift; three prove the operating model. Every assumption on the previous "
         "slide is replaced with measured data by week 12.",
         8.8, SOFT, SANS, line=1.35)

    rect(s, M, 3.42, 5.3, 1.98, PANEL, LINE, radius=0.04)
    text(s, M + 0.18, 3.54, 4.4, 0.2, "₹19 L PILOT BUDGET", 7.8, AMBER, SANS, True, track=110)
    items = [("Counter fit-out + hosting", "₹6.0 L"), ("Rider batch incentives", "₹5.0 L"),
             ("Product + MCP integration", "₹3.0 L"), ("Research + measurement", "₹2.5 L"),
             ("Contingency", "₹2.5 L")]
    y = 3.82
    for label, val in items:
        text(s, M + 0.18, y, 3.8, 0.2, label, 7.8, SOFT, SANS)
        text(s, M + 4.35, y, 0.8, 0.2, val, 7.8, WHITE, SANS, True, PP_ALIGN.RIGHT)
        y += 0.24
    hline(s, M + 0.18, 5.08, 4.95, RGBColor(0x2E, 0x2A, 0x20), 0.8)
    text(s, M + 0.18, 5.14, 3.8, 0.2, "TOTAL", 8, WHITE, SANS, True, track=60)
    text(s, M + 4.35, 5.14, 0.8, 0.2, "₹19.0 L", 8.4, AMBER, SANS, True, PP_ALIGN.RIGHT)

    rect(s, M, 5.58, 5.3, 1.27, RGBColor(0x10, 0x1F, 0x1B), RGBColor(0x27, 0x4A, 0x3E), radius=0.04)
    text(s, M + 0.18, 5.7, 4.9, 0.2, "WHAT WEEK 12 MUST PROVE", 7.4, MINT, SANS, True, track=100)
    text(s, M + 0.18, 5.94, 4.95, 0.8,
         "Repeat runs 40%+ · on-time 92%+ · OTP success 99%+\n"
         "cost per order ₹18 or less · counter handoff under 90 seconds",
         8, WHITE, SANS, line=1.45)

    rect(s, 6.12, 0.95, 6.6, 2.36, PANEL, LINE, radius=0.04)
    text(s, 6.3, 1.07, 5.8, 0.2, "12-WEEK PILOT · THREE CAMPUSES", 7.8, AMBER, SANS, True, track=110)
    for i, wk in enumerate(["W1", "W4", "W7", "W10"]):
        text(s, 7.55 + i * 1.28, 1.32, 0.5, 0.18, wk, 6.2, FAINT, SANS)
    tracks = [
        ("Partner MoUs", 0.06, 0.30, ORANGE),
        ("Baseline study", 0.16, 0.28, AMBER),
        ("Product build", 0.28, 0.34, VIOLET),
        ("Campus pilot", 0.52, 0.36, MINT),
        ("Scale decision", 0.84, 0.14, ROSE),
    ]
    y = 1.62
    for label, start, span, col in tracks:
        text(s, 6.3, y + 0.02, 1.15, 0.18, label, 7.2, SOFT, SANS)
        rect(s, 7.55, y, 4.9, 0.16, RGBColor(0x22, 0x23, 0x2C), None, radius=0.5)
        rect(s, 7.55 + 4.9 * start, y, 4.9 * span, 0.16, col, None, radius=0.5)
        y += 0.31

    photo_cover(s, os.path.join(FOOD, "late-night.jpg"), 6.12, 3.42, 6.6, 1.42)
    rect(s, 6.12, 4.5, 6.6, 0.34, BG, None, radius=0, alpha=72)
    text(s, 6.3, 4.58, 6.2, 0.2, "THE 11 PM TEST · IF THE BATCH WORKS AFTER MIDNIGHT, IT WORKS ALL DAY",
         6.6, RGBColor(0xFF, 0xD9, 0xB8), SANS, True, track=70)

    rect(s, 6.12, 5.0, 6.6, 1.1, PANEL, LINE, radius=0.04)
    text(s, 6.3, 5.1, 6.2, 0.2, "RISK / MITIGATION", 7.4, ROSE, SANS, True, track=100)
    text(s, 6.3, 5.32, 6.2, 0.66,
         "Counter partner no-show: revenue share + SLA, two counters per campus.\n"
         "Rider supply at peak: batch incentive per completed run, not per delivery.",
         7.6, SOFT, SANS, line=1.35)

    rect(s, 6.12, 6.22, 6.6, 0.63, RGBColor(0x1E, 0x13, 0x07), RGBColor(0x4A, 0x2C, 0x0C), radius=0.05)
    text(s, 6.3, 6.3, 6.2, 0.46,
         "GO / NO-GO   Repeat runs > 40% and contribution > ₹50/order: scale to 30 campuses.\n"
         "PUBLISHING   Private preview only until Swiggy gives written approval.",
         7.2, RGBColor(0xFF, 0xC2, 0x8C), SANS, True, line=1.28)

    notes(s, "Execution is deliberately small and measurable. Nineteen lakh rupees over twelve weeks across three " \
             "campuses. Six lakh for counter fit-out and hosting, five for rider batch incentives, three for product " \
             "and MCP integration, two and a half for research, and two and a half contingency. The gantt shows the " \
             "critical path: partner MoUs first, the baseline instrument in parallel, product build through weeks " \
             "four to seven, then the three-campus pilot from week seven to eleven, with a scale decision in the " \
             "final fortnight. Week twelve has hard gates: forty percent repeat runs, ninety-two percent on-time, " \
             "ninety-nine percent OTP success, cost per order at eighteen rupees or less, and a counter handoff " \
             "under ninety seconds. If those hold, we scale. And one non-negotiable: this stays a private preview " \
             "until Swiggy approves any public launch.")


def main():
    prs = Presentation()
    prs.slide_width = Inches(W)
    prs.slide_height = Inches(H)

    slide_insight(prs)
    slide_solution(prs)
    slide_journey(prs)
    slide_impact(prs)
    slide_execution(prs)

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    prs.save(OUT)
    print(f"saved {OUT} · {len(prs.slides)} slides")


if __name__ == "__main__":
    main()
