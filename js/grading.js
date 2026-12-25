// EN 926-2:2013+A1:2021 classification of each flight test (the "measured parameter -> class"
// tables of section 5.5.18, one per test). For every row the pilot answers the measured parameters;
// each answer has a class (A, B, C, D or F) and the row's automatic result is the worst of them.
//
// Parameter kinds:
//   choice    options: [{ v, l, g }]  one answer, stored in tests.<id>.en[param]
//   linked    choice whose answer is a paper-form criteria group (from: group id), so the paper
//             circle and the EN answer are the same tap (e.g. take-off rising behaviour)
//   axis      choice without its own class; a matrix parameter combines two axes (sections 10, 14)
//   calc      worked out from other data (speeds, control travel + weight, matrices); read-only
// A choice or axis may have a `default` answer, used until the pilot taps another one.
//
// The circles of the paper form (PDF) follow from the answers: see PAPER / paperCriteria below.
//
// Parameter and option ids are stable keys of the JSON export (future P-test transfer):
// never rename one, only add.

export const EN_STANDARD = 'EN 926-2:2013+A1:2021';
export const GRADING_VERSION = 3;
const ORDER = ['A', 'B', 'C', 'D', 'F'];
export const worst = (letters) => letters.filter(Boolean).reduce((w, g) => (ORDER.indexOf(g) > ORDER.indexOf(w) ? g : w), '');

const c = (v, l, g) => ({ v, l, g });
// Yes/No question; the option with the better class is listed first.
const yesNo = (id, label, gYes, gNo) => ({
  id, label,
  options: ORDER.indexOf(gYes) <= ORDER.indexOf(gNo) ? [c('yes', 'Yes', gYes), c('no', 'No', gNo)] : [c('no', 'No', gNo), c('yes', 'Yes', gYes)],
});
const CASCADE = yesNo('cascade', 'Cascade occurs', 'F', 'A');
const choice = (id, label, options, extra = {}) => ({ id, label, options, ...extra });

// Recovery, sections 10 / 19-21: spontaneous <3 s, 3-5 s, then pilot action windows.
const recovery = (g, five = true) => choice('recovery', 'Recovery', [
  c('spont_lt3', 'Spontaneous < 3 s', g[0]),
  c('spont_3_5', 'Spontaneous 3–5 s', g[1]),
  c('action_3', 'Pilot action, within a further 3 s', g[2]),
  ...(five
    ? [c('action_3_5', 'Pilot action, a further 3–5 s', g[3]), c('action_gt5', 'Pilot action, after a further 5 s', g[4])]
    : [c('action_gt3', 'Pilot action, after a further 3 s', g[3])]),
]);
// Recovery, sections 11 / 12: spontaneous <3 s, 3-5 s, pilot action within / after a further 5 s.
const recovery5 = choice('recovery', 'Recovery', [
  c('spont_lt3', 'Spontaneous < 3 s', 'A'),
  c('spont_3_5', 'Spontaneous 3–5 s', 'C'),
  c('action_5', 'Pilot action, within a further 5 s', 'D'),
  c('action_gt5', 'Pilot action, after a further 5 s', 'F'),
]);
const DIVE_V = ['0_30', '30_60', '60_90', 'gt90'];
const DIVE_L = ['0°–30°', '30°–60°', '60°–90°', '> 90°'];
const dive = (g, label = 'Dive forward angle on exit') => choice('dive', label, DIVE_V.map((v, i) => c(v, DIVE_L[i], g[i])));
const behaviourBE = choice('behaviour', 'Behaviour during big ears', [c('stable', 'Stable flight', 'A'), c('unstable', 'Unstable flight', 'C'), c('deep_stall', 'Deep stall', 'F')]);
const entryBE = choice('entry', 'Entry procedure', [c('dedicated', 'Dedicated controls', 'A'), c('standard', 'Standard technique', 'A'), c('non_standard', 'No dedicated controls, non-standard technique', 'C')]);

