// Single source of truth for the paper forms (Air Turquoise):
//   solo:   "REPORT FLIGHTS TESTS | EN 926-2:2013+A1:2021"          Rev 17 | 14.03.2024
//   tandem: "REPORT FLIGHT TEST | TANDEM | EN 926-2:2013+A1:2021"   Rev 17 | 23.05.2024
// The UI, the PDF and the JSON export are all generated from this file.
// When a paper form changes, update it here and bump that form's revision.
//
// Test IDs are stable keys used in the JSON export (and a later P-test import):
// never rename an existing ID, only add new ones. Solo and tandem share the same IDs.

import { FOLDING_LINES, enParams, paperCriteria, autoResult } from './grading.js';

// 2: adds gliderType (solo/tandem), spreaderType, spreaderLength. Version 1 files load as solo.
// 3: adds per test `en` (EN 926-2 answers, see grading.js) and `resultManual`.
export const SCHEMA_VERSION = 3;

export const FORM = {
  standard: 'EN 926-2:2013+A1:2021',
  lab: {
    name: 'AIR TURQUOISE SA | PARA-TEST.COM',
    address: 'Route du Pré-au-Comte 8 | CH-1844 Villeneuve',
    tagline: 'Test laboratory for paragliders, paraglider harnesses and paraglider emergency parachutes',
  },
};

// Possible values of the "Result" box, from best to worst. NA is ignored for the final result.
export const RESULTS = ['A', 'B', 'C', 'D', 'F', 'NA'];
export const GRADE_ORDER = ['A', 'B', 'C', 'D', 'F'];
export const resultLabel = (r) => (r === 'NA' ? 'N/A' : r || '');

// Option helper: o('value', 'Label shown')
const o = (v, l) => ({ v, l });

// Reusable criteria groups.
// type 'single' = one choice at most (tap again to clear), 'multi' = any number.
// sep = separator printed between options in the PDF; prefix = text printed before the group.
const RDA35 = { id: 'obs', type: 'multi', sep: ' | ', options: [o('rocking', 'Rocking'), o('dive', 'Dive'), o('action', 'Action'), o('3_5_sec', '3-5 sec')] };
const ASYM = [
  { id: 'course', type: 'single', sep: ' / ', options: [o('lt90', '<90°'), o('90_180', '90°-180°'), o('gt180', '>180°')] },
  { id: 'dive', type: 'single', sep: ' / ', prefix: ' # ', options: [o('lt15', '<15°'), o('15_45', '15°-45°'), o('gt45', '>45°')] },
  { id: 'obs', type: 'multi', sep: ' | ', prefix: ' | ', options: [o('action', 'Action'), o('opp_col', 'Opp col')] },
];
const BIG_EARS = [
  { id: 'type', type: 'single', sep: ' / ', options: [o('dedicated', 'Dedicated'), o('classic', 'Classic')] },
  { id: 'obs', type: 'multi', sep: ' | ', prefix: '   ', options: [o('stability', 'Stability'), o('action', 'Action'), o('3_5_sec', '3-5 sec')] },
];

