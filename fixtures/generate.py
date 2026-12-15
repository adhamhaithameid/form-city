#!/usr/bin/env python3
"""Generate the synthetic fixtures. Deterministic: same output on every run.
Usage: python3 fixtures/generate.py   (stdlib only)"""
import csv
import io
import random
import sys
import zipfile
from datetime import datetime, timedelta
from pathlib import Path
from xml.sax.saxutils import escape

OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).parent  # optional output dir (used by the drift test)
START = datetime(2026, 11, 2, 9, 0, 0)


def stamp(rng, i):
    """Google Forms style timestamp: 2026/11/02 9:05:12 AM GMT+2"""
    t = START + timedelta(minutes=i * 7 + rng.randint(0, 6), seconds=rng.randint(0, 59))
    return t.strftime("%Y/%m/%d ") + t.strftime("%-I:%M:%S %p") + " GMT+2"


def weighted(rng, items):
    return rng.choices([a for a, _ in items], weights=[w for _, w in items])[0]


def english_rows(n, seed):
    rng = random.Random(seed)
    head = [
        "Timestamp",
        "How often do you visit the cafe?",
        "Which drinks do you order? (select all)",
        "How would you rate the coffee? (1-5)",
        "How would you rate the service? (1-5)",
        "How old are you?",
        "Which day do you visit most?",
        "What should we improve?",
    ]
    freq = [("Daily", 14), ("Weekly", 40), ("Monthly", 26), ("Rarely", 14), ("First time", 6)]
    drinks = ["Espresso", "Latte", "Cappuccino", "Tea", "Cold brew", "Hot chocolate"]
    days = [("Sunday", 6), ("Monday", 10), ("Tuesday", 12), ("Wednesday", 14), ("Thursday", 18), ("Friday", 8), ("Saturday", 10)]
    openers = ["Please add", "We need", "Could you offer", "More", "Would love", "Try", "Consider", "Fix the", "Improve the"]
    topics = ["seating", "wifi speed", "menu variety", "opening hours", "music volume", "prices", "pastry options",
              "outdoor tables", "study space", "payment options", "staff training", "cleanliness"]
    tails = ["near the window", "on weekends", "in the evening", "for students", "during exams", "at lunch", "for groups", ""]

    def wish():  # free text: many distinct answers, 10 percent empty
        if rng.random() < 0.1:
            return ""
        return " ".join(x for x in (rng.choice(openers), rng.choice(topics), rng.choice(tails)) if x)
    rows = []
    for i in range(n):
        picks = rng.sample(drinks, rng.randint(1, 3))
        if rng.random() < 0.04:
            picks.append("Karak")  # free-text "Other" answer from the form
        rows.append([
            stamp(rng, i), weighted(rng, freq), ", ".join(picks),
            weighted(rng, [(1, 3), (2, 7), (3, 20), (4, 40), (5, 30)]),
            weighted(rng, [(1, 5), (2, 10), (3, 25), (4, 35), (5, 25)]),
            max(15, min(70, int(rng.gauss(26, 8)))),
            weighted(rng, days),
            wish(),
        ])
    return head, rows


