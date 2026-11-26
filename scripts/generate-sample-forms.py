#!/usr/bin/env python3
"""Generate synthetic Nigerian clinic paper-form JPEGs for FieldKeep demos.

Output (git-tracked):
  public/samples/shift-register-enugu.jpg
  public/samples/referral-slip-lokoja.jpg

Each image is clearly labelled in the bottom margin:
  SYNTHETIC DEMO FORM — FICTITIOUS DATA
"""

from __future__ import annotations

import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageEnhance

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public" / "samples"
FONT_DIR = Path("/usr/share/fonts/truetype/sand-box/google")

PRINT_REG = FONT_DIR / "IBM Plex Serif" / "IBMPlexSerif-Regular.ttf"
PRINT_MED = FONT_DIR / "IBM Plex Serif" / "IBMPlexSerif-Medium.ttf"
PRINT_BOLD = FONT_DIR / "IBM Plex Serif" / "IBMPlexSerif-Bold.ttf"
HAND = FONT_DIR / "Patrick Hand" / "PatrickHand-Regular.ttf"
HAND2 = FONT_DIR / "Caveat" / "Caveat-VariableFont_wght.ttf"
SCRIPT = FONT_DIR / "Homemade Apple" / "HomemadeApple-Regular.ttf"
MARKER = FONT_DIR / "Permanent Marker" / "PermanentMarker-Regular.ttf"

BANNER = "SYNTHETIC DEMO FORM — FICTITIOUS DATA"

INK_BLUE = (28, 62, 118, 230)
INK_BLUE_LIGHT = (36, 72, 130, 200)
INK_BLACK = (28, 28, 28, 230)
INK_RED = (156, 28, 28, 230)
PRINT_INK = (28, 36, 40, 255)
RULE = (170, 196, 214, 180)
RULE_DARK = (120, 150, 170, 160)
HEADER_BG = (16, 84, 68, 255)
HEADER_FG = (248, 246, 236, 255)
PAPER = (243, 232, 204)
PAPER_ALT = (247, 238, 214)
DESK = (92, 68, 48)


def font(path: Path, size: int) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(str(path), size=size)