// twice: true => marked "*" (Executed twice) on the paper form.
// The EN 926-2 reference opens section `no`; refSub = which sub-test of that section to open (sections 10 and 14).
// fields: numeric inputs written on the form. groups: criteria to circle.
const SOLO_TESTS = [
  { id: 't01_inflation', no: '1', label: 'Inflation/take-off', twice: true,
    groups: [{ id: 'behaviour', type: 'single', sep: ' / ', options: [o('smooth_easy', 'smooth-easy'), o('need_pilot_action', 'need pilot action'), o('overshoots', 'overshoots'), o('hangs_back', 'hangs back')] }] },
  { id: 't02_landing', no: '2', label: 'Landing' },
  { id: 't03_speeds', no: '3', label: 'Speeds in straight flight',
    fields: [
      { id: 'v_min', label: 'Min', unit: 'km/h' },
      { id: 'v_trim', label: 'Trim', unit: 'km/h' },
      { id: 'v_max', label: 'Max', unit: 'km/h' },
    ],
    groups: [{ id: 'range', type: 'single', sep: ' / ', options: [o('lt25', '<25'), o('25_30', '25-30'), o('gt30', '>30 km/h')] }] },
  { id: 't04_control_movement', no: '4', label: 'Control movement',
    fields: [{ id: 'travel_cm', label: 'Travel', unit: 'cm' }] },
  { id: 't05_pitch_exit_acc', no: '5', label: 'Pitch stability exiting accelerated flight' },
  { id: 't06_pitch_control_acc', no: '6', label: 'Pitch stability operating control during accelerated flight' },
  { id: 't07_roll_stability', no: '7', label: 'Roll stability and damping' },
  { id: 't08_gentle_spirals', no: '8', label: 'Stability in gentle spirals' },
  { id: 't09_spiral_dive', no: '9', label: 'Behaviour exiting a fully developed spiral dive',
    groups: [
      { id: 'reaction', type: 'multi', sep: '', options: [o('no_immediate_reaction', 'No immed. react.')] },
      { id: 'turns', type: 'single', sep: ' / ', prefix: ' | ', options: [o('lt720', '<720°'), o('720_1080', '720°-1080°'), o('1080_1440', '1080°-1440°'), o('pilot_action', 'pilot action')] },
    ] },
  { id: 't10_unacc_collapse', no: '10', refSub: 0, label: 'Unaccelerated collapse', sub: '(approximately 30% chord)', twice: true, groups: [RDA35] },
  { id: 't10_sym_front', no: '10', refSub: 1, label: 'Sym. front collapse at least 50%', twice: true, groups: [RDA35] },
  { id: 't10_sym_front_acc', no: '10', refSub: 2, label: 'Sym. front collapse with acc. at least 50%', twice: true, groups: [RDA35] },
  { id: 't11_deep_stall', no: '11', label: 'Exiting deep stall (with brake)',
    groups: [{ id: 'obs', type: 'multi', sep: ' | ', options: [o('dive', 'Dive'), o('action', 'Action'), o('3_5_sec', '3-5 sec')] }] },
  { id: 't12_high_aoa', no: '12', label: 'High angle of attack recovery (B-Stall slow)' },
  { id: 't13_full_stall', no: '13', label: 'Recovery from a developed Full Stall', twice: true,
    groups: [{ id: 'obs', type: 'multi', sep: ' | ', options: [o('rocking', 'Rocking'), o('dive', 'Dive')] }] },
  { id: 't14_small_asym', no: '14', refSub: 0, label: 'Small asymmetric collapse', twice: true, groups: ASYM },
  { id: 't14_small_asym_acc', no: '14', refSub: 0, label: 'Small asymmetric collapse acc.', twice: true, groups: ASYM },
  { id: 't14_large_asym', no: '14', refSub: 1, label: 'Large asymmetric collapse', twice: true, groups: ASYM },
  { id: 't14_large_asym_acc', no: '14', refSub: 1, label: 'Large asymmetric collapse acc.', twice: true, groups: ASYM },
  { id: 't15_directional_asym', no: '15', label: 'Directional control with a maintained asy collapse', sub: '(50%)' },
  { id: 't16_trim_spin', no: '16', label: 'Trim speed spin tendency' },
  { id: 't17_low_speed_spin', no: '17', label: 'Low speed spin tendency' },
  { id: 't18_spin_recovery', no: '18', label: 'Recovery from a developed spin', twice: true,
    groups: [{ id: 'rotation', type: 'single', sep: ' / ', options: [o('lt90', '<90°'), o('90_180', '90°-180°'), o('180_360', '180°-360°'), o('gt360', '>360°')] }] },
  { id: 't19_b_line_stall', no: '19', label: 'B-line stall (fast)' },
  { id: 't20_big_ears', no: '20', label: 'Big ears', groups: BIG_EARS },
  { id: 't21_big_ears_acc', no: '21', label: 'Big ears acc. flight', groups: BIG_EARS },
  { id: 't22_alt_directional', no: '22', label: 'Alternative means of directional control' },
  { id: 't23_other_procedure', no: '23', label: 'Any other flight procedure and/or configuration described in the user manual',
    other: true, // has a Yes/No answer and an "If yes, describe" text (stored in note)
    groups: [{ id: 'answer', type: 'single', sep: '  ', options: [o('yes', 'Yes'), o('no', 'No')] }] },
];