def arabic_rows(n, seed):
    rng = random.Random(seed)
    head = ["الطابع الزمني", "ما هي كليتك؟", "ما الأنشطة التي تشارك فيها؟ (اختر كل ما ينطبق)",
            "قيّم الفعالية (١-٥)", "كم ساعة تذاكر يوميًا؟", "ما اقتراحك لتحسين النادي؟"]
    colleges = [("الهندسة", 38), ("الحاسبات", 30), ("الأعمال", 18), ("الصيدلة", 8), ("العلوم", 6)]
    acts = ["ورش عمل", "مسابقات", "رحلات", "تطوع", "محاضرات", "ألعاب"]
    openers = ["نقترح", "نحتاج", "ننصح بتحسين", "نرجو توفير", "نتمنى"]
    topics = ["مواعيد الفعاليات", "القاعة", "الإعلانات", "الورش", "الأسعار", "المواصلات", "التنظيم", "الأنشطة الرياضية", "التسجيل"]
    tails = ["للطلاب", "في الأسبوع القادم", "قبل الامتحانات", "", "بشكل دوري"]

    def idea():  # free text: many distinct answers, 10 percent empty
        if rng.random() < 0.1:
            return ""
        return " ".join(x for x in (rng.choice(openers), rng.choice(topics), rng.choice(tails)) if x)
    rows = []
    for i in range(n):
        rows.append([stamp(rng, i), weighted(rng, colleges), ", ".join(rng.sample(acts, rng.randint(1, 3))),
                     weighted(rng, [(1, 2), (2, 6), (3, 18), (4, 42), (5, 32)]),
                     round(max(0.5, rng.gauss(3.2, 1.4)), 1), idea()])
    return head, rows


def csv_text(head, rows):
    buf = io.StringIO(newline="")
    w = csv.writer(buf, lineterminator="\r\n")  # Google Forms exports CRLF
    w.writerow(head)
    w.writerows(rows)
    return buf.getvalue()


def col(i):
    return chr(ord("A") + i)


def sheet_xml(head, rows):
    def cell(r, c, v):
        ref = f"{col(c)}{r}"
        if isinstance(v, (int, float)):
            return f'<c r="{ref}"><v>{v}</v></c>'
        return f'<c r="{ref}" t="inlineStr"><is><t xml:space="preserve">{escape(str(v))}</t></is></c>'
    body = "".join(
        f'<row r="{r}">' + "".join(cell(r, c, v) for c, v in enumerate(vals)) + "</row>"
        for r, vals in enumerate([head, *rows], start=1))
    return ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
            f"<sheetData>{body}</sheetData></worksheet>")


def write_xlsx(path, sheets):
    """Minimal valid XLSX (stdlib zipfile). sheets: [(name, head, rows)]"""
    n = len(sheets)
    ct = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
          '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
          '<Default Extension="xml" ContentType="application/xml"/>'
          '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
          + "".join(f'<Override PartName="/xl/worksheets/sheet{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' for i in range(1, n + 1))
          + "</Types>")
    rels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
            '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
            '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')
    wb = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
          '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
          + "".join(f'<sheet name="{escape(s[0])}" sheetId="{i}" r:id="rId{i}"/>' for i, s in enumerate(sheets, 1))
          + "</sheets></workbook>")
    wbrels = ('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
              '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
              + "".join(f'<Relationship Id="rId{i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{i}.xml"/>' for i in range(1, n + 1))
              + "</Relationships>")
    fixed = (2026, 12, 15, 0, 0, 0)  # fixed time keeps the zip byte-identical
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        for name, data in [("[Content_Types].xml", ct), ("_rels/.rels", rels), ("xl/workbook.xml", wb), ("xl/_rels/workbook.xml.rels", wbrels)] + \
                          [(f"xl/worksheets/sheet{i}.xml", sheet_xml(h, r)) for i, (_, h, r) in enumerate(sheets, 1)]:
            info = zipfile.ZipInfo(name, fixed)
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, data)


h, r = english_rows(120, 1)
(OUT / "cafe-survey.csv").write_text(csv_text(h, r), encoding="utf-8", newline="")

h, r = english_rows(60, 2)
write_xlsx(OUT / "cafe-survey.xlsx", [("Form Responses 1", h, r), ("Notes", ["Note"], [["Synthetic data. Second sheet tests the sheet picker."]])])

h, r = arabic_rows(80, 3)
(OUT / "arabic-club-survey.csv").write_bytes(("﻿" + csv_text(h, r)).encode("utf-8"))  # UTF-8 with BOM

h, r = english_rows(10000, 4)
(OUT / "large-10000-rows.csv").write_text(csv_text(h, r), encoding="utf-8", newline="")
print("fixtures written to", OUT)
