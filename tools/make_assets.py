#!/usr/bin/env python3
"""Generate demo assets from the real prototype: preset screenshots via
headless Chromium, then cover image + GIF + MP4 with caption bars."""
import subprocess, pathlib
from PIL import Image, ImageDraw, ImageFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
ASSETS = ROOT / "assets"; ASSETS.mkdir(exist_ok=True)
CHROME = pathlib.Path.home() / ".cache/ms-playwright/chromium_headless_shell-1259/chrome-headless-shell-linux64/chrome-headless-shell"
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
FONT_R = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"

PRESETS = [
    (0, "9-hour print failed at 68%. Restart — or rescue it?"),
    (0, "RescueDeck scores all 4 options. Verdict: reprint only the missing segment."),
    (1, "Spool ran out at 97%, bed warm: resume wins. It knows the difference."),
    (4, "Layer shift at 82%: segment + join beats a full restart."),
    (3, "Spaghetti at 30%: no sunk-cost trap. Restart, clearly."),
    (0, "Expected cost, confidence, and what would flip the verdict — shown, not hidden."),
]

def shot(preset, out):
    subprocess.run([str(CHROME), "--no-sandbox", "--disable-gpu", "--hide-scrollbars",
                    "--window-size=1280,1000", f"--screenshot={out}",
                    f"file://{ROOT}/index.html?preset={preset}"],
                   capture_output=True, timeout=60)

def caption_frame(img_path, text, out, w=1280, h=820):
    im = Image.open(img_path).convert("RGB").crop((0, 0, w, h - 110))
    canvas = Image.new("RGB", (w, h), (14, 20, 32))
    canvas.paste(im, (0, 110))
    d = ImageDraw.Draw(canvas)
    d.rectangle([0, 0, w, 110], fill=(22, 32, 47))
    d.rectangle([0, 106, w, 110], fill=(255, 176, 46))
    font = ImageFont.truetype(FONT, 34)
    # wrap to 2 lines
    words, lines, cur = text.split(), [], ""
    for word in words:
        if d.textlength(cur + " " + word, font=font) > w - 80 and cur:
            lines.append(cur); cur = word
        else:
            cur = (cur + " " + word).strip()
    lines.append(cur)
    y = 18 if len(lines) > 1 else 36
    for line in lines[:2]:
        d.text((40, y), line, font=font, fill=(232, 240, 248)); y += 42
    canvas.save(out)
    return canvas

frames = []
for i, (preset, cap) in enumerate(PRESETS):
    raw = ASSETS / f"_raw{i}.png"; framed = ASSETS / f"frame{i}.png"
    shot(preset, raw)
    frames.append(caption_frame(raw, cap, framed))
    raw.unlink()

# GIF (forum-friendly, ~2.2s per frame)
frames[0].save(ASSETS / "demo.gif", save_all=True, append_images=frames[1:],
               duration=2200, loop=0, optimize=True)
# MP4 via ffmpeg
subprocess.run(["ffmpeg", "-y", "-framerate", "1/2.2", "-i", str(ASSETS / "frame%d.png"),
                "-c:v", "libx264", "-pix_fmt", "yuv420p", "-r", "30",
                str(ASSETS / "demo.mp4")], capture_output=True, timeout=120)

# Cover 1600x900: headline left, real screenshot right
shot(0, ASSETS / "_cover_raw.png")
cover = Image.new("RGB", (1600, 900), (14, 20, 32))
d = ImageDraw.Draw(cover)
d.rectangle([0, 0, 1600, 10], fill=(255, 176, 46))
title = ImageFont.truetype(FONT, 74); sub = ImageFont.truetype(FONT_R, 40)
small = ImageFont.truetype(FONT_R, 32); accent = ImageFont.truetype(FONT, 40)
d.text((70, 90), "U1", font=title, fill=(232, 240, 248))
d.text((185, 90), "RescueDeck", font=title, fill=(255, 176, 46))
for i, line in enumerate(["Your print just failed.", "Restart, resume, reprint", "the missing part — or salvage?"]):
    d.text((70, 250 + i * 58), line, font=sub, fill=(232, 240, 248))
d.text((70, 460), "Every option scored by time, filament,", font=small, fill=(147, 167, 187))
d.text((70, 505), "success chance and finished quality.", font=small, fill=(147, 167, 187))
d.text((70, 600), "Saves 5h 44m + 141g", font=accent, fill=(45, 212, 191))
d.text((70, 655), "in the 68% power-cut case", font=small, fill=(147, 167, 187))
d.text((70, 760), "Free · no install · no printer control", font=small, fill=(147, 167, 187))
scr = Image.open(ASSETS / "_cover_raw.png").convert("RGB").crop((430, 120, 1280, 1000))
scr = scr.resize((630, 652))
cover.paste(scr, (900, 130))
d.rectangle([900, 130, 1530, 782], outline=(38, 55, 76), width=3)
cover.save(ASSETS / "cover.png")
(ASSETS / "_cover_raw.png").unlink()
print("assets done")
