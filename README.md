# Flight Test Reports – EN 926-2

A phone app that replaces the paper EN 926-2:2013+A1:2021 flight test sheets:

- **Solo:** "Report Flights Tests" (Rev 17 | 14.03.2024), 28 rows.
- **Tandem:** "Report Flight Test | Tandem" (Rev 17 | 23.05.2024), 22 rows.

It runs on iPhone and Android, works offline at the landing field, and exports a PDF laid out like the paper sheet, plus a JSON data file.

It is a Progressive Web App: plain HTML, CSS and JavaScript, with no build step and no server. Reports are stored on the phone (IndexedDB).

## Install on a phone

Open the app's web address once while online, then:

- **iPhone (Safari):** Share button → *Add to Home Screen*.
- **Android (Chrome):** ⋮ menu → *Install app* (or *Add to Home screen*).

From then on, open it from the home screen icon. It works without network.

> Reports live only on that phone. Export the JSON regularly as a backup. On iPhone, use the app from the home screen icon: Safari may delete data of websites that are not used for a long time.

## Use

1. **+ Solo** or **+ Tandem.** Pilot, place and inspector name are pre-filled from the last report.
2. After each flight, open the report and, for each test you flew, set the **result** (A–F, N/A), the **flight n°** and the criteria you would have circled on paper. Everything is saved automatically.
3. **Test final result** is suggested automatically (the worst grade among the tests). Tap a grade to override it.
4. Sign with your finger, then **Export → Share PDF** (e-mail or WhatsApp to the office) and **Share JSON** (data file).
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

## PDF look and images

- The PDF footer shows the form's ISO code at the bottom right: `ISO | 91.10` (solo) and `ISO | 91.11` (tandem). It is set by `iso` in `FORMS` in `js/form-definition.js`.
- The images are in `img/`:
  - `logo-big.png`: the green letterhead logo, top right.
  - `logo-stamp.png`: the black logo of the inspector stamp, pre-rotated 12°.
  - `pulley-*.png`: the speed-system drawings, shown in the app buttons and in the PDF. They were redrawn from a faint scan, so a cleaner original can replace them with the same file name.
- The PDF can't load files while it is built, so the images are also embedded in `js/pdf-images.js`. After changing any file in `img/`, regenerate it with `python tools/embed-images.py`, then release as usual.

## Files

| Path | Purpose |
| --- | --- |
| `js/form-definition.js` | **The forms** (`FORMS.solo`, `FORMS.tandem`): tests, labels, criteria, `*` and 170 kg markers, header fields, revisions. Edit only this file when a paper form changes. |
| `js/app.js` | Screens (report list, form), autosave, import/export |
| `js/pdf.js` | PDF layout (A4, like the paper sheet) |
| `js/pdf-images.js` | Images for the PDF, generated from `img/` by `tools/embed-images.py` |
| `img/` | Logos and pulley drawings |
| `js/db.js` | Storage on the phone (IndexedDB) |
| `js/signature.js` | Finger signature |
| `js/reference.js` | EN 926-2 reference sheet (download, offline copy, viewer) |
| `sw.js` | Offline cache. **Change `CACHE_VERSION` on every release.** |
| `vendor/jspdf.umd.min.js` | jsPDF 2.5.2 (MIT), stored in the project so it works offline |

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
    "t10_sym_front": { "result": "D", "flight": "1", "criteria": { "obs": ["action", "3_5_sec"] }, "values": {}, "note": "" }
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
- The test IDs (`t01_inflation` … `t23_other_procedure`) and the option values are stable. They are listed in `js/form-definition.js`. Map them to the P-test fields when the integration is built.