// ---- section 10: dive forward angle x change of course (Table 21) ----
const SYM = [
  choice('entry', 'Entry', [c('rock_lt45', 'Rocking back < 45°', 'A'), c('rock_gt45', 'Rocking back > 45°', 'C')]),
  recovery(['A', 'B', 'D', 'F'], false),
  choice('dive', 'Dive forward angle on exit', DIVE_V.map((v, i) => c(v, DIVE_L[i])), { axis: true }),
  choice('course', 'Change of course', [c('keep', 'Keeping course'), c('lt90', 'Entering a turn < 90°'), c('90_180', 'Entering a turn 90°–180°')], { axis: true, default: 'keep' }),
  { id: 'dive_course', label: 'Dive angle × change of course', calc: 'matrix', rows: 'dive', cols: 'course',
    table: { '0_30': { keep: 'A', lt90: 'A', '90_180': 'C' }, '30_60': { keep: 'B', lt90: 'B', '90_180': 'C' },
      '60_90': { keep: 'D', lt90: 'D', '90_180': 'F' }, gt90: { keep: 'F', lt90: 'F', '90_180': 'F' } } },
  CASCADE,
];

// ---- section 14: change of course until re-inflation x maximum dive/roll angle (Table 29) ----
const ASYM = [
  choice('course', 'Change of course until re-inflation', [c('lt90', '< 90°'), c('90_180', '90°–180°'), c('180_360', '180°–360°'), c('gt360', '> 360°')], { axis: true }),
  choice('dive_roll', 'Maximum dive forward or roll angle', [c('0_15', '0°–15°'), c('15_45', '15°–45°'), c('45_60', '45°–60°'), c('60_90', '60°–90°'), c('gt90', '> 90°')], { axis: true }),
  { id: 'course_dive', label: 'Change of course × dive/roll angle', calc: 'matrix', rows: 'course', cols: 'dive_roll',
    table: {
      lt90: { '0_15': 'A', '15_45': 'A', '45_60': 'C', '60_90': 'D', gt90: 'F' },
      '90_180': { '0_15': 'A', '15_45': 'B', '45_60': 'C', '60_90': 'D', gt90: 'F' },
      '180_360': { '0_15': 'A', '15_45': 'C', '45_60': 'C', '60_90': 'D', gt90: 'F' },
      gt360: { '0_15': 'C', '15_45': 'C', '45_60': 'D', '60_90': 'F', gt90: 'F' },
    } },
  choice('reinflation', 'Re-inflation behaviour', [
    c('spontaneous', 'Spontaneous re-inflation', 'A'),
    c('action_3', 'Inflates within 3 s from start of pilot action', 'C'),
    c('action_3_5', 'Inflates in 3–5 s from start of pilot action', 'D'),
    c('none_5', 'No re-inflation within a further 5 s', 'F'),
  ]),
  choice('total_course', 'Total change of course', [c('lt360', '< 360°', 'A'), c('gt360_recovers', '> 360°, tendency to recover', 'C'), c('gt360_no_recovery', '> 360°, no tendency to recover', 'F')]),
  choice('opposite', 'Collapse on the opposite side', [c('no', 'No (or a few cells re-inflating spontaneously)', 'A'), c('yes_no_reversal', 'Yes, no turn reversal', 'C'), c('yes_reversal', 'Yes, causing turn reversal', 'D')]),
  yesNo('twist', 'Twist occurs', 'F', 'A'),
  CASCADE,
];

// Section 4 (Table 9): class from the pressure trend, the symmetric control travel and the weight.
// Travel bands per weight in flight: [A/B above, C from, D/F from] (cm).
const TRAVEL_BANDS = [
  { maxKg: 80, label: '≤ 80 kg', limits: [55, 40, 35] },
  { maxKg: 100, label: '80–100 kg', limits: [60, 45, 35] },
  { maxKg: Infinity, label: '> 100 kg', limits: [65, 50, 35] },
];
const TRAVEL_CLASS = { increasing: ['A', 'C', 'D', 'F'], constant: ['B', 'C', 'F', 'F'], decreasing: ['F', 'F', 'F', 'F'] };
export { TRAVEL_BANDS, TRAVEL_CLASS };

