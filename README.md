# Flight Test Reports – EN 926-2

A phone app that replaces the paper EN 926-2:2013+A1:2021 flight test sheets:

- **Solo:** "Report Flights Tests" (Rev 17 | 14.03.2024), 28 rows.
- **Tandem:** "Report Flight Test | Tandem" (Rev 17 | 23.05.2024), 22 rows.

It runs on iPhone and Android, works offline at the landing field, and exports a PDF printed on the official form, plus a JSON data file.

It is a Progressive Web App: plain HTML, CSS and JavaScript, with no build step and no server. Reports are stored on the phone (IndexedDB).

## Install on a phone

Open the app's web address once while online, then:

- **iPhone (Safari):** Share button → *Add to Home Screen*.
- **Android (Chrome):** ⋮ menu → *Install app* (or *Add to Home screen*).

From then on, open it from the home screen icon. It works without network.

> Reports live only on that phone. Export the JSON regularly as a backup. On iPhone, use the app from the home screen icon: Safari may delete data of websites that are not used for a long time.

## Use

1. **+ Solo** or **+ Tandem.** Pilot, place and inspector name are pre-filled from the last report.
2. After each flight, open the report and, for each test you flew, set the **result** (A–F, N/A), the **flight n°** (tap one or more of 1–10; printed as "1,2,3", or "1-6" when the list is too long for the line) and answer the EN 926-2 questions of the row: the result letter and the paper circles follow automatically (see below). Everything is saved automatically.
3. **Test final result** is suggested automatically (the worst grade among the tests). Tap a grade to override it.
4. Sign with your finger, then **Export → Preview PDF** to check it, and **Share** it (e-mail or WhatsApp to the office) and **Share JSON** (data file).
5. **New sheet, same glider** (on the report list) starts the next sheet with the header copied:
   - **Solo:** Min ↔ Max switched, total weight left empty.
   - **Tandem:** same weight and Min/Mid/Max, trimmers switched Close ↔ Open (e.g. "Min closed" → "Min open").
6. **Import** (on the report list) loads a JSON file back, for a restore or to move a report to another phone.
7. **EN 926-2** (button on each test row) shows that manoeuvre's procedure and classification tables. For sub-tests (10 Test 1/2/3, 14 small/large), the right part is opened. The ⓘ next to "Folding line used" opens section 24.

## EN 926-2 reference

The manoeuvre descriptions come from the helper page https://fredvol.bitbucket.io/Misc/en926_2/index.html ("EN 926-2:2013 [English]"). That page is not the official standard.

- **The text is not part of this app or repository.** Each phone downloads the page itself, keeps a cleaned copy in its own storage, and so works offline afterwards. Only text and tables are kept; scripts, styles and links are removed.
- When online, the copy is refreshed at most once a day (or with **Refresh** in the sheet). If the page can't be reached or its layout changes, the phone keeps its last copy.
- The phone must be online once before the first use. Until then, the sheet shows "Try again".
- Rows link to sections by test number (`no` in `js/form-definition.js`), and `refSub` selects the sub-test. The downloading and display code is in `js/reference.js`.

## Tandem sheet

The tandem form differs from the solo one:

- **No accelerated tests**, because a tandem has no speed system. Rows 5, 6, 10 sym. front acc., 14 small/large acc. and 21 big ears acc. are left out, and so is the speed-system line in the footer.
- **Row 3** records two speeds only: min and trim.
- **170 kg tag** on rows 13 full stall, 14 large asymmetric collapse, 15 directional control, 18 spin and 19 B-line stall. It is shown in the app and as a blue cell in the PDF. These rows are filled in like any other row.
- **Header:** weight config is Min / Mid / Max, trimmers are Close / Open, plus type of spreaders (N/A / Soft / Rigid) and spreader length (rigid only).

## PDF: printed on the official forms

The PDF is the official blank form with the report printed on top, where a pen would write. The form itself is not changed:

- `templates/91_10_PG_Intermediate_report_Pilot_rev17_U.pdf`: solo form (ISO | 91.10)
- `templates/91_11_PG_Intermediate_report_Tandem_rev17_U.pdf`: tandem form (ISO | 91.11)

On the form:

- **Values** are written in blue on the dotted lines.
- **Ticks:** checkboxes get a cross.
- **Criteria** are circled.
- **Result letters** go in the boxes.
- **Signature and stamp:** the signature goes on the line, and the inspector name is printed as a tilted black stamp with the logo (`img/logo-stamp.png`).

Texts too long for the form continue on an extra page, "Additional notes": long comments, a long "If yes, describe", and the per-row notes. In that case the form's "Page 1/1" becomes "Page 1/2".

