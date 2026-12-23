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


def course_rows(n, seed):
    """A course at the end of a term. A sample in the app."""
    rng = random.Random(seed)
    head = ["Timestamp", "Which year are you in?", "How clear were the lectures? (1-5)", "How useful was the homework? (1-5)",
            "What helped you most? (select all)", "How many hours did you study each week?", "Would you recommend this course?",
            "What should we change?"]
    helped = ["Lectures", "Slides", "Lab sessions", "Homework", "Study group", "Recordings", "Office hours"]
    openers = ["More", "Please add", "Shorter", "Earlier", "Better", "We need", "Fewer"]
    topics = ["lab time", "worked examples", "homework feedback", "deadlines", "slides", "past exams", "group projects", "recordings", "reading"]
    tails = ["before the exam", "each week", "for beginners", "in the first month", "", ""]
    rows = []
    for i in range(n):
        clear = weighted(rng, [(1, 4), (2, 9), (3, 22), (4, 38), (5, 27)])
        rows.append([
            stamp(rng, i), weighted(rng, [("First year", 34), ("Second year", 30), ("Third year", 21), ("Fourth year", 15)]), clear,
            weighted(rng, [(1, 6), (2, 12), (3, 26), (4, 34), (5, 22)]), ", ".join(rng.sample(helped, rng.randint(1, 3))),
            max(1, min(20, int(rng.gauss(6, 3)))),
            weighted(rng, [("Yes", 30 + clear * 12), ("Maybe", 30), ("No", 26 - clear * 4)]),
            "" if rng.random() < 0.15 else " ".join(x for x in (rng.choice(openers), rng.choice(topics), rng.choice(tails)) if x),
        ])
    return head, rows


def event_rows(n, seed):
    """People after a one-day event. A sample in the app."""
    rng = random.Random(seed)
    head = ["Timestamp", "How did you hear about the event?", "Which sessions did you attend? (select all)", "How would you rate the talks? (1-5)",
            "How would you rate the food? (1-5)", "How far did you travel? (km)", "Will you come next year?", "What did you like most?"]
    sessions = ["Opening talk", "Workshop A", "Workshop B", "Panel", "Poster hall", "Closing party"]
    openers = ["Loved", "Great", "The", "Really good", "Enjoyed", "Best part:"]
    topics = ["the speakers", "the workshops", "meeting people", "the food", "the venue", "the panel", "the music", "the posters"]
    tails = ["after lunch", "in the main hall", "this year", "", "", "with friends"]
    rows = []
    for i in range(n):
        talks = weighted(rng, [(1, 2), (2, 6), (3, 18), (4, 40), (5, 34)])
        rows.append([
            stamp(rng, i), weighted(rng, [("A friend", 36), ("Instagram", 26), ("Email", 16), ("Poster", 12), ("University", 10)]),
            ", ".join(rng.sample(sessions, rng.randint(2, 4))), talks, weighted(rng, [(1, 9), (2, 16), (3, 32), (4, 28), (5, 15)]),
            max(1, min(180, int(rng.expovariate(1 / 28)))), weighted(rng, [("Yes", 20 + talks * 12), ("Not sure", 34), ("No", 22 - talks * 3)]),
            "" if rng.random() < 0.2 else " ".join(x for x in (rng.choice(openers), rng.choice(topics), rng.choice(tails)) if x),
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
h, r = course_rows(140, 5)
(OUT / "course-survey.csv").write_text(csv_text(h, r), encoding="utf-8", newline="")

h, r = event_rows(180, 6)
(OUT / "event-survey.csv").write_text(csv_text(h, r), encoding="utf-8", newline="")
print("fixtures written to", OUT)