// ---------- Tandem: same tests minus the accelerated ones (no speed system) ----------
const TANDEM_EXCLUDED = new Set(['t05_pitch_exit_acc', 't06_pitch_control_acc', 't10_sym_front_acc', 't14_small_asym_acc', 't14_large_asym_acc', 't21_big_ears_acc']);
// Rows marked "170kg" (blue) on the tandem sheet.
const TANDEM_AT170 = new Set(['t13_full_stall', 't14_large_asym', 't15_directional_asym', 't18_spin_recovery', 't19_b_line_stall']);
const TANDEM_TESTS = SOLO_TESTS.filter((t) => !TANDEM_EXCLUDED.has(t.id)).map((t) => {
  const c = { ...t };
  if (TANDEM_AT170.has(t.id)) c.at170 = true;
  if (t.id === 't03_speeds') c.fields = t.fields.filter((f) => f.id !== 'v_max'); // [min | trim km/h]
  return c;
});

// ---------- Header fields (top of the sheet) ----------
// type: 'text' (default) | 'date' | 'seg' (buttons, one choice). showIf: only shown when another field has a value.
const COMMON_HEAD = [
  { id: 'place', label: 'Place', wide: true },
  { id: 'date', label: 'Date', type: 'date' },
  { id: 'pilot', label: 'Pilot', wide: true },
  { id: 'gliderManufacturer', label: 'Glider manufacturer' },
  { id: 'gliderModel', label: 'Glider model', wide: true },
  { id: 'gliderSize', label: 'Size' },
  { id: 'harness', label: 'Harness', wide: true },
  { id: 'totalWeight', label: 'Total weight in flight', unit: 'kg', inputmode: 'decimal' },
];
const WEIGHT_LABELS = { min: 'Min', mid: 'Mid', max: 'Max' };
const TRIMMER_LABELS = { close: 'Close', open: 'Open' };
export const weightLabel = (v) => WEIGHT_LABELS[v] || '';
export const trimmerLabel = (v) => TRIMMER_LABELS[v] || v || '';

const SOLO_HEAD = [
  ...COMMON_HEAD,
  { id: 'weightConfig', label: 'Weight config.', type: 'seg', options: [o('min', 'Min'), o('max', 'Max')] },
  // Solo trimmers: Yes / No (No by default). Reports from before 1.7 may hold free text: kept and printed as is.
  { id: 'trimmers', label: 'Trimmers', type: 'seg', options: [o('yes', 'Yes'), o('no', 'No')] },
  { id: 'distKara', label: 'Dist btwn kara', unit: 'cm', inputmode: 'decimal' },
  { id: 'distSeat', label: 'Dist btwn seat', unit: 'cm', inputmode: 'decimal' },
];
// Values a new report starts with (the pilot can change them).
const NEW_DEFAULTS = { solo: { trimmers: 'no', distSeat: '43' }, tandem: {} };
const TANDEM_HEAD = [
  ...COMMON_HEAD,
  { id: 'weightConfig', label: 'Weight config.', type: 'seg', options: [o('min', 'Min'), o('mid', 'Mid'), o('max', 'Max')] },
  { id: 'trimmers', label: 'Trimmers', type: 'seg', wide: true, options: [o('close', 'Close'), o('open', 'Open')] },
  { id: 'distKara', label: 'Dist btwn kara', unit: 'cm', inputmode: 'decimal' },
  { id: 'distSeat', label: 'Dist btwn seat', unit: 'cm', inputmode: 'decimal' },
  { id: 'spreaderType', label: 'Type of spreaders', type: 'seg', wide: true, options: [o('na', 'N/A'), o('soft', 'Soft'), o('rigid', 'Rigid')] },
  { id: 'spreaderLength', label: 'Length of spreaders (rigid only)', unit: 'cm', inputmode: 'decimal', wide: true, showIf: { field: 'spreaderType', value: 'rigid' } },
];

// Speed system pulley positions (solo only). img = drawing shown in the app; pdf = label as printed on the paper form.
const sp = (v, l, pdf) => ({ v, l, pdf: pdf || l, img: `img/pulley-${v}.png` });
export const SPEED_SYSTEM = [sp('cross', 'cross'), sp('middle', 'middle'), sp('touch', 'touch'), sp('limiter', 'limiter', 'limitor')];

// ---------- The two forms ----------
export const FORMS = {
  solo: {
    id: 'solo', name: 'Solo', title: 'REPORT FLIGHTS TESTS', revision: 'Rev 17 | 14.03.2024', iso: 'ISO | 91.10',
    tests: SOLO_TESTS, headerFields: SOLO_HEAD, speedSystem: true,
  },
  tandem: {
    id: 'tandem', name: 'Tandem', title: 'REPORT FLIGHT TEST | TANDEM', revision: 'Rev 17 | 23.05.2024', iso: 'ISO | 91.11',
    tests: TANDEM_TESTS, headerFields: TANDEM_HEAD, speedSystem: false,
  },
};

