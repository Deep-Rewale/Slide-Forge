"""Generate original, deterministic art plates for the synthetic genre fixtures."""
from pathlib import Path
import math
import random
from PIL import Image, ImageDraw, ImageFilter


OUTPUT = Path(__file__).resolve().parents[2] / 'server/src/services/presentation/design/assets/editions'
W, H = 1200, 800


def surface(left, right, grain=2):
    rng = random.Random(45)
    img = Image.new('RGB', (W, H))
    pixels = img.load()
    for y in range(H):
        for x in range(W):
            fraction = (x / W + y / H) / 2
            noise = rng.randint(-grain, grain)
            pixels[x, y] = tuple(max(0, min(255, round(a + fraction * (b - a)) + noise)) for a, b in zip(left, right))
    return img


def save(name, img):
    img.save(OUTPUT / f'{name}.png', optimize=True)


def strategy():
    img = surface((196, 206, 214), (76, 101, 127), 1)
    d = ImageDraw.Draw(img)
    for i in range(11):
        x = 130 + i * 91
        roof = 92 + (i * 43) % 260
        d.polygon([(x, 640), (x, roof + 51), (x + 50, roof), (x + 78, roof + 26), (x + 78, 630)], fill=(43+i*8, 62+i*8, 84+i*8))
        for y in range(roof + 70, 626, 29):
            d.line((x + 7, y, x + 70, y - 8), fill='#bfcbd1', width=2)
    d.polygon([(0, 660), (1200, 603), (1200, 800), (0, 800)], fill='#27384a')
    d.line((0, 692, 1200, 621), fill='#97a6b1', width=3)
    save('strategy', img)


def grid():
    img = surface((238, 236, 228), (161, 160, 151), 1)
    d = ImageDraw.Draw(img)
    for i in range(12):
        x = 35 + i * 110
        d.polygon([(x, 790), (x + 40, 76), (x + 115, 12), (x + 74, 751)], fill='#333632')
        d.polygon([(x + 39, 778), (x + 93, 77), (x + 113, 31), (x + 75, 762)], fill='#82837a')
    for y in [192, 364, 537, 710]:
        d.line((0, y + 37, W, y - 100), fill='#ece9de', width=6)
    save('module', img)


def finance():
    img = surface((208, 225, 217), (29, 96, 84), 1)
    d = ImageDraw.Draw(img)
    for i in range(6):
        x = 175 + i * 146
        d.polygon([(x, 624), (x + 66, 414 - i*31), (x + 158, 481 - i*31), (x + 91, 700)], fill='#0e514b')
        d.polygon([(x, 624), (x + 66, 414 - i*31), (x + 94, 440 - i*31), (x + 30, 648)], fill='#f1f2d8')
    save('material-study', img)