`js/template-layout.js` holds where each value goes. It is generated from the template PDFs. **When a form changes:**

1. Replace the file in `templates/`. If its name changes, update `TEMPLATES` in `tools/template-layout.py`, `ASSETS` in `sw.js` and `revision` in `js/form-definition.js`.
2. Regenerate the layout:
   ```
   pip install pdfminer.six
   python tools/template-layout.py
   ```
   The script stops with a message if it can't find a label or a row. Option labels must match the printed text; for example, the forms print the 15°-45° option of row 14 as just "45°", so the PDF circles "15°/ 45°" for it.
3. Export a test report and check it before releasing.

The app's speed-system buttons show the pulley drawings taken from the solo form (`img/pulley-*.png`).

## EN 926-2 classification per test (1.6)

Each row asks the measured parameters of its EN 926-2 table (`js/grading.js`), and each answer shows its class.
- **Result:** the row's result is the **worst** answer and is filled in automatically. Tap another letter to set it by hand; tap that letter again to go back to automatic.
- **Paper circles follow the answers:** the paper chips are gone. Each row shows a read-only "PDF:" line with what the PDF will circle, worked out from the answers (`PAPER` in `js/grading.js`, listed under "PDF circles" in the rules view). For example: row 10 rocking back > 45° circles Rocking, a spontaneous recovery in 3–5 s circles 3-5 sec, a pilot-action recovery circles Action, a dive forward of 30° or more circles Dive. Row 14: a change of course of 180°–360° or > 360° circles >180°, and re-inflation C or worse circles Action. Row 23 is No until one of its questions is answered. Rows that have no answers yet (reports made before 1.6, or imported from an older JSON) keep the circles they have.
- **Same tap as the paper circle:** take-off behaviour, spiral turns and spin rotation are answered once, in the EN block.
- **Minimum speed** comes from the typed min speed and circles <25 / 25-30 / >30 without a tap. It is tapped only when no speed is typed.
- **Row 10 change of course** is "Keeping course" by default.
- **Computed:** sections 3 and 4 are worked out from the speeds, the control travel, and the total weight.
- **Matrices:** sections 10 and 14 combine two answers through their table.
- **Folding lines used** (§ 24) counts as C in the suggested final result (EN 926-2 A1:2021).
- **"Rest = A"** answers every open question of a row with its A option.
- **Checking the tables:** "EN 926-2 grading rules used by the app" (link on the report list) shows every table the app uses.

The PDF layout is unchanged; it circles what the answers give.

## PDF preview (1.6)

"Preview PDF" shows the PDF full screen in the app (Zoom / Fit), with Share and Download at the bottom. The pages are drawn with PDF.js (`vendor/pdfjs`, legacy build), which is cached for offline use. The phone's back button closes the preview.

## Checks before sending ("anti-forgetting", 1.7)

The PDF can be shared or downloaded only when every test is complete:
- **Every test needs a result** (A–F or N/A) **and a flight n°.** If anything is missing, Share and Download list what is missing; "Go to row …" jumps to the first one, and every missing row is outlined in red until it is filled in. The "x/28 done" counter counts complete rows.
- **N/A needs no flight n°:** the PDF writes "N/A" on its flight n° line.
- **Row 23** is N/A automatically while it is "No". Once it is "Yes", it needs a result and a flight n°.
- **Still allowed when incomplete:** Preview PDF (with a red banner "… missing") and the JSON export (backup).
- **Solo defaults:** Trimmers is Yes / No, with No by default. Dist btwn seat starts at 43 cm. Free-text trimmers in older reports are kept and printed as is until Yes or No is tapped.

The rules are in `missingItems()` in `js/form-definition.js`; new ones go there.

## Beta app

New features are tried in a separate **beta app** before they reach the main app:

- Main app: https://alexjofresa.github.io/flight-test-report/ (branch `main` of this repo)
- Beta app: https://alexjofresa.github.io/flight-test-report-beta/ (branch `beta`, pushed as `main` of the repo `flight-test-report-beta`)

Both are built from the same code. The beta is recognised by its address (`-beta`, see `js/env.js`), and it then:
- uses its own database (`flight-test-report-beta`), settings, offline cache (`ftr-beta-…`), and home-screen icon (orange "BETA" band, "Flight Tests β"),
- shows an orange top bar.

Its reports never mix with the main app's. To try a real report in the beta, export the JSON from the main app and import it in the beta.

Publish the beta: `git push beta beta:main`. Promote it: merge `beta` into `main`, set the versions, and push `origin main`. Versions 1.6.0 and 1.7.0 were promoted this way on 2026-12-25; the beta continues from there.

## Files