const num = (s) => {
  const n = parseFloat(String(s ?? '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};

export const EN_TESTS = {
  t01_inflation: { section: '5.5.18.1', params: [
    { ...choice('rising', 'Rising behaviour', [
      c('smooth_easy', 'Smooth, easy and constant rising', 'A'),
      c('need_pilot_action', 'Easy rising, some pilot correction needed', 'B'),
      c('overshoots', 'Overshoots, has to be slowed down', 'C'),
      c('hangs_back', 'Hangs back', 'D'),
    ]), from: 'behaviour' },
    yesNo('special_technique', 'Special take-off technique required', 'C', 'A'),
  ] },
  t02_landing: { section: '5.5.18.2', params: [yesNo('special_technique', 'Special landing technique required', 'D', 'A')] },
  t03_speeds: { section: '5.5.18.3', params: [
    { id: 'trim_gt30', label: 'Trim speed more than 30 km/h', calc: 'trim_gt30', options: [c('yes', 'Yes', 'A'), c('no', 'No', 'F')] },
    { id: 'range_gt10', label: 'Speed range using the controls larger than 10 km/h', calc: 'range_gt10', options: [c('yes', 'Yes', 'A'), c('no', 'No', 'F')] },
    { ...choice('min_speed', 'Minimum speed', [c('lt25', '< 25 km/h', 'A'), c('25_30', '25–30 km/h', 'B'), c('gt30', '> 30 km/h', 'D')]), from: 'range', fallback: 'min_speed' },
  ] },
  t04_control_movement: { section: '5.5.18.4', params: [
    choice('pressure', 'Symmetric control pressure', [c('increasing', 'Increasing'), c('constant', 'Approximately constant'), c('decreasing', 'Decreasing')], { axis: true }),
    { id: 'travel', label: 'Pressure × symmetric control travel × weight', calc: 'travel' },
  ] },
  t05_pitch_exit_acc: { section: '5.5.18.5', params: [
    choice('dive', 'Dive forward angle on exit', [c('lt30', '< 30°', 'A'), c('30_60', '30°–60°', 'C'), c('gt60', '> 60°', 'F')]),
    yesNo('collapse', 'Collapse occurs', 'F', 'A'),
  ] },
  t06_pitch_control_acc: { section: '5.5.18.6', params: [yesNo('collapse', 'Collapse occurs', 'F', 'A')] },
  t07_roll_stability: { section: '5.5.18.7', params: [choice('oscillations', 'Oscillations', [c('reducing', 'Reducing', 'A'), c('not_reducing', 'Not reducing', 'F')])] },
  t08_gentle_spirals: { section: '5.5.18.8', params: [choice('tendency', 'Tendency to return to straight flight', [c('spontaneous_exit', 'Spontaneous exit', 'A'), c('constant', 'Turn remains constant', 'C'), c('tightens', 'Turn tightens', 'F')])] },
  t09_spiral_dive: { section: '5.5.18.9', params: [
    choice('initial_response', 'Initial response (first 180°)', [c('immediate_reduction', 'Immediate reduction of rate of turn', 'A'), c('no_immediate_reaction', 'No immediate reaction', 'B'), c('immediate_increase', 'Immediate increase of rate of turn', 'C')]),
    choice('tendency', 'Tendency to return to straight flight', [c('spontaneous_exit', 'Spontaneous exit', 'A'), c('constant', 'Turn remains constant', 'D'), c('tightens', 'Turn tightens', 'F')]),
    { ...choice('turn_angle', 'Turn angle to recover normal flight', [c('lt720', '< 720°, spontaneous recovery', 'A'), c('720_1080', '720°–1080°, spontaneous recovery', 'B'), c('1080_1440', '1080°–1440°, spontaneous recovery', 'C'), c('pilot_action', 'Recovery through pilot action', 'D')]), from: 'turns' },
  ] },
  t10_unacc_collapse: { section: '5.5.18.10', params: SYM },
  t10_sym_front: { section: '5.5.18.10', params: SYM },
  t10_sym_front_acc: { section: '5.5.18.10', params: SYM },
  t11_deep_stall: { section: '5.5.18.11', params: [
    yesNo('achieved', 'Deep stall achieved', 'A', 'A'),
    recovery5,
    dive(['A', 'B', 'D', 'F']),
    choice('course', 'Change of course', [c('lt45', '< 45°', 'A'), c('ge45', '≥ 45°', 'C')]),
    CASCADE,
  ] },
  t12_high_aoa: { section: '5.5.18.12', params: [recovery5, CASCADE] },
  t13_full_stall: { section: '5.5.18.13', params: [
    dive(['A', 'B', 'C', 'F']),
    choice('collapse', 'Collapse', [c('none', 'No collapse', 'A'), c('symmetric', 'Symmetric collapse', 'C')]),
    yesNo('cascade', 'Cascade occurs (other than collapses)', 'F', 'A'),
    choice('rocking', 'Rocking back', [c('lt45', '< 45°', 'A'), c('gt45', '> 45°', 'C')]),
    choice('lines', 'Line tension', [c('most_tight', 'Most lines tight', 'A'), c('many_slack', 'Many lines visibly slack', 'F')]),
  ] },
  t14_small_asym: { section: '5.5.18.14', params: ASYM },
  t14_small_asym_acc: { section: '5.5.18.14', params: ASYM },
  t14_large_asym: { section: '5.5.18.14', params: ASYM },
  t14_large_asym_acc: { section: '5.5.18.14', params: ASYM },
  t15_directional_asym: { section: '5.5.18.15', params: [
    yesNo('keep_course', 'Able to keep course', 'A', 'F'),
    yesNo('turn_180_10s', '180° turn away from the collapsed side possible in 10 s', 'A', 'F'),
    choice('control_range', 'Amount of control range between turn and stall or spin', [c('gt50', 'More than 50 % of the symmetric control travel', 'A'), c('25_50', '25 %–50 %', 'C'), c('lt25', 'Less than 25 %', 'D')]),
  ] },
  t16_trim_spin: { section: '5.5.18.16', params: [yesNo('spin', 'Spin occurs', 'F', 'A')] },
  t17_low_speed_spin: { section: '5.5.18.17', params: [yesNo('spin', 'Spin occurs', 'D', 'A')] },
  t18_spin_recovery: { section: '5.5.18.18', params: [
    { ...choice('rotation', 'Spin rotation angle after release', [c('lt90', 'Stops spinning in less than 90°', 'A'), c('90_180', 'Stops spinning in 90°–180°', 'B'), c('180_360', 'Stops spinning in 180°–360°', 'D'), c('gt360', 'Does not stop spinning within 360°', 'F')]), from: 'rotation' },
    CASCADE,
  ] },
  t19_b_line_stall: { section: '5.5.18.19', params: [
    choice('course', 'Change of course before release', [c('lt45', '< 45°', 'A'), c('gt45', '> 45°', 'C')]),
    choice('behaviour', 'Behaviour before release', [c('stable_straight', 'Remains stable with straight span', 'A'), c('stable_not_straight', 'Remains stable without straight span', 'C'), c('unstable', 'Unstable', 'D')]),
    recovery(['A', 'B', 'D', 'D', 'F']),
    dive(['A', 'A', 'C', 'F']),
    CASCADE,
  ] },
  t20_big_ears: { section: '5.5.18.20', params: [entryBE, behaviourBE, recovery(['A', 'B', 'B', 'D', 'F']), dive(['A', 'D', 'F', 'F'])] },
  t21_big_ears_acc: { section: '5.5.18.21', params: [
    entryBE, behaviourBE, recovery(['A', 'A', 'B', 'D', 'F']), dive(['A', 'D', 'F', 'F']),
    choice('after_release', 'Behaviour right after releasing the accelerator (big ears kept)', [c('stable', 'Stable flight', 'A'), c('unstable', 'Unstable flight', 'C'), c('deep_stall', 'Deep stall', 'F')]),
  ] },
  t22_alt_directional: { section: '5.5.18.22', params: [
    yesNo('turn_180_20s', '180° turn achievable in 20 s', 'A', 'F'),
    yesNo('stall_spin', 'Stall or spin occurs', 'F', 'A'),
  ] },
  t23_other_procedure: { section: '5.5.18.23', params: [
    yesNo('works', 'Procedure works as described', 'A', 'F'),
    yesNo('novice', 'Procedure suitable for novice pilots', 'A', 'C'),
    CASCADE,
  ] },
};

// Section 24 (folding lines, Table 48, as amended by A1:2021): on the footer of the form.
export const FOLDING_LINES = { yes: 'C', no: 'A' };

export const enParams = (testId) => (EN_TESTS[testId] ? EN_TESTS[testId].params : []);
export const optionOf = (p, v) => (p.options || []).find((o) => o.v === v);

// The answer of a choice / linked / axis parameter ('' = not answered).
function answerOf(p, data) {
  const v = p.from ? data.criteria && data.criteria[p.from] : data.en && data.en[p.id];
  return typeof v === 'string' && v ? v : p.default || '';
}
// § 3: the minimum speed class from the typed minimum speed.
const minSpeedClass = (vmin) => (vmin < 25 ? 'lt25' : vmin <= 30 ? '25_30' : 'gt30');

// Every parameter of a row: { id, label, value, valueLabel, grade, kind, note }.
export function evaluate(testId, data, header = {}) {
  const d = data || {};
  const vals = d.values || {};
  const out = [];
  const byId = {};
  for (const p of enParams(testId)) {
    let r;
    if (!p.calc) {
      let value = answerOf(p, d);
      let note = '';
      if (p.fallback === 'min_speed') { // § 3: the typed minimum speed decides; a tap only without it
        const vmin = num(vals.v_min);
        if (vmin !== null) { value = minSpeedClass(vmin); note = `from min ${vmin} km/h`; }
      }
      const o = optionOf(p, value);
      r = { id: p.id, value, valueLabel: o ? o.l : '', grade: !p.axis && o ? o.g : '', kind: p.axis ? 'axis' : p.from ? 'linked' : 'choice', note };
    } else if (p.calc === 'trim_gt30') {
      const t = num(vals.v_trim);
      const yes = t === null ? '' : t > 30 ? 'yes' : 'no';
      r = { id: p.id, value: yes, valueLabel: yes ? `${yes === 'yes' ? 'Yes' : 'No'} (trim ${t} km/h)` : '', grade: yes ? optionOf(p, yes).g : '', kind: 'calc', note: yes ? '' : 'enter the trim speed' };
    } else if (p.calc === 'range_gt10') {
      const t = num(vals.v_trim);
      const m = num(vals.v_min);
      const yes = t === null || m === null ? '' : t - m > 10 ? 'yes' : 'no';
      r = { id: p.id, value: yes, valueLabel: yes ? `${yes === 'yes' ? 'Yes' : 'No'} (${t} − ${m} = ${+(t - m).toFixed(1)} km/h)` : '', grade: yes ? optionOf(p, yes).g : '', kind: 'calc', note: yes ? '' : 'enter min and trim speed' };
    } else if (p.calc === 'travel') {
      const pressure = byId.pressure && byId.pressure.value;
      const cm = num(vals.travel_cm);
      const kg = num(header.totalWeight);
      let value = '';
      let label = '';
      let grade = '';
      let note = '';
      if (!pressure) note = 'tap the pressure';
      else if (cm === null) note = 'enter the travel (cm)';
      else if (kg === null) note = 'enter the total weight in flight (top of the form)';
      else {
        const band = TRAVEL_BANDS.find((b) => kg <= b.maxKg);
        const [hi, mid, lo] = band.limits;
        const i = cm > hi ? 0 : cm >= mid ? 1 : cm >= lo ? 2 : 3;
        value = ['gt' + hi, mid + '_' + hi, lo + '_' + mid, 'lt' + lo][i];
        label = `${cm} cm at ${kg} kg (${band.label}): ${['> ' + hi, mid + '–' + hi, lo + '–' + mid, '< ' + lo][i]} cm`;
        grade = TRAVEL_CLASS[pressure][i];
      }
      r = { id: p.id, value, valueLabel: label, grade, kind: 'calc', note };
    } else if (p.calc === 'matrix') {
      const a = byId[p.rows] && byId[p.rows].value;
      const b = byId[p.cols] && byId[p.cols].value;
      const grade = a && b ? (p.table[a] || {})[b] || '' : '';
      r = { id: p.id, value: grade ? `${a}|${b}` : '', valueLabel: grade ? `${byId[p.rows].valueLabel} × ${byId[p.cols].valueLabel}` : '', grade, kind: 'calc',
        note: grade ? '' : `answer both: ${enParams(testId).find((x) => x.id === p.rows).label.toLowerCase()} and ${enParams(testId).find((x) => x.id === p.cols).label.toLowerCase()}` };
    }
    r.label = p.label;
    byId[p.id] = r;
    out.push(r);
  }
  return out;
}

// Worst class of the answered parameters ('' if none).
// Row 23 ("any other flight procedure") is N/A while its paper answer is No.
export function autoResult(testId, data, header) {
  if (testId === 't23_other_procedure' && paperCriteria(testId, data, header).answer === 'no') return 'NA';
  return worst(evaluate(testId, data, header).map((r) => r.grade));
}

// For the JSON export: every answer (stored, linked and computed) and its class.
export function enExport(testId, data, header) {
  const ev = evaluate(testId, data, header);
  const answers = {};
  const grades = {};
  for (const r of ev) {
    if (r.value) answers[r.id] = r.value;
    if (r.grade) grades[r.id] = r.grade;
  }
  return { answers, grades, auto: autoResult(testId, data, header) };
}

// "Rest = A": the answers that give an A for every parameter not answered yet.
// Returns { en: {param: v}, criteria: {group: v} } (linked parameters go to the paper criteria).
export function restA(testId, data) {
  const d = data || {};
  const en = {};
  const criteria = {};
  for (const p of enParams(testId)) {
    if (p.calc || answerOf(p, d)) continue;
    if (p.fallback === 'min_speed' && d.values && num(d.values.v_min) !== null) continue;
    const first = p.axis ? p.options[0] : p.options.find((o) => o.g === 'A');
    if (!first) continue;
    if (p.from) criteria[p.from] = first.v; else en[p.id] = first.v;
  }
  return { en, criteria };
}

// ---------- Paper form circles (PDF) from the answers ----------
// PAPER[testId][group] = (answers) => the group's value on the paper form ('' / [] = nothing circled).
// answers[param] = { value, grade } as given by evaluate(). These groups are not tapped in the app.
const gradeAtLeast = (g, min) => !!g && ORDER.indexOf(g) >= ORDER.indexOf(min);
const isPilotAction = (v) => /^action/.test(v || '');
const pick = (...pairs) => pairs.filter(([on]) => on).map(([, v]) => v);
const SYM_PAPER = {
  obs: (a) => pick(
    [a.entry.value === 'rock_gt45', 'rocking'],
    [!!a.dive.value && a.dive.value !== '0_30', 'dive'],
    [isPilotAction(a.recovery.value), 'action'],
    [a.recovery.value === 'spont_3_5', '3_5_sec']),
};
const ASYM_PAPER = {
  course: (a) => ({ lt90: 'lt90', '90_180': '90_180', '180_360': 'gt180', gt360: 'gt180' }[a.course.value] || ''),
  dive: (a) => ({ '0_15': 'lt15', '15_45': '15_45', '45_60': 'gt45', '60_90': 'gt45', gt90: 'gt45' }[a.dive_roll.value] || ''),
  obs: (a) => pick([gradeAtLeast(a.reinflation.grade, 'C'), 'action'], [gradeAtLeast(a.opposite.grade, 'C'), 'opp_col']),
};
const bigEarsPaper = (acc) => ({
  type: (a) => ({ dedicated: 'dedicated', standard: 'classic' }[a.entry.value] || ''),
  obs: (a) => pick(
    [gradeAtLeast(a.behaviour.grade, 'B') || (acc && gradeAtLeast(a.after_release.grade, 'C')), 'stability'],
    [isPilotAction(a.recovery.value), 'action'],
    [a.recovery.value === 'spont_3_5', '3_5_sec']),
});
export const PAPER = {
  t09_spiral_dive: { reaction: (a) => pick([a.initial_response.value === 'no_immediate_reaction', 'no_immediate_reaction']) },
  t10_unacc_collapse: SYM_PAPER,
  t10_sym_front: SYM_PAPER,
  t10_sym_front_acc: SYM_PAPER,
  t11_deep_stall: {
    obs: (a) => pick(
      [gradeAtLeast(a.dive.grade, 'B'), 'dive'],
      [isPilotAction(a.recovery.value), 'action'],
      [a.recovery.value === 'spont_3_5', '3_5_sec']),
  },
  t13_full_stall: { obs: (a) => pick([a.rocking.value === 'gt45', 'rocking'], [gradeAtLeast(a.dive.grade, 'B'), 'dive']) },
  t14_small_asym: ASYM_PAPER,
  t14_small_asym_acc: ASYM_PAPER,
  t14_large_asym: ASYM_PAPER,
  t14_large_asym_acc: ASYM_PAPER,
  t20_big_ears: bigEarsPaper(false),
  t21_big_ears_acc: bigEarsPaper(true),
  // "Any other flight procedure": No unless one of its questions is answered.
  t23_other_procedure: { answer: (a, any) => (any ? 'yes' : 'no') },
};

// Paper groups that follow the answers (not tapped in the app): PAPER groups and linked ones.
export function paperGroups(testId) {
  return new Set([...Object.keys(PAPER[testId] || {}), ...enParams(testId).filter((p) => p.from).map((p) => p.from)]);
}

// The row's paper criteria with the PAPER groups worked out from the answers.
// A row with no answer of its own yet (a report from the app before 1.6, or imported from the
// main app) keeps the circles it has, so nothing tapped by hand is lost.
export function paperCriteria(testId, data, header = {}) {
  const d = data || {};
  const out = { ...(d.criteria || {}) };
  const rules = PAPER[testId];
  if (rules) {
    const any = Object.keys(d.en || {}).length > 0;
    const answers = {};
    for (const r of evaluate(testId, d, header)) answers[r.id] = r;
    for (const [group, rule] of Object.entries(rules)) {
      if (any || out[group] === undefined || out[group] === '') out[group] = rule(answers, any);
    }
  }
  if (testId === 't03_speeds') { // the typed minimum speed circles its range
    const vmin = num(d.values && d.values.v_min);
    if (vmin !== null) out.range = minSpeedClass(vmin);
  }
  return out;
}

// The same rules in words, for the grading rules view.
const SYM_TEXT = ['Rocking: entry rocking back > 45°', 'Dive: dive forward 30°–60° or more', 'Action: recovery through pilot action', '3-5 sec: spontaneous recovery in 3–5 s'];
const ASYM_TEXT = ['<90° / 90°-180°: change of course < 90° / 90°–180°', '>180°: change of course 180°–360° or > 360°',
  '<15° / 15°-45°: dive or roll 0°–15° / 15°–45°', '>45°: dive or roll 45°–60° or more', 'Action: re-inflation behaviour C or worse', 'Opp col: collapse on the opposite side C or worse'];
const BE_TEXT = ['Dedicated: entry with dedicated controls', 'Classic: entry with the standard technique', 'Stability: behaviour during big ears not A',
  'Action: recovery through pilot action', '3-5 sec: spontaneous recovery in 3–5 s'];
export const PAPER_TEXT = {
  t01_inflation: ['The rising behaviour answer is the paper circle'],
  t03_speeds: ['<25 / 25-30 / >30 km/h: from the min speed typed on the row (tap the minimum speed only if no speed is typed)'],
  t09_spiral_dive: ['No immed. react.: initial response "No immediate reaction"', 'Turn angle answer is the paper circle'],
  t10_unacc_collapse: SYM_TEXT, t10_sym_front: SYM_TEXT, t10_sym_front_acc: SYM_TEXT,
  t11_deep_stall: ['Dive: dive forward angle B or worse', 'Action: recovery through pilot action (D, F)', '3-5 sec: spontaneous recovery in 3–5 s (C)'],
  t13_full_stall: ['Dive: dive forward angle B or worse', 'Rocking: rocking back > 45° (C)'],
  t14_small_asym: ASYM_TEXT, t14_small_asym_acc: ASYM_TEXT, t14_large_asym: ASYM_TEXT, t14_large_asym_acc: ASYM_TEXT,
  t18_spin_recovery: ['The spin rotation answer is the paper circle'],
  t20_big_ears: BE_TEXT,
  t21_big_ears_acc: [...BE_TEXT, 'Stability: behaviour after releasing the accelerator C or F'],
  t23_other_procedure: ['No, unless one of the questions is answered: then Yes'],
};