def paper_texture(w: int, h: int, rng: random.Random) -> Image.Image:
    img = Image.new("RGB", (w, h), PAPER)
    px = img.load()
    for y in range(h):
        # subtle horizontal fibre / wash
        wash = int(4 * math.sin(y / 37.0))
        for x in range(w):
            n = rng.randint(-10, 9) + wash
            # faint foxing in the corners
            edge = min(x, y, w - 1 - x, h - 1 - y)
            fox = 8 if edge < 40 and rng.random() < 0.04 else 0
            r, g, b = PAPER
            if (x + y) % 17 == 0:
                n -= 3
            px[x, y] = (
                max(0, min(255, r + n + fox)),
                max(0, min(255, g + n - fox // 2)),
                max(0, min(255, b + n - fox)),
            )
    return img


def wrap(draw: ImageDraw.ImageDraw, text: str, fnt: ImageFont.FreeTypeFont, max_w: int) -> list[str]:
    words = text.split()
    lines: list[str] = []
    cur = ""
    for w in words:
        trial = w if not cur else f"{cur} {w}"
        if draw.textlength(trial, font=fnt) <= max_w:
            cur = trial
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines or [""]


def draw_text(
    draw: ImageDraw.ImageDraw,
    xy: tuple[int, int],
    text: str,
    fnt: ImageFont.FreeTypeFont,
    fill,
    max_w: int | None = None,
    leading: float = 1.15,
) -> int:
    x, y = xy
    lines = wrap(draw, text, fnt, max_w) if max_w else [text]
    ascent, descent = fnt.getmetrics()
    lh = int((ascent + descent) * leading)
    for i, line in enumerate(lines):
        # tiny baseline wobble for handwriting fonts
        wobble = 0
        if fnt.path and ("Patrick" in fnt.path or "Caveat" in fnt.path or "Homemade" in fnt.path):
            wobble = (i % 3) - 1
        draw.text((x, y + wobble), line, font=fnt, fill=fill)
        y += lh
    return y


def stamp_banner(base: Image.Image, rng: random.Random) -> Image.Image:
    """Red italic banner along the bottom margin, plus a faint 'SAMPLE' watermark."""
    w, h = base.size
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    fnt = font(PRINT_BOLD, 28)
    tw = d.textlength(BANNER, font=fnt)
    pad_x, pad_y = 16, 8
    box_w, box_h = int(tw + pad_x * 2), 44
    x = (w - box_w) // 2
    y = h - 62
    d.rounded_rectangle((x, y, x + box_w, y + box_h), radius=4, fill=(158, 24, 24, 230))
    d.text((x + pad_x, y + 6), BANNER, font=fnt, fill=(255, 248, 240, 255))

    # faint diagonal watermark
    mark = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    md = ImageDraw.Draw(mark)
    wf = font(PRINT_BOLD, 90)
    md.text((w // 8, h // 3), "SYNTHETIC  ·  FICTITIOUS", font=wf, fill=(140, 40, 40, 28))
    mark = mark.rotate(18, expand=False, resample=Image.Resampling.BICUBIC)
    overlay = Image.alpha_composite(overlay, mark)
    return Image.alpha_composite(base.convert("RGBA"), overlay)


def photo_finish(form: Image.Image, rng: random.Random, size: tuple[int, int] = (1400, 1860)) -> Image.Image:
    """Place the form on a desk, slight rotation, soft shadow, mild vignette, JPEG-like."""
    fw, fh = form.size
    desk_w, desk_h = size
    desk = Image.new("RGB", (desk_w, desk_h), DESK)
    dpx = desk.load()
    for y in range(desk_h):
        for x in range(desk_w):
            n = rng.randint(-12, 10)
            r, g, b = DESK
            dpx[x, y] = (max(0, r + n), max(0, g + n // 2), max(0, b + n // 3))

    # scale form to sit with a margin
    margin = 70
    scale = min((desk_w - margin * 2) / fw, (desk_h - margin * 2) / fh)
    nw, nh = int(fw * scale), int(fh * scale)
    form_r = form.resize((nw, nh), Image.Resampling.LANCZOS).convert("RGBA")

    # drop shadow
    shadow = Image.new("RGBA", (nw + 40, nh + 40), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle((10, 14, nw + 30, nh + 34), radius=6, fill=(0, 0, 0, 110))
    shadow = shadow.filter(ImageFilter.GaussianBlur(16))

    canvas = desk.convert("RGBA")
    angle = rng.uniform(-1.4, 1.2)
    ox = (desk_w - nw) // 2
    oy = (desk_h - nh) // 2
    canvas.alpha_composite(shadow, (ox - 16, oy - 8))
    canvas.alpha_composite(form_r, (ox, oy))
    canvas = canvas.rotate(angle, resample=Image.Resampling.BICUBIC, expand=False, fillcolor=(*DESK, 255))

    # vignette
    vig = Image.new("L", (desk_w, desk_h), 0)
    vd = ImageDraw.Draw(vig)
    vd.ellipse((-desk_w * 0.1, -desk_h * 0.12, desk_w * 1.1, desk_h * 1.12), fill=255)
    vig = vig.filter(ImageFilter.GaussianBlur(80))
    darkened = ImageEnhance.Brightness(canvas).enhance(0.72)
    canvas = Image.composite(canvas, darkened, vig)
    rgb = canvas.convert("RGB")
    # Mild blur knocks down high-frequency paper grain so JPEG stays small
    # without softening the handwriting much; then a light sharpen recovers edges.
    rgb = rgb.filter(ImageFilter.GaussianBlur(0.45))
    rgb = ImageEnhance.Contrast(rgb).enhance(1.06)
    rgb = ImageEnhance.Color(rgb).enhance(0.96)
    rgb = ImageEnhance.Sharpness(rgb).enhance(1.25)
    return rgb


def make_shift_register(rng: random.Random) -> Image.Image:
    W, H = 1240, 1750
    img = paper_texture(W, H, rng)
    d = ImageDraw.Draw(img, "RGBA")

    # header bar
    d.rectangle((0, 0, W, 168), fill=HEADER_BG)
    title = font(PRINT_BOLD, 28)
    sub = font(PRINT_MED, 22)
    small = font(PRINT_REG, 16)
    d.text((40, 22), "ENUGU STATE PRIMARY HEALTH CARE DEVELOPMENT AGENCY", font=small, fill=HEADER_FG)
    d.text((40, 52), "PHC Eha-Alumona  ·  Ward 2 Night Shift Register", font=title, fill=HEADER_FG)
    d.text((40, 100), "Date: 24 November 2026     Shift: 20:00 – 08:00", font=sub, fill=(220, 236, 226, 255))
    d.text((40, 130), "Night in-charge: Nurse Chioma Nwosu     Morning receiving: CHEW Nnamdi Okeke", font=small, fill=(220, 236, 226, 255))

    # ruled body
    top = 200
    left, right = 36, W - 36
    # column guides
    cols = [left, 150, 430, 760, right]
    headers = ["Time", "Patient / carer", "Contact & address", "Clinical notes / handover"]
    head_f = font(PRINT_BOLD, 15)
    for i, label in enumerate(headers):
        d.text((cols[i] + 6, top), label, font=head_f, fill=PRINT_INK)
    d.line((left, top + 28, right, top + 28), fill=RULE_DARK, width=2)

    # light vertical rules
    for x in cols[1:-1]:
        d.line((x, top + 28, x, H - 150), fill=RULE, width=1)
    # horizontal lines
    y = top + 28
    while y < H - 150:
        d.line((left, y, right, y), fill=RULE, width=1)
        y += 36

    hand = font(HAND, 28)
    hand_sm = font(HAND, 24)
    cave = font(HAND2, 26)
    ink = INK_BLUE

    def cell(col_i: int, y0: int, text: str, fnt=hand, fill=ink, max_lines: int = 6) -> int:
        max_w = cols[col_i + 1] - cols[col_i] - 14
        lines = wrap(d, text, fnt, max_w)
        yy = y0
        for line in lines[:max_lines]:
            d.text((cols[col_i] + 6, yy), line, font=fnt, fill=fill)
            yy += 30
        return yy

    # Entry 1 — ANC, consent signed, later contradiction on gestation
    y = top + 40
    cell(0, y, "20:15")
    cell(1, y, "Ifeoma Okonkwo  (ANC)")
    cell(2, y, "0805 332 7164   9 Umuaga Lane, Eha-Alumona")
    cell(3, y, "Booking visit. She says she is 5 months gone. BP 118/76. Consent: she signed the ward consent book — “I agree for my notes to be used for this handover.”")

    # Entry 2 — child well?
    y = top + 40 + 36 * 5
    cell(0, y, "01:10")
    cell(1, y, "Baby of Chidinma Okafor, 11 mo.")
    cell(2, y, "Mother: Chidinma Okafor  0816 229 4470  Behind St. Mary’s, Eha-Alumona")
    cell(3, y, "Mother said “no fever all night, he dey kampe.” Card worn but readable.")

    # Entry 3 — RED FLAG, contradicts 01:10
    y = top + 40 + 36 * 10
    cell(0, y, "02:40", fill=INK_RED)
    cell(1, y, "same baby — recheck", fill=INK_RED)
    cell(2, y, "same contact as above", fill=INK_RED)
    last = cell(3, y, "RED FLAG — temp 39.2 °C, fitting once. Mother now says “he go dey hot since evening.” This contradicts the 01:10 “no fever” note. Paracetamol given. Refer at dawn if not settling.", fill=INK_RED)
    # red underline
    d.line((cols[3] + 6, last + 2, right - 10, last + 2), fill=INK_RED, width=2)

    # Entry 4 — stock contradiction
    y = top + 40 + 36 * 16
    cell(0, y, "05:00", fnt=cave, fill=INK_BLACK)
    cell(1, y, "Stock note (measles)", fnt=cave, fill=INK_BLACK)
    cell(2, y, "—", fnt=cave, fill=INK_BLACK)
    cell(3, y, "Night staff first wrote “stock OK for tomorrow RI.” At 05:00 Chioma added: “measles fridge empty — 0 vials. Tell morning shift to turn mothers away and call the LGA.”", fnt=cave, fill=INK_BLACK)

    # signatures
    sig = font(SCRIPT, 30)
    print_s = font(PRINT_REG, 16)
    d.text((50, H - 200), "Handover signed (night):", font=print_s, fill=PRINT_INK)
    d.text((50, H - 172), "Chioma Nwosu   07:45", font=sig, fill=INK_BLUE)
    d.text((620, H - 200), "Received (morning):", font=print_s, fill=PRINT_INK)
    d.text((620, H - 172), "Nnamdi Okeke", font=sig, fill=INK_BLACK)

    stamped = stamp_banner(img, rng)
    return photo_finish(stamped, rng, (1200, 1605))


def make_referral_slip(rng: random.Random) -> Image.Image:
    W, H = 1100, 1560
    img = paper_texture(W, H, rng)
    d = ImageDraw.Draw(img, "RGBA")

    # carbon-copy / official form frame
    d.rectangle((28, 28, W - 28, H - 28), outline=(70, 50, 40, 220), width=3)
    d.rectangle((36, 36, W - 36, H - 36), outline=(70, 50, 40, 120), width=1)

    title = font(PRINT_BOLD, 26)
    sub = font(PRINT_MED, 20)
    lab = font(PRINT_REG, 16)
    labb = font(PRINT_BOLD, 16)
    d.text((56, 50), "KOGI STATE HOSPITALS MANAGEMENT BOARD", font=lab, fill=PRINT_INK)
    d.text((56, 80), "PATIENT REFERRAL SLIP", font=title, fill=PRINT_INK)
    d.text((56, 118), "From: PHC Felele, Lokoja", font=sub, fill=PRINT_INK)
    d.text((56, 148), "To: Specialist Hospital, Lokoja", font=sub, fill=PRINT_INK)

    # serial box
    d.rectangle((W - 360, 52, W - 56, 130), outline=(120, 40, 40, 220), width=2)
    d.text((W - 344, 60), "Serial / card ID", font=lab, fill=(120, 40, 40, 255))
    d.text((W - 344, 86), "LKJ-REF-22018", font=font(PRINT_BOLD, 22), fill=(120, 40, 40, 255))

    d.line((56, 188, W - 56, 188), fill=RULE_DARK, width=2)

    # printed field labels + handwritten values
    hand = font(HAND, 30)
    fields = [
        (210, "Date", "25 November 2026"),
        (210, "Time", "14:20"),
        (260, "Patient name", "Amina Lawal"),
        (260, "Age / sex", "27 years  /  Female"),
        (260, "Phone", "0708 441 9052"),
        (320, "Home address", "Compound 4, Gadumo Ward, Lokoja"),
    ]
    y = 210
    for height, label, value in fields:
        d.text((56, y), f"{label}:", font=labb, fill=PRINT_INK)
        # underline
        d.line((240, y + 32, W - 56, y + 32), fill=RULE_DARK, width=1)
        d.text((246, y - 2), value, font=hand, fill=INK_BLUE)
        y += 52

    # clinical box
    box_top = y + 8
    d.rectangle((56, box_top, W - 56, box_top + 280), outline=(120, 40, 40, 200), width=2)
    d.rectangle((56, box_top, W - 56, box_top + 36), fill=(156, 36, 36, 30))
    d.text((68, box_top + 6), "Provisional diagnosis / reason for referral", font=labb, fill=(120, 30, 30, 255))
    body = font(HAND, 28)
    text_y = box_top + 48
    paragraphs = [
        "Labour started about 18 hours ago. Midwife first wrote “progressing well, FHR normal.”",
        "At 14:10: FHR 90, bleeding increased, delayed 2nd stage.",
        "Clinical red flag — urgent referral now. Do not delay at the gate.",
    ]
    for i, para in enumerate(paragraphs):
        fill = INK_RED if i > 0 else INK_BLUE
        text_y = draw_text(d, (68, text_y), para, body, fill, max_w=W - 150, leading=1.05) + 8

    # URGENT stamp
    stamp = Image.new("RGBA", (320, 110), (0, 0, 0, 0))
    sd = ImageDraw.Draw(stamp)
    sd.rounded_rectangle((8, 8, 312, 102), radius=8, outline=(180, 20, 20, 200), width=6)
    sd.text((40, 22), "URGENT", font=font(MARKER, 52), fill=(180, 20, 20, 200))
    stamp = stamp.rotate(-12, expand=True, resample=Image.Resampling.BICUBIC)
    img = img.convert("RGBA")
    img.alpha_composite(stamp, (W - 420, box_top + 160))
    d = ImageDraw.Draw(img, "RGBA")

    # consent box
    ctop = box_top + 306
    d.rectangle((56, ctop, W - 56, ctop + 210), outline=(40, 70, 90, 180), width=2)
    d.text((68, ctop + 8), "Consent for referral and for this slip to travel with the patient", font=labb, fill=PRINT_INK)
    consent = (
        "Husband Ibrahim Lawal said it is okay for her to be referred and for this slip to go with her. "
        "Amina only nodded. We did not read the form in Hausa."
    )
    draw_text(d, (68, ctop + 44), consent, font(HAND, 28), INK_BLACK, max_w=W - 150, leading=1.05)

    # officer
    d.text((56, H - 250), "Referring officer:", font=labb, fill=PRINT_INK)
    d.text((56, H - 214), "Midwife Blessing Attah, PHC Felele", font=font(HAND, 28), fill=INK_BLUE)
    d.text((56, H - 170), "Blessing Attah", font=font(SCRIPT, 28), fill=INK_BLUE)
    d.line((56, H - 136, 420, H - 136), fill=RULE_DARK, width=1)
    d.text((56, H - 132), "Signature", font=lab, fill=PRINT_INK)

    d.text((520, H - 250), "Receiving facility:", font=labb, fill=PRINT_INK)
    d.line((520, H - 136, W - 56, H - 136), fill=RULE_DARK, width=1)
    d.text((520, H - 132), "Name / stamp  (left blank)", font=lab, fill=PRINT_INK)

    stamped = stamp_banner(img, rng)
    return photo_finish(stamped, rng, (1140, 1515))


def save_jpeg(img: Image.Image, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, "JPEG", quality=80, optimize=True, progressive=True)
    print(f"wrote {path}  {path.stat().st_size} bytes  {img.size}")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    save_jpeg(make_shift_register(random.Random(24)), OUT / "shift-register-enugu.jpg")
    save_jpeg(make_referral_slip(random.Random(25)), OUT / "referral-slip-lokoja.jpg")


if __name__ == "__main__":
    main()
