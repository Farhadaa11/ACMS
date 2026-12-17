"""Generate SYNTHETIC (non-personal) test documents for the recognition
service. All names/numbers are invented placeholders. MRZ check digits are
computed so the synthetic passport carries a structurally valid TD3."""
import os
import random

from PIL import Image, ImageDraw, ImageFilter, ImageFont

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "generated")
os.makedirs(OUT, exist_ok=True)
random.seed(42)

ARIAL = r"C:\Windows\Fonts\arial.ttf"
TAHOMA = r"C:\Windows\Fonts\tahoma.ttf"


def font(size, path=ARIAL):
    return ImageFont.truetype(path, size)


def fa(text):
    import arabic_reshaper
    from bidi.algorithm import get_display

    return get_display(arabic_reshaper.reshape(text))


def check_digit(s):
    total = 0
    for i, ch in enumerate(s):
        v = 0 if ch == "<" else int(ch) if ch.isdigit() else ord(ch) - 55
        total += v * (7, 3, 1)[i % 3]
    return str(total % 10)


def mrz_lines():
    num = "A1234567<"
    num_cd = check_digit(num)
    nat = "AFG"
    dob = "900315"
    dob_cd = check_digit(dob)
    sex = "M"
    exp = "350101"
    exp_cd = check_digit(exp)
    pers = "<" * 14
    pers_cd = "<"
    composite_src = num + num_cd + dob + dob_cd + exp + exp_cd + pers + pers_cd
    fin_cd = check_digit(composite_src)
    line2 = num + num_cd + nat + dob + dob_cd + sex + exp + exp_cd + pers + pers_cd + fin_cd
    line1 = "P<AFGSAMPLE<<TEST<P ERSON<<<<<<<<<<<<<<<<<<<"
    assert len(line1) == 44 and len(line2) == 44, (len(line1), len(line2))
    return line1, line2


def make(name, w, h, draw_fn, blur=0):
    img = Image.new("RGB", (w, h), "white")
    d = ImageDraw.Draw(img)
    draw_fn(d)
    if blur:
        img = img.filter(ImageFilter.GaussianBlur(blur))
    img.save(os.path.join(OUT, name))
    print("wrote", name)


def passport(d):
    d.rectangle([8, 8, 992, 1392], outline="black", width=4)
    d.text((60, 50), "ISLAMIC EMIRATE OF AFGHANISTAN", fill="black", font=font(34))
    d.text((200, 120), "PASSPORT", fill="black", font=font(64))
    f = font(30)
    d.text((60, 260), "Type: P        Country Code: AFG", fill="black", font=f)
    d.text((60, 330), "Passport No.: A1234567", fill="black", font=f)
    d.text((60, 400), "Surname: SAMPLE", fill="black", font=f)
    d.text((60, 470), "Given Names: TEST PERSON", fill="black", font=f)
    d.text((60, 540), "Date of Birth: 15/03/1990", fill="black", font=f)
    d.text((60, 610), "Nationality: AFGHAN", fill="black", font=f)
    d.text((60, 680), "Date of Issue: 01/01/2025  Expiry: 01/01/2035", fill="black", font=f)
    l1, l2 = mrz_lines()
    mf = ImageFont.truetype(r"C:\Windows\Fonts\consola.ttf", 26) if os.path.exists(r"C:\Windows\Fonts\consola.ttf") else font(24)
    d.text((40, 1180), l1, fill="black", font=mf)
    d.text((40, 1240), l2, fill="black", font=mf)


def tazkira(d):
    d.rectangle([8, 8, 992, 692], outline="black", width=4)
    d.text((60, 40), "E-TAZKIRA", fill="black", font=font(48))
    d.text((60, 120), fa("تذکره الکترونیکی"), fill="black", font=font(40, TAHOMA))
    d.text((60, 200), fa("هویت ملی افغانستان"), fill="black", font=font(34, TAHOMA))
    f = font(30)
    d.text((60, 300), "Tazkira No.: 1001-123456-1", fill="black", font=f)
    d.text((60, 370), "Full Name: TEST SAMPLE", fill="black", font=f)
    d.text((60, 440), "Father Name: SAMPLE FATHER", fill="black", font=f)
    d.text((60, 510), "Date of Birth: 1990-03-15", fill="black", font=f)
    d.text((60, 580), fa("تاریخ تولد"), fill="black", font=font(30, TAHOMA))


def marriage(d):
    d.rectangle([8, 8, 992, 1392], outline="black", width=4)
    d.text((300, 60), "MARRIAGE CERTIFICATE", fill="black", font=font(40))
    f = font(32)
    d.text((60, 220), "This certifies the marriage of:", fill="black", font=f)
    d.text((60, 300), "Groom: TEST GROOM", fill="black", font=f)
    d.text((60, 380), "Bride: TEST BRIDE", fill="black", font=f)
    d.text((60, 470), "Date of Marriage: 01/06/2024", fill="black", font=f)
    d.text((60, 550), "Place: SYNTHETIC CITY", fill="black", font=f)
    d.text((60, 650), fa("سند ازدواج"), fill="black", font=font(36, TAHOMA))


def pashto_passport(d):
    d.rectangle([8, 8, 992, 692], outline="black", width=4)
    d.text((60, 50), "PASSPORT", fill="black", font=font(56))
    d.text((60, 160), fa("د افغانستان اسلامي امارت"), fill="black", font=font(38, TAHOMA))
    d.text((60, 240), fa("پاسپورټ"), fill="black", font=font(44, TAHOMA))
    d.text((60, 340), fa("نوم: ټیسټ"), fill="black", font=font(32, TAHOMA))
    d.text((60, 420), "Passport No.: B7654321", fill="black", font=font(30))


def photo(d):
    for y in range(750):
        shade = int(180 + y * 0.08)
        d.line([(0, y), (600, y)], fill=(shade, shade, shade))
    d.ellipse([230, 150, 370, 330], outline=(90, 70, 60), width=6)
    d.arc([180, 320, 420, 560], start=200, end=340, fill=(60, 60, 60), width=10)


def notdoc(d):
    for _ in range(60):
        x, y = random.randint(0, 950), random.randint(0, 650)
        d.ellipse([x, y, x + random.randint(10, 90), y + random.randint(10, 60)], outline=(random.randint(0, 255), random.randint(0, 255), random.randint(0, 255)), width=3)
    d.text((380, 320), "???", fill="black", font=font(64))


make("passport_en.png", 1000, 1400, passport)
make("passport_blur.png", 1000, 1400, passport, blur=6)
make("tazkira.png", 1000, 700, tazkira)
make("marriage_en.png", 1000, 1400, marriage)
make("pashto_passport.png", 1000, 700, pashto_passport)
make("photo_like.png", 600, 750, photo)
make("notdoc.png", 1000, 700, notdoc)

with open(os.path.join(OUT, "corrupted.jpg"), "wb") as fh:
    fh.write(os.urandom(4096))
print("wrote corrupted.jpg")