| Path | Purpose |
| --- | --- |
| `js/form-definition.js` | **The forms** (`FORMS.solo`, `FORMS.tandem`): tests, labels, criteria, `*` and 170 kg markers, header fields, revisions. Edit only this file when a paper form changes. |
| `js/app.js` | Screens (report list, form), autosave, import/export |
| `js/pdf.js` | PDF export: prints the report on the blank form |
| `templates/` | Official blank forms (solo, tandem) |
| `js/template-layout.js` | Where each value goes on the forms. Generated by `tools/template-layout.py`, do not edit. |
| `img/` | Stamp logo, pulley drawings |
| `js/db.js` | Storage on the phone (IndexedDB) |
| `js/signature.js` | Finger signature |
| `js/preview.js` | PDF preview before sharing |
| `js/reference.js` | EN 926-2 reference sheet (download, offline copy, viewer) |
| `sw.js` | Offline cache. **Change `CACHE_VERSION` on every release.** |
| `vendor/pdf-lib.min.js` | pdf-lib 1.17.1 (MIT, `vendor/pdf-lib.LICENSE.md`), stored in the project so it works offline |
| `vendor/pdfjs/` | PDF.js 4.10.38 legacy build (Apache-2.0, `vendor/pdfjs/LICENSE`), draws the PDF preview; renamed `.mjs` to `.js` so every server sends it as JavaScript |

## Run locally

```
python -m http.server 8000
```

Open http://localhost:8000 and use the browser's device emulation (F12 → phone icon).

## Release an update

1. Change the files.
2. Bump `CACHE_VERSION` in `sw.js` (and `APP_VERSION` in `js/app.js`).
3. Push to GitHub. GitHub Pages republishes in about a minute.
4. Phones show "A new version is available → Update" the next time the app is opened online.

## JSON format (for a later P-test import)

```jsonc
{
  "schemaVersion": 2,
  "gliderType": "solo",             // "solo" | "tandem"
  "standard": "EN 926-2:2013+A1:2021",
  "formRevision": "Rev 17 | 14.03.2024",   // tandem: "Rev 17 | 23.05.2024"
  "id": "uuid", "createdAt": "...", "updatedAt": "...", "exportedAt": "...",
  "header": {
    "place": "Villeneuve", "date": "2026-12-18", "pilot": "...",
    "gliderManufacturer": "Niviuk", "gliderModel": "Kaisen PR", "gliderSize": "21",
    "harness": "...", "totalWeight": "90",
    "weightConfig": "max",          // solo: "min" | "max"; tandem: "min" | "mid" | "max"
    "trimmers": "0",                // solo: free text; tandem: "close" | "open"
    "distKara": "44", "distSeat": "43",
    "spreaderType": "",             // tandem: "na" | "soft" | "rigid"
    "spreaderLength": ""            // tandem, cm (rigid spreaders only)
  },
  "tests": {
    "t01_inflation": { "result": "C", "flight": "1", "criteria": { "behaviour": "overshoots" }, "values": {}, "note": "" },
    "t03_speeds":    { "result": "A", "flight": "3", "criteria": {}, "values": { "v_min": "24", "v_trim": "36", "v_max": "52" }, "note": "" },
    "t10_sym_front": { "result": "D", "flight": "1,2", "criteria": { "obs": ["action", "3_5_sec"] }, "values": {}, "note": "" }
    // ... one entry per test ID in js/form-definition.js
  },
  "footer": {
    "comments": "", "foldingLine": "yes", "crossLine": "yes",
    "speedSystem": "limiter",          // solo only: cross | middle | touch | limiter
    "manufacturerReq": "P",            // P | F
    "finalResult": "",                 // "" = automatic (worst test grade)
    "inspectorName": "...", "signature": "data:image/png;base64,..."
  }
}
```

- `result` is one of `A B C D F NA`, or `""` if not filled in.
- A tandem report contains only its 22 tests. Solo and tandem use the **same test IDs** for the same manoeuvre.
- Version 1 files (made before the tandem form existed) have no `gliderType` and are imported as solo.
- Schema 3 (1.6) adds per test:
  - `en`: the EN 926-2 answers, e.g. `{ "rising": "overshoots", "special_technique": "no" }`.
  - `resultManual`: `true` when the result was tapped by hand.
  - On export only: `enGrades` (the class of each answer) and `autoResult`. Plus `classification: { standard, gradingVersion }` at the top.
  - The parameter and option ids are listed in `js/grading.js`.
- The test IDs (`t01_inflation` … `t23_other_procedure`) and the option values are stable. They are listed in `js/form-definition.js`. Map them to the P-test fields when the integration is built.
