# Flight Test Reports – EN 926-2

A phone app that replaces the paper "Report Flights Tests | EN 926-2:2013+A1:2021" sheet (Rev 17 | 14.03.2024).
It runs on iPhone and Android, works offline at the landing field, and exports a PDF laid out like the paper sheet, plus a JSON data file.

It is a Progressive Web App: plain HTML, CSS and JavaScript, with no build step and no server. Reports are stored on the phone (IndexedDB).

## Install on a phone

Open the app's web address once while online, then:

- **iPhone (Safari):** Share button → *Add to Home Screen*.
- **Android (Chrome):** ⋮ menu → *Install app* (or *Add to Home screen*).

From then on, open it from the home screen icon. It works without network.

> Reports live only on that phone. Export the JSON regularly as a backup. On iPhone, use the app from the home screen icon: Safari may delete data of websites that are not used for a long time.

## Use

1. **+ New report.** Pilot, place and inspector name are pre-filled from the last report.
2. After each flight, open the report and, for each test you flew, set the **result** (A–F, N/A), the **flight n°** and the criteria you would have circled on paper. Everything is saved automatically.
3. **Test final result** is suggested automatically (the worst grade among the tests). Tap a grade to override it.
4. Sign with your finger, then **Export → Share PDF** (e-mail or WhatsApp to the office) and **Share JSON** (data file).
5. **New sheet, same glider** (on the report list) starts the next weight configuration with the header copied (Min ↔ Max switched).
6. **Import** (on the report list) loads a JSON file back, for a restore or to move a report to another phone.

## Files

| Path | Purpose |
| --- | --- |
| `js/form-definition.js` | **The form itself**: tests, labels, criteria, `*` markers, revision. Edit only this file when the paper form changes. |
| `js/app.js` | Screens (report list, form), autosave, import/export |
| `js/pdf.js` | PDF layout (A4, like the paper sheet) |
| `js/db.js` | Storage on the phone (IndexedDB) |
| `js/signature.js` | Finger signature |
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
  "schemaVersion": 1,
  "standard": "EN 926-2:2013+A1:2021",
  "formRevision": "Rev 17 | 14.03.2024",
  "id": "uuid", "createdAt": "...", "updatedAt": "...", "exportedAt": "...",
  "header": {
    "place": "Villeneuve", "date": "2026-12-18", "pilot": "...",
    "gliderManufacturer": "Niviuk", "gliderModel": "Kaisen PR", "gliderSize": "21",
    "harness": "...", "totalWeight": "90", "weightConfig": "max",   // "min" | "max"
    "trimmers": "0", "distKara": "44", "distSeat": "43"
  },
  "tests": {
    "t01_inflation": { "result": "C", "flight": "1", "criteria": { "behaviour": "overshoots" }, "values": {}, "note": "" },
    "t03_speeds":    { "result": "A", "flight": "3", "criteria": {}, "values": { "v_min": "24", "v_trim": "36", "v_max": "52" }, "note": "" },
    "t10_sym_front": { "result": "D", "flight": "1", "criteria": { "obs": ["action", "3_5_sec"] }, "values": {}, "note": "" }
    // ... one entry per test ID in js/form-definition.js
  },
  "footer": {
    "comments": "", "foldingLine": "yes", "crossLine": "yes",
    "speedSystem": "limiter",          // cross | middle | touch | limiter
    "manufacturerReq": "P",            // P | F
    "finalResult": "",                 // "" = automatic (worst test grade)
    "inspectorName": "...", "signature": "data:image/png;base64,..."
  }
}
```

- `result` is one of `A B C D F NA`, or `""` if not filled in.
- The test IDs (`t01_inflation` … `t23_other_procedure`) and the option values are stable. They are listed in `js/form-definition.js`. Map them to the P-test fields when the integration is built.
