# Fixtures

Test files for the importers (milestone 1). **All data here is synthetic.** `generate.py` writes it from fixed seeds. Run `python3 fixtures/generate.py`. The output is identical on every run.

| File | Shape | Tests |
| --- | --- | --- |
| `cafe-survey.csv` | 120 rows in the Google Forms export shape: CRLF lines, `Timestamp` column, comma-separated checkbox answers, 1–5 scales, one free-text "Other" drink, one free-text column with about 100 distinct answers | Type detection, multi choice split, meta columns |
| `cafe-survey.xlsx` | 60 rows on sheet 1, a note on sheet 2 | XLSX import, sheet picker |
| `course-survey.csv` | 140 rows about a course, English | A sample in the app |
| `event-survey.csv` | 180 rows about an event, English | A sample in the app |
| `arabic-club-survey.csv` | 80 rows, Arabic headers and answers, UTF-8 with BOM, Arabic-Indic digits in a header | RTL text, BOM, Arabic keywords |
| `large-10000-rows.csv` | 10,000 rows, same shape as the cafe survey | Worker parsing, time to first city |

Plan section 12.1 asks for a "real Google Forms CSV export". These files copy the export shape but are not real exports. Replace or add a real one only with the consent of the people in it, and remove personal data first.