export function getForm(report) {
  return FORMS[report && report.gliderType] || FORMS.solo;
}

// Blank report.
export function newReport(type = 'solo', defaults = {}) {
  const form = FORMS[type] || FORMS.solo;
  const now = new Date().toISOString();
  return {
    id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2)),
    schemaVersion: SCHEMA_VERSION,
    gliderType: form.id, // 'solo' | 'tandem'
    standard: FORM.standard,
    formRevision: form.revision,
    createdAt: now,
    updatedAt: now,
    header: {
      place: defaults.place || '',
      date: new Date().toISOString().slice(0, 10),
      pilot: defaults.pilot || '',
      gliderManufacturer: '', gliderModel: '', gliderSize: '',
      harness: '', totalWeight: '',
      weightConfig: '', // solo: min | max; tandem: min | mid | max
      trimmers: '', // solo: yes | no (free text before 1.7); tandem: close | open
      distKara: '', distSeat: '',
      ...NEW_DEFAULTS[form.id],
      spreaderType: '', // tandem only: na | soft | rigid
      spreaderLength: '', // tandem only, cm (rigid spreaders)
    },
    tests: Object.fromEntries(form.tests.map((t) => {
      const row = emptyTest();
      row.criteria = paperCriteria(t.id, row); // default circles (row 23: No)
      row.result = autoResult(t.id, row); // row 23: N/A while it is No
      return [t.id, row];
    })),
    footer: {
      comments: '',
      foldingLine: '', // 'yes' | 'no'
      crossLine: '',
      speedSystem: '', // solo only: cross | middle | touch | limiter
      manufacturerReq: '', // 'P' | 'F'
      finalResult: '', // '' = use the suggested result
      inspectorName: defaults.inspectorName || defaults.pilot || '',
      signature: '', // PNG data URL
    },
  };
}

// en: EN 926-2 answers (js/grading.js). resultManual: the Result letter was tapped by hand
// (otherwise it follows the EN 926-2 answers).
export function emptyTest() {
  return { result: '', flight: '', criteria: {}, values: {}, note: '', en: {}, resultManual: false };
}

// Make sure an imported or older report has every key its form expects.
// Reports without gliderType (schema 1) are solo reports.
export function normalizeReport(r) {
  const type = FORMS[r.gliderType] ? r.gliderType : 'solo';
  const base = newReport(type);
  const out = { ...base, ...r, gliderType: type, schemaVersion: SCHEMA_VERSION };
  out.header = { ...base.header, ...(r.header || {}) };
  out.footer = { ...base.footer, ...(r.footer || {}) };
  out.tests = { ...(r.tests || {}) };
  for (const t of FORMS[type].tests) {
    const old = out.tests[t.id] || {};
    const row = { ...emptyTest(), ...old };
    // Reports from before schema 3 had hand-picked results only: keep them as manual.
    if (old.resultManual === undefined) row.resultManual = !!row.result;
    row.en = row.en && typeof row.en === 'object' ? { ...row.en } : {};
    // Answers that live elsewhere (paper criteria, computed) may come back from an export: drop them.
    for (const p of enParams(t.id)) if (p.from || p.calc) delete row.en[p.id];
    delete row.enGrades; delete row.autoResult; // derived, written by the export only
    row.criteria = paperCriteria(t.id, row, out.header); // paper circles follow the answers
    if (!row.resultManual) row.result = autoResult(t.id, row, out.header);
    out.tests[t.id] = row;
  }
  return out;
}

// Flight n° of a test row: one or more flights picked from 1..10, stored as "1,2,3".
// Older reports had free text ("3/4", "1-3", "12"): numbers 1..10 and ranges of them are read
// as picks, anything else is kept as is at the end so no data is lost.
export const FLIGHT_NUMBERS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
const MAX_FLIGHT = FLIGHT_NUMBERS[FLIGHT_NUMBERS.length - 1];