def product():
    img = surface((17, 18, 25), (38, 45, 59), 1)
    orb = Image.new('RGBA', img.size)
    light = ImageDraw.Draw(orb)
    light.ellipse((382, 253, 935, 730), fill=(73, 131, 195, 136))
    img.paste(orb.filter(ImageFilter.GaussianBlur(73)), (0, 0), orb.filter(ImageFilter.GaussianBlur(73)))
    d = ImageDraw.Draw(img)
    d.ellipse((361, 563, 929, 709), fill='#10101a')
    d.ellipse((432, 261, 872, 658), fill='#0b101a', outline='#a8caef', width=3)
    for i in range(0, 200, 3):
        d.arc((433+i//3, 262+i//3, 870-i//3, 655-i//3), 185, 349, fill=(106-i//2, 156-i//2, 209-i//2), width=3)
    d.ellipse((540, 362, 765, 568), fill='#171d2c', outline='#647b9a', width=5)
    d.ellipse((571, 386, 738, 544), fill='#242e43', outline='#d2e6fa', width=2)
    d.arc((579, 391, 728, 535), 197, 342, fill='#e4edf3', width=6)
    save('halo', img)


def journal():
    img = surface((224, 200, 155), (123, 66, 56), 2)
    d = ImageDraw.Draw(img)
    for i in range(13):
        r = 90 + i*31
        d.arc((558-r, 383-r, 558+r, 383+r), 192, 495, fill=(238-i*8, 203-i*7, 140-i*4), width=7)
    for i in range(16):
        x = 55+i*73
        d.line((x+45, 561, x+117, 802), fill='#542f2d', width=5)
    d.line((0, 571, W, 521), fill='#f3d49d', width=10)
    save('salt-yard', img)


def ecology():
    img = surface((31, 60, 63), (103, 141, 130), 2)
    d = ImageDraw.Draw(img)
    rng = random.Random(52)
    for i in range(26):
        x, y = rng.randrange(100, 1120), rng.randrange(104, 695)
        radius = rng.randrange(16, 75)
        d.ellipse((x-radius, y-radius, x+radius, y+radius), outline='#96b6a7', width=2)
        d.ellipse((x-6, y-6, x+6, y+6), fill='#e0e3b7')
        for a in range(0, 360, 45):
            angle = math.radians(a)
            d.line((x+radius*.38*math.cos(angle), y+radius*.38*math.sin(angle),
                    x+radius*.97*math.cos(angle), y+radius*.97*math.sin(angle)), fill='#6b9482', width=2)
    d.line((80, 723, 302, 723), fill='#d8e4be', width=3)
    save('canopy', img)


def system():
    img = Image.new('RGB', (W, H), '#17283a')
    d = ImageDraw.Draw(img)
    for i in range(26):
        d.line((i*49, 0, i*49, H), fill='#253f53', width=1)
    for i in range(18):
        d.line((0, i*49, W, i*49), fill='#253f53', width=1)
    for x, y, label in [(87, 288, 'INGRESS'), (455, 288, 'QUEUE'), (821, 288, 'WORKER')]:
        d.rounded_rectangle((x, y, x+290, y+176), radius=17, fill='#213b51', outline='#82d8bf', width=4)
        d.rectangle((x+19, y+23, x+37, y+41), fill='#82d8bf')
        d.text((x+28, y+86), label, fill='#dbf0e9', font_size=32)
        if label != 'WORKER':
            d.line((x+290, y+88, x+362, y+88), fill='#82d8bf', width=5)
            d.polygon([(x+362, y+88), (x+343, y+78), (x+343, y+98)], fill='#82d8bf')
    d.text((86, 177), 'SYNTHETIC EVENT PATH', fill='#c3d2de', font_size=28)
    save('event-path', img)


def pop():
    img = Image.new('RGB', (W, H), '#d9f46a')
    d = ImageDraw.Draw(img)
    d.ellipse((-173, -115, 614, 693), fill='#bf91ed')
    d.polygon([(668, 75), (1126, 139), (1019, 654), (560, 607)], fill='#ff805c')
    d.polygon([(706, 135), (1071, 188), (973, 594), (612, 545)], fill='#171127')
    for i in range(6):
        d.line((715+i*46, 220, 624+i*46, 525), fill='#f9f2de', width=12)
    d.ellipse((166, 310, 476, 623), fill='#171127')
    d.ellipse((246, 382, 408, 548), fill='#f9f2de')
    save('pop-specimen', img)


def atelier():
    img = surface((213, 180, 145), (94, 60, 43), 1)
    d = ImageDraw.Draw(img)
    d.polygon([(0, 623), (1200, 562), (1200, 800), (0, 800)], fill='#8b5d45')
    d.ellipse((505, 599, 928, 725), fill='#644333')
    d.polygon([(568, 201), (823, 211), (850, 338), (812, 580), (743, 654), (601, 642), (550, 563), (534, 331)], fill='#b87956')
    for i in range(64):
        x = 558+i*4
        d.line((x, 278, x + 8*(1 if i < 34 else -1), 590), fill=(173+i//3, 113+i//3, 80+i//3), width=2)
    d.ellipse((534, 181, 836, 277), fill='#d59a74')
    d.ellipse((557, 196, 812, 252), fill='#563324')
    d.arc((553, 194, 820, 262), 7, 173, fill='#efbb91', width=5)
    save('terra', img)


def campaign():
    img = Image.new('RGB', (W, H), '#efcfb7')
    d = ImageDraw.Draw(img)
    d.ellipse((36, 55, 742, 758), fill='#bc493c')
    d.polygon([(752, 76), (1087, 684), (417, 684)], fill='#3556aa')
    d.ellipse((594, 333, 975, 715), fill='#251c35')
    d.polygon([(730, 422), (881, 522), (730, 622)], fill='#fffaf5')
    save('daybreak', img)


if __name__ == '__main__':
    OUTPUT.mkdir(parents=True, exist_ok=True)
    for make in (strategy, grid, finance, product, journal, ecology, system, pop, atelier, campaign):
        make()