export function parseFlights(str) {
  const nums = new Set();
  const extra = [];
  for (const tok of String(str || '').split(/[\s,;/+&]+/).filter(Boolean)) {
    const m = tok.match(/^(\d+)(?:-(\d+))?$/);
    const a = m && Number(m[1]);
    const b = m && (m[2] ? Number(m[2]) : a);
    if (m && a >= 1 && b <= MAX_FLIGHT && a <= b) {
      for (let n = a; n <= b; n++) nums.add(n);
    } else if (!extra.includes(tok)) {
      extra.push(tok);
    }
  }
  return { nums, extra };
}

function joinFlights(nums, extra) {
  return [...[...nums].sort((x, y) => x - y), ...extra].join(',');
}

// Add or remove flight n (a number 1..10, or a kept free-text value) and return the new string.
export function toggleFlight(str, n) {
  const { nums, extra } = parseFlights(str);
  const num = Number(n);
  if (FLIGHT_NUMBERS.includes(num) && String(num) === String(n)) {
    if (nums.has(num)) nums.delete(num); else nums.add(num);
  } else {
    const i = extra.indexOf(String(n));
    if (i >= 0) extra.splice(i, 1); else extra.push(String(n));
  }
  return joinFlights(nums, extra);
}

// Shorter form for a narrow space: consecutive runs become ranges ("1,2,3,5" -> "1-3,5").
export function compactFlights(str) {
  const { nums, extra } = parseFlights(str);
  const sorted = [...nums].sort((x, y) => x - y);
  const parts = [];
  for (let i = 0; i < sorted.length; i++) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    parts.push(j - i >= 2 ? `${sorted[i]}-${sorted[j]}` : sorted.slice(i, j + 1).join(','));
    i = j;
  }
  return [...parts, ...extra].join(',');
}

// A row is done when it has a result and a flight n° (an N/A row needs no flight n°).
export function isRowDone(test, data) {
  return !!data && !!data.result && (data.result === 'NA' || !!String(data.flight || '').trim());
}

// What must be filled in before the PDF can be shared or downloaded ("anti-forgetting").
// One entry per open item: { testId, no, label, what, text }. Add new rules here.
export function missingItems(report) {
  const out = [];
  for (const t of getForm(report).tests) {
    const d = report.tests[t.id] || {};
    const row = { testId: t.id, no: t.no, label: t.label };
    if (!d.result) out.push({ ...row, what: 'result', text: 'no result' });
    else if (d.result !== 'NA' && !String(d.flight || '').trim()) out.push({ ...row, what: 'flight', text: 'no flight n°' });
  }
  return out;
}

// Solo trimmers as printed: Yes / No, or the free text of a report from before 1.7.
export const soloTrimmersText = (v) => ({ yes: 'Yes', no: 'No' }[v] ?? (v || ''));

export function progress(report) {
  const tests = getForm(report).tests;
  const done = tests.filter((t) => isRowDone(t, report.tests[t.id])).length;
  return { done, total: tests.length };
}

// Worst grade among the rows of the report's form (N/A and empty ignored), and the folding
// lines (EN 926-2 section 24, A1:2021: used = C).
export function suggestedFinalResult(report) {
  let worst = -1;
  for (const t of getForm(report).tests) {
    const i = GRADE_ORDER.indexOf(report.tests[t.id]?.result);
    if (i > worst) worst = i;
  }
  const fl = GRADE_ORDER.indexOf(FOLDING_LINES[report.footer && report.footer.foldingLine]);
  if (fl > worst) worst = fl;
  return worst >= 0 ? GRADE_ORDER[worst] : '';
}

export function finalResult(report) {
  return report.footer.finalResult || suggestedFinalResult(report);
}

export function reportTitle(report) {
  const h = report.header;
  const glider = [h.gliderManufacturer, h.gliderModel, h.gliderSize].filter(Boolean).join(' ');
  return glider || 'Untitled glider';
}

// Export file name: date_manufacturer_model_size_weightConfig[_trimmers if tandem], e.g.
// 2026-12-15_Advance_Bi-Beta-7_39-m2_mid_close. Empty fields are left out.
export function fileBaseName(report) {
  const h = report.header;
  const form = getForm(report);
  const trim = form.id === 'tandem' ? h.trimmers : '';
  const parts = [h.date, h.gliderManufacturer, h.gliderModel, h.gliderSize, h.weightConfig, trim]
    .filter(Boolean)
    .map((s) => String(s).normalize('NFKD').replace(/[̀-ͯ]/g, '').trim().replace(/[^\w.-]+/g, '-')); // "39 m²" -> "39-m2", "é" -> "e"
  return parts.join('_');
}
