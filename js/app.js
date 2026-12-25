import {
  FORM, FORMS, getForm, RESULTS, GRADE_ORDER, SPEED_SYSTEM, SCHEMA_VERSION,
  newReport, normalizeReport, progress, suggestedFinalResult, finalResult, reportTitle,
  fileBaseName, resultLabel, isRowDone, weightLabel, trimmerLabel, missingItems,
  FLIGHT_NUMBERS, parseFlights, toggleFlight,
} from './form-definition.js';
import { db, requestPersistence } from './db.js';
import { buildPdf, preparePdf } from './pdf.js';
import { openSignaturePad } from './signature.js';
import { openPdfPreview } from './preview.js';
import { openReference, refreshReference } from './reference.js';
import { IS_BETA } from './env.js';
import {
  EN_STANDARD, GRADING_VERSION, EN_TESTS, enParams, evaluate, autoResult, enExport, restA, paperGroups, paperCriteria, PAPER_TEXT, optionOf,
  TRAVEL_BANDS, TRAVEL_CLASS, FOLDING_LINES,
} from './grading.js';

export const APP_VERSION = '1.7.0-beta.1';

const $app = document.getElementById('app');
const DEFAULTS_KEY = IS_BETA ? 'ftr-beta.defaults' : 'ftr.defaults';
if (IS_BETA) document.documentElement.classList.add('beta');

let current = null; // report being edited
let saveTimer = null;

// The PDF is rebuilt in the background after each save, so "Share PDF" can open the share sheet
// straight away (phones only allow sharing right after a tap).
let pdfCache = null; // { key, blob }
let pdfTimer = null;
const pdfKey = (r) => r.id + '|' + r.updatedAt;
function schedulePdf(delay = 1200) {
  clearTimeout(pdfTimer);
  pdfTimer = setTimeout(async () => {
    const r = current;
    if (!r) return;
    const key = pdfKey(r);
    if (pdfCache && pdfCache.key === key) return;
    try {
      const bytes = await buildPdf(r);
      if (current && pdfKey(current) === key) pdfCache = { key, blob: new Blob([bytes], { type: 'application/pdf' }) };
    } catch (e) { console.warn('PDF pre-build failed', e); }
  }, delay);
}

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function getPath(obj, path) {
  return path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
}
function setPath(obj, path, value) {
  const keys = path.split('.');
  let o = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    if (o[keys[i]] == null || typeof o[keys[i]] !== 'object') o[keys[i]] = {};
    o = o[keys[i]];
  }
  o[keys[keys.length - 1]] = value;
}

function loadDefaults() {
  try { return JSON.parse(localStorage.getItem(DEFAULTS_KEY)) || {}; } catch { return {}; }
}
function rememberDefaults(r) {
  const d = loadDefaults();
  if (r.header.pilot) d.pilot = r.header.pilot;
  if (r.header.place) d.place = r.header.place;
  if (r.footer.inspectorName) d.inspectorName = r.footer.inspectorName;
  localStorage.setItem(DEFAULTS_KEY, JSON.stringify(d));
}

function formatDate(iso) {
  if (!iso) return '';
  const [y, m, d] = String(iso).split('-');
  return d && m && y ? `${d}/${m}/${y}` : iso;
}

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.classList.add('show'), 10);
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 2200);
}

async function shareOrDownload(blob, filename, { preferShare = true } = {}) {
  const file = new File([blob], filename, { type: blob.type });
  if (preferShare && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if (e && e.name === 'AbortError') return; // user closed the share sheet
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

// ---------- saving ----------
function scheduleSave() {
  setSaveState('saving');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 350);
}
async function flushSave() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (!current) return;
  current.updatedAt = new Date().toISOString();
  try {
    await db.put(current);
    rememberDefaults(current);
    setSaveState('saved');
    schedulePdf();
  } catch (e) {
    setSaveState('error');
    console.error(e);
  }
}
function setSaveState(s) {
  const el = document.getElementById('save-state');
  if (!el) return;
  el.dataset.state = s;
  el.textContent = s === 'saving' ? 'Saving…' : s === 'error' ? 'Not saved!' : 'Saved';
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && saveTimer) flushSave(); });
window.addEventListener('pagehide', () => { if (saveTimer) flushSave(); });

// ---------- routing ----------
async function route() {
  if (saveTimer) await flushSave();
  if (location.hash === '#/rules') { current = null; renderRules(); return; }
  const m = location.hash.match(/^#\/r\/(.+)$/);
  if (m) {
    const r = await db.get(decodeURIComponent(m[1]));
    if (r) { current = normalizeReport(r); renderForm(); return; }
  }
  current = null;
  renderList();
}
window.addEventListener('hashchange', route);

// ---------- list view ----------
async function renderList() {
  const reports = (await db.all()).map(normalizeReport).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  document.title = IS_BETA ? 'Flight Test Reports β' : 'Flight Test Reports';
  $app.innerHTML = `
    <header class="topbar">
      <div class="topbar-title">Flight Test Reports${IS_BETA ? ' <span class="badge beta">BETA</span>' : ''}<small>${esc(FORM.standard)}</small></div>
      <button class="btn ghost" id="import-btn" type="button">Import</button>
      <input type="file" id="import-file" accept="application/json,.json" hidden>
    </header>
    <main class="list">
      <div class="new-row">
        <button class="btn primary big" data-new="solo" type="button">+ Solo</button>
        <button class="btn primary big tandem" data-new="tandem" type="button">+ Tandem</button>
      </div>
      ${reports.length ? '' : '<p class="empty">No reports yet. Tap “+ Solo” or “+ Tandem” to start one.</p>'}
      ${reports.map(listCard).join('')}
      <p class="fineprint">Reports are stored on this device only. Export the JSON from a report to back it up or move it to another phone.<br><a href="#/rules">EN 926-2 grading rules used by the app</a><br>App ${APP_VERSION} · solo form ${esc(FORMS.solo.revision)} · tandem form ${esc(FORMS.tandem.revision)}</p>
    </main>`;

  $app.querySelectorAll('[data-new]').forEach((b) => {
    b.onclick = async () => {
      const r = newReport(b.dataset.new, loadDefaults());
      await db.put(r);
      requestPersistence();
      location.hash = '#/r/' + encodeURIComponent(r.id);
    };
  });
  const file = $app.querySelector('#import-file');
  $app.querySelector('#import-btn').onclick = () => file.click();
  file.onchange = () => importFiles(file.files);

  $app.querySelectorAll('[data-open]').forEach((el) => {
    el.onclick = () => { location.hash = '#/r/' + encodeURIComponent(el.dataset.open); };
  });
  $app.querySelectorAll('[data-dup]').forEach((el) => {
    el.onclick = async (e) => {
      e.stopPropagation();
      const src = reports.find((r) => r.id === el.dataset.dup);
      const r = newReport(src.gliderType, loadDefaults());
      if (src.gliderType === 'tandem') {
        // Tandem: same weight, switch trimmers Close <-> Open (e.g. "Min closed" -> "Min open").
        const t = src.header.trimmers;
        r.header = { ...src.header, date: r.header.date, trimmers: t === 'close' ? 'open' : t === 'open' ? 'close' : '' };
      } else {
        // Solo: switch Min <-> Max, weight to be entered.
        r.header = { ...src.header, date: r.header.date, totalWeight: '',
          weightConfig: src.header.weightConfig === 'min' ? 'max' : src.header.weightConfig === 'max' ? 'min' : '' };
      }
      r.footer.inspectorName = src.footer.inspectorName || r.footer.inspectorName;
      await db.put(r);
      location.hash = '#/r/' + encodeURIComponent(r.id);
    };
  });
  $app.querySelectorAll('[data-del]').forEach((el) => {
    el.onclick = async (e) => {
      e.stopPropagation();
      const src = reports.find((r) => r.id === el.dataset.del);
      if (!confirm(`Delete the report “${reportTitle(src)}”${src.header.totalWeight ? ' (' + src.header.totalWeight + ' kg)' : ''}?\nThis cannot be undone.`)) return;
      await db.delete(src.id);
      renderList();
    };
  });
}

function listCard(r) {
  const h = r.header;
  const p = progress(r);
  const fr = finalResult(r);
  const tandem = r.gliderType === 'tandem';
  const meta = [
    h.totalWeight && h.totalWeight + ' kg',
    weightLabel(h.weightConfig),
    tandem && h.trimmers && 'trimmers ' + trimmerLabel(h.trimmers).toLowerCase(),
    formatDate(h.date),
    h.place,
    h.pilot,
  ].filter(Boolean).join(' · ');
  return `
    <article class="card report-card" data-open="${esc(r.id)}">
      <div class="rc-main">
        <div class="rc-title">${tandem ? '<span class="badge tandem">Tandem</span> ' : ''}${esc(reportTitle(r))}</div>
        <div class="rc-meta">${esc(meta) || '&nbsp;'}</div>
        <div class="progress"><span style="width:${(p.done / p.total) * 100}%"></span></div>
        <div class="rc-meta">${p.done}/${p.total} tests filled</div>
      </div>
      <div class="rc-side">
        <div class="grade grade-${esc(fr || 'none')}">${esc(fr || '–')}</div>
      </div>
      <div class="rc-actions">
        <button class="btn small" type="button" data-dup="${esc(r.id)}">New sheet, same glider</button>
        <button class="btn small danger" type="button" data-del="${esc(r.id)}">Delete</button>
      </div>
    </article>`;
}

async function importFiles(files) {
  let count = 0;
  for (const f of files) {
    try {
      const data = JSON.parse(await f.text());
      const list = Array.isArray(data) ? data : Array.isArray(data.reports) ? data.reports : [data];
      for (const raw of list) {
        if (!raw || typeof raw !== 'object' || !raw.header || !raw.tests) throw new Error('not a flight test report');
        if (raw.schemaVersion > SCHEMA_VERSION) throw new Error('made by a newer version of the app — update first');
        const r = normalizeReport(raw);
        delete r.exportedAt; delete r.app; delete r.classification;
        if (!r.id) r.id = newReport().id;
        const existing = await db.get(r.id);
        if (existing && !confirm(`“${reportTitle(r)}” already exists on this device.\nOK = replace it, Cancel = keep both.`)) {
          r.id = newReport().id;
        }
        await db.put(r);
        count++;
      }
    } catch (e) {
      alert(`Could not import ${f.name}: ${e.message}`);
    }
  }
  if (count) toast(`${count} report${count > 1 ? 's' : ''} imported`);
  renderList();
}

// ---------- grading rules view (to check the app's tables against the standard) ----------
function renderRules() {
  document.title = 'EN 926-2 grading rules';
  const tandemIds = new Set(FORMS.tandem.tests.map((t) => t.id));
  const opt = (o, axis) => `<li>${esc(o.l)}${axis ? '' : ' ' + gradeBadge(o.g)}</li>`;
  const matrix = (par, params) => {
    const rows = params.find((x) => x.id === par.rows);
    const cols = params.find((x) => x.id === par.cols);
    return `<div class="ref-table"><table class="rules-matrix"><thead><tr><th>${esc(rows.label)} ↓ / ${esc(cols.label)} →</th>${cols.options.map((o) => `<th>${esc(o.l)}</th>`).join('')}</tr></thead>
      <tbody>${rows.options.map((r) => `<tr><th>${esc(r.l)}</th>${cols.options.map((c) => `<td>${gradeBadge(par.table[r.v][c.v])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  };
  const travel = () => `<div class="ref-table"><table class="rules-matrix"><thead><tr><th>Travel (cm) by weight in flight</th><th>Increasing</th><th>≈ Constant</th><th>Decreasing</th></tr></thead><tbody>
    ${[0, 1, 2, 3].map((i) => `<tr><th>${TRAVEL_BANDS.map((b) => {
      const [hi, mid, lo] = b.limits;
      return `${b.label}: ${['> ' + hi, mid + '–' + hi, lo + '–' + mid, '< ' + lo][i]}`;
    }).join('<br>')}</th>${['increasing', 'constant', 'decreasing'].map((k) => `<td>${gradeBadge(TRAVEL_CLASS[k][i])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const CALC_TEXT = {
    trim_gt30: 'From the trim speed typed on the row: more than 30 km/h = Yes.',
    range_gt10: 'From the speeds typed on the row: trim − min more than 10 km/h = Yes.',
  };
  const seen = new Set();
  const cards = FORMS.solo.tests.map((t) => {
    const def = EN_TESTS[t.id];
    if (!def) return '';
    const params = def.params;
    const same = seen.has(params);
    seen.add(params);
    const body = same ? '<p class="hint">Same table as the row above.</p>' : params.map((par) => {
      let inner;
      if (par.calc === 'matrix') inner = matrix(par, params);
      else if (par.calc === 'travel') inner = travel();
      else if (par.calc) inner = `<p class="hint">${esc(CALC_TEXT[par.calc] || '')}</p><ul class="rules-opts">${par.options.map((o) => opt(o)).join('')}</ul>`;
      else inner = `<ul class="rules-opts">${par.options.map((o) => opt(o, par.axis)).join('')}</ul>${par.fallback === 'min_speed' ? '<p class="hint">From the min speed typed on the row; tap only when no speed is typed.</p>' : ''}${par.default ? `<p class="hint">Default: ${esc(optionOf(par, par.default).l)}.</p>` : ''}`;
      const tag = par.from ? ' <span class="badge">paper circle</span>' : par.axis ? ' <span class="badge">see table</span>' : '';
      return `<div class="rules-param"><div class="en-label">${esc(par.label)}${tag}</div>${inner}</div>`;
    }).join('') + (PAPER_TEXT[t.id] ? `<div class="rules-param"><div class="en-label">PDF circles</div><ul class="rules-opts">${PAPER_TEXT[t.id].map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '');
    return `<section class="card rules-test">
      <div class="row-head"><span class="no">${esc(t.no)}</span><span class="row-label">${esc(t.label)}${t.sub ? ` <small>${esc(t.sub)}</small>` : ''}</span>
        ${tandemIds.has(t.id) ? '' : '<span class="badge">solo only</span>'}</div>
      <p class="hint">EN 926-2 § ${esc(def.section)} · id <code>${esc(t.id)}</code></p>${body}</section>`;
  }).join('');
  $app.innerHTML = `
    <header class="topbar">
      <button class="btn ghost back" type="button" id="back-btn">‹ Reports</button>
      <div class="topbar-title">Grading rules<small>${esc(EN_STANDARD)} · tables v${GRADING_VERSION}</small></div>
    </header>
    <main class="form rules">
      <p class="hint">For each test, the app asks these measured parameters. The row's result is the <b>worst</b> letter of the answers, unless you tap another letter by hand. Please check each table against the standard.</p>
      ${cards}
      <section class="card rules-test"><div class="row-head"><span class="no">24</span><span class="row-label">Folding lines</span></div>
        <p class="hint">EN 926-2 § 5.5.18.24 · footer of the form</p>
        <div class="rules-param"><div class="en-label">Folding lines used</div><ul class="rules-opts"><li>No ${gradeBadge(FOLDING_LINES.no)}</li><li>Yes ${gradeBadge(FOLDING_LINES.yes)}</li></ul>
        <p class="hint">Counted in the suggested final result.</p></div></section>
    </main>`;
  $app.querySelector('#back-btn').onclick = () => { location.hash = '#/'; };
  window.scrollTo(0, 0);
}

// ---------- form view ----------
function seg(path, options, value, cls = '') {
  return `<div class="seg ${cls}">${options.map((o) => {
    const v = typeof o === 'string' ? o : o.v;
    const l = typeof o === 'string' ? o : o.l;
    const img = typeof o === 'object' && o.img ? `<img src="${esc(o.img)}" alt="" draggable="false">` : '';
    return `<button type="button" class="${value === v ? 'on' : ''}${img ? ' has-img' : ''}" data-set="${path}" data-val="${esc(v)}">${img}${esc(l)}</button>`;
  }).join('')}</div>`;
}

function renderForm() {
  const r = current;
  const h = r.header;
  const f = r.footer;
  const form = getForm(r);
  document.title = reportTitle(r);

  $app.innerHTML = `
    <header class="topbar ${form.id}">
      <button class="btn ghost back" type="button" id="back-btn" aria-label="Back to reports">‹ Reports</button>
      <div class="topbar-title" id="form-title">${esc(reportTitle(r))}<small>${form.id === 'tandem' ? 'Tandem · ' : ''}<span id="progress-text"></span> · <span id="save-state" data-state="saved">Saved</span></small></div>
      <button class="btn ghost" type="button" id="to-export">Export</button>
    </header>
    <main class="form">
      <section class="card">
        <h2>${form.id === 'tandem' ? '<span class="badge tandem">Tandem</span> ' : ''}Glider &amp; flight</h2>
        <div class="grid">
          ${form.headerFields.map((fd) => headerFieldHtml(fd, h)).join('')}
        </div>
      </section>

      <h2 class="section-title">Tests <span class="legend">* executed twice${form.tests.some((t) => t.at170) ? ' · 170 kg = test at 170 kg' : ''}</span></h2>
      ${form.tests.map(rowHtml).join('')}

      <section class="card">
        <h2>Comments &amp; result</h2>
        <label class="field wide"><span>Comments of test pilot</span>
          <textarea rows="3" data-path="footer.comments">${esc(f.comments)}</textarea></label>
        <div class="grid">
          <div class="field"><span>Folding line used <button type="button" class="ref-info" data-ref-section="24" aria-label="EN 926-2: folding lines">ⓘ</button></span>${seg('footer.foldingLine', [{ v: 'yes', l: 'Yes' }, { v: 'no', l: 'No' }], f.foldingLine)}</div>
          <div class="field"><span>Cross line used</span>${seg('footer.crossLine', [{ v: 'yes', l: 'Yes' }, { v: 'no', l: 'No' }], f.crossLine)}</div>
          ${form.speedSystem ? `<div class="field wide"><span>Speed system configuration in flight</span>${seg('footer.speedSystem', SPEED_SYSTEM, f.speedSystem)}</div>` : ''}
          <div class="field wide"><span>Result of manufacturer requirements</span>${seg('footer.manufacturerReq', [{ v: 'P', l: 'P – Passed' }, { v: 'F', l: 'F – Failed' }], f.manufacturerReq)}</div>
          <div class="field wide"><span>Test final result <em id="suggested"></em></span>${seg('footer.finalResult', GRADE_ORDER, f.finalResult, 'grades')}</div>
          <label class="field wide"><span>Inspector name</span>
            <input type="text" data-path="footer.inspectorName" value="${esc(f.inspectorName)}" autocomplete="name"></label>
          <div class="field wide"><span>Inspector signature</span>
            <button type="button" class="sig-preview" id="sign-btn">${f.signature ? `<img src="${f.signature}" alt="Signature">` : 'Tap to sign'}</button></div>
        </div>
      </section>

      <section class="card" id="export">
        <h2>Export</h2>
        <p class="hint">PDF: same layout as the paper sheet, to send to the office. JSON: the data file (backup, other phone, later P-test import).</p>
        <div class="btn-row">
          <button type="button" class="btn primary" data-export="pdf-preview">Preview PDF</button>
        </div>
        <div class="btn-row">
          <button type="button" class="btn" data-export="pdf-share">Share PDF</button>
          <button type="button" class="btn" data-export="pdf-download">Download PDF</button>
        </div>
        <div class="btn-row">
          <button type="button" class="btn" data-export="json-share">Share JSON</button>
          <button type="button" class="btn" data-export="json-download">Download JSON</button>
        </div>
      </section>
      <p class="fineprint">${esc(form.name)} form ${esc(form.revision)} · App ${APP_VERSION}</p>
    </main>`;

  updateSummary();
  $app.querySelector('#back-btn').onclick = () => { location.hash = '#/'; };
  $app.querySelector('#to-export').onclick = () => document.getElementById('export').scrollIntoView({ behavior: 'smooth' });
  window.scrollTo(0, 0);
  $app.querySelector('#sign-btn').onclick = async () => {
    const sig = await openSignaturePad(current.footer.signature);
    if (sig === null) return;
    current.footer.signature = sig;
    $app.querySelector('#sign-btn').innerHTML = sig ? `<img src="${sig}" alt="Signature">` : 'Tap to sign';
    scheduleSave();
  };
  $app.querySelectorAll('[data-export]').forEach((b) => { b.onclick = () => doExport(b.dataset.export); });
  preparePdf(r.gliderType).then(() => schedulePdf(300));
}

function headerFieldHtml(fd, h) {
  const label = `<span>${esc(fd.label)}${fd.unit ? ` (${esc(fd.unit)})` : ''}</span>`;
  const show = fd.showIf ? `data-showif="${fd.showIf.field}=${fd.showIf.value}" ${h[fd.showIf.field] === fd.showIf.value ? '' : 'hidden'}` : '';
  if (fd.type === 'seg') {
    // A value from before the field had buttons (e.g. solo trimmers as free text): kept until a button is tapped.
    const old = h[fd.id] && !fd.options.some((o) => o.v === h[fd.id])
      ? `<small class="hint old-value" data-old-for="header.${fd.id}">Old value: ${esc(h[fd.id])} (printed as is until you tap a button)</small>` : '';
    return `<div class="field ${fd.wide ? 'wide' : ''}" ${show}>${label}${seg(`header.${fd.id}`, fd.options, h[fd.id])}${old}</div>`;
  }
  return `
    <label class="field ${fd.wide ? 'wide' : ''}" ${show}>${label}
      <input type="${fd.type || 'text'}" ${fd.inputmode ? `inputmode="${fd.inputmode}"` : ''} data-path="header.${fd.id}" value="${esc(h[fd.id])}" autocomplete="off">
    </label>`;
}

// Show/hide header fields that depend on another field (e.g. spreader length only for rigid spreaders).
function refreshConditional() {
  document.querySelectorAll('[data-showif]').forEach((el) => {
    const [field, value] = el.dataset.showif.split('=');
    el.hidden = current.header[field] !== value;
  });
}

function rowHtml(t) {
  const d = current.tests[t.id];
  const p = `tests.${t.id}`;
  const fields = (t.fields || []).map((fd) => `
    <label class="mini"><span>${esc(fd.label)}${fd.unit ? ` (${esc(fd.unit)})` : ''}</span>
      <input type="text" inputmode="decimal" data-path="${p}.values.${fd.id}" value="${esc(d.values[fd.id])}"></label>`).join('');
  // Paper circles that follow the EN 926-2 answers are shown read-only in the EN block (PDF line).
  const derived = paperGroups(t.id);
  const groups = (t.groups || []).filter((g) => !derived.has(g.id)).map((g) => `
    <div class="chips">${g.options.map((o) => {
      const val = d.criteria[g.id];
      const on = Array.isArray(val) ? val.includes(o.v) : val === o.v;
      return g.type === 'multi'
        ? `<button type="button" class="chip ${on ? 'on' : ''}" data-multi="${p}.criteria.${g.id}" data-val="${esc(o.v)}">${esc(o.l)}</button>`
        : `<button type="button" class="chip ${on ? 'on' : ''}" data-set="${p}.criteria.${g.id}" data-val="${esc(o.v)}">${esc(o.l)}</button>`;
    }).join('')}</div>`).join('');

  const auto = autoResult(t.id, d, current.header);
  const results = RESULTS.map((res) => `<button type="button" class="res res-${res} ${d.result === res ? 'on' : ''} ${resAutoMark(d, auto, res) ? 'auto' : ''}" data-set="${p}.result" data-val="${res}">${resultLabel(res)}</button>`).join('');
  const en = enParams(t.id).length ? `<div class="en" data-en-block="${t.id}">${enBlockInner(t, d)}</div>` : '';

  return `
    <section class="card row ${isRowDone(t, d) ? 'done' : ''} ${d.result === 'NA' ? 'is-na' : ''}" data-test="${t.id}">
      <div class="row-head">
        <span class="no">${esc(t.no)}</span>
        <span class="row-label">${esc(t.label)}${t.sub ? ` <small>${esc(t.sub)}</small>` : ''}</span>
        ${t.at170 ? '<span class="badge kg170" title="Test at 170 kg">170 kg</span>' : ''}
        ${t.twice ? '<span class="twice" title="Executed twice">*</span>' : ''}
        <button type="button" class="ref-btn" data-ref-section="${esc(t.no)}" ${t.refSub !== undefined ? `data-ref-sub="${t.refSub}"` : ''} aria-label="EN 926-2 description of test ${esc(t.no)}">EN 926-2</button>
      </div>
      ${fields ? `<div class="fields">${fields}</div>` : ''}
      ${groups}
      ${en}
      <div class="row-foot">
        <div class="results">${results}</div>
        <div class="auto-line">${autoLineHtml(d, auto)}</div>
        ${flightHtml(p, d.flight)}
      </div>
      ${t.other
        ? `<label class="field wide"><span>If yes, describe</span><textarea rows="2" data-path="${p}.note">${esc(d.note)}</textarea></label>`
        : `<details class="note" ${d.note ? 'open' : ''}><summary>Note</summary><textarea rows="2" data-path="${p}.note" placeholder="Optional remark for this test">${esc(d.note)}</textarea></details>`}
    </section>`;
}

// ---------- EN 926-2 classification of a row (js/grading.js) ----------
const gradeBadge = (g) => (g ? `<b class="gl g-${esc(g)}">${esc(g)}</b>` : '');
// The dashed hint on a result button: the EN 926-2 letter, when the result was set by hand to another one.
const resAutoMark = (d, auto, res) => d.resultManual && !!auto && res === auto && d.result !== auto;

function enBlockInner(t, d) {
  const ev = evaluate(t.id, d, current.header);
  const answered = ev.filter((r) => r.grade).length;
  const p = `tests.${t.id}`;
  const lines = enParams(t.id).map((par, i) => {
    const r = ev[i];
    if (par.calc) {
      return `<div class="en-param calc"><span class="en-label">${esc(par.label)}</span>
        <span class="en-val">${r.grade ? `${esc(r.valueLabel)} ${gradeBadge(r.grade)}` : `<em>${esc(r.note || '–')}</em>`}</span></div>`;
    }
    const chips = par.options.map((o) => {
      const on = r.value === o.v;
      // Worked out from a typed value (§ 3 min speed): shown, not tappable.
      const attr = r.note ? 'disabled' : par.from ? `data-set="${p}.criteria.${par.from}"` : `data-en="${p}.en.${par.id}"`;
      const computed = r.note ? ' computed' : '';
      return `<button type="button" class="chip en-opt ${on ? 'on' : ''}${computed}" ${attr} data-val="${esc(o.v)}">${esc(o.l)}${par.axis ? '' : ' ' + gradeBadge(o.g)}</button>`;
    }).join('');
    return `<div class="en-param"><span class="en-label">${esc(par.label)}${r.note ? ` <em>(${esc(r.note)})</em>` : ''}</span><div class="chips">${chips}</div></div>`;
  }).join('');
  return `<div class="en-head"><span>EN 926-2 · ${answered}/${ev.filter((r) => r.kind !== 'axis').length}</span>
      <button type="button" class="btn small" data-rest-a="${t.id}" title="Answer every open question with its A option">Rest = A</button></div>${lines}${pdfLineHtml(t, d)}`;
}

// What the PDF will circle for this row (paper groups that follow the answers).
function pdfLineHtml(t, d) {
  const derived = paperGroups(t.id);
  const gs = (t.groups || []).filter((g) => derived.has(g.id));
  if (!gs.length) return '';
  const crit = d.criteria || {};
  const parts = gs.map((g) => {
    const val = crit[g.id];
    return g.options.filter((o) => (Array.isArray(val) ? val.includes(o.v) : val === o.v)).map((o) => o.l).join(' | ');
  }).filter(Boolean);
  return `<div class="pdf-line">PDF: ${parts.length ? `<b>${esc(parts.join(' · '))}</b>` : '<em>nothing circled</em>'}</div>`;
}

function autoLineHtml(d, auto) {
  if (d.resultManual) {
    return d.result && auto && auto !== d.result
      ? `Set by hand · EN 926-2 answers give <b>${esc(auto)}</b> (tap ${esc(resultLabel(d.result))} again to use it)`
      : (d.result ? `Set by hand${auto ? ` · same as the EN 926-2 answers` : ''} (tap ${esc(resultLabel(d.result))} again for automatic)` : '');
  }
  return auto ? `Automatic: worst EN 926-2 answer` : '';
}

// After any change in a row: recompute the automatic result and redraw the parts that depend on it.
function refreshRow(id) {
  const t = getForm(current).tests.find((x) => x.id === id);
  if (!t) return;
  const d = current.tests[id];
  d.criteria = paperCriteria(id, d, current.header);
  const auto = autoResult(id, d, current.header);
  if (!d.resultManual) d.result = auto;
  const row = $app.querySelector(`[data-test="${id}"]`);
  if (!row) return;
  row.querySelectorAll(`[data-set="tests.${id}.result"]`).forEach((b) => {
    b.classList.toggle('on', b.dataset.val === d.result);
    b.classList.toggle('auto', resAutoMark(d, auto, b.dataset.val));
  });
  const blk = row.querySelector('.en');
  if (blk) blk.innerHTML = enBlockInner(t, d);
  const line = row.querySelector('.auto-line');
  if (line) line.innerHTML = autoLineHtml(d, auto);
  const done = isRowDone(t, d);
  row.classList.toggle('done', done);
  row.classList.toggle('is-na', d.result === 'NA');
  if (done) row.classList.remove('missing');
}
const rowIdOf = (path) => (path && path.startsWith('tests.') ? path.split('.')[1] : null);

// Flight n°: tap one or more of 1..10. Old free-text values that aren't 1..10 show as extra
// chips (tap to remove).
function flightHtml(p, value) {
  const { nums, extra } = parseFlights(value);
  const btn = (v, on, cls = '') => `<button type="button" class="fl ${cls} ${on ? 'on' : ''}" data-flight="${p}.flight" data-val="${esc(v)}" aria-pressed="${on}">${esc(v)}</button>`;
  return `
        <div class="flight" role="group" aria-label="Flight n°"><span>Flight n°</span>
          <span class="fl-na">N/A <small>(printed on the PDF for an N/A result)</small></span>
          <div class="fl-grid">${FLIGHT_NUMBERS.map((n) => btn(n, nums.has(n))).join('')}</div>
          ${extra.length ? `<div class="fl-extra">${extra.map((v) => btn(v, true, 'extra')).join('')}</div>` : ''}
        </div>`;
}

function updateSummary() {
  if (!current) return;
  const p = progress(current);
  const pt = document.getElementById('progress-text');
  if (pt) pt.textContent = `${p.done}/${p.total} done`;
  const sug = suggestedFinalResult(current);
  const se = document.getElementById('suggested');
  if (se) se.textContent = current.footer.finalResult
    ? (sug && sug !== current.footer.finalResult ? `(set manually; worst test grade is ${sug})` : '(set manually)')
    : (sug ? `(automatic: ${sug} = worst test grade${FOLDING_LINES[current.footer.foldingLine] === sug && sug !== 'A' ? ' / folding lines used' : ''})` : '(automatic from the test grades)');
  // show the automatic grade as a hint on the segmented control
  document.querySelectorAll('[data-set="footer.finalResult"]').forEach((b) => {
    b.classList.toggle('auto', !current.footer.finalResult && b.dataset.val === sug);
  });
  const title = document.getElementById('form-title');
  if (title && title.firstChild) title.firstChild.textContent = reportTitle(current);
}

// Text inputs
$app.addEventListener('input', (e) => {
  const path = e.target.dataset && e.target.dataset.path;
  if (!path || !current) return;
  setPath(current, path, e.target.value);
  if (path.includes('.values.')) { refreshRow(rowIdOf(path)); updateSummary(); }
  if (path === 'header.totalWeight') refreshRow('t04_control_movement'); // § 4 depends on the weight
  if (path.startsWith('header.')) updateSummary();
  scheduleSave();
});

// Toggle buttons (results, single chips, segmented) and multi chips
$app.addEventListener('click', (e) => {
  if (!current) return;
  const btn = e.target.closest('button');
  if (!btn) return;
  if (btn.dataset.refSection) { // EN 926-2 reference for this test
    e.preventDefault();
    openReference(btn.dataset.refSection, btn.dataset.refSub !== undefined ? Number(btn.dataset.refSub) : null);
    return;
  }
  let path = null;
  const result = btn.dataset.set && btn.dataset.set.match(/^tests\.(.+)\.result$/);
  if (result) {
    // Result letter: a tap sets it by hand; tapping the hand-set letter again goes back to automatic.
    path = btn.dataset.set;
    const d = current.tests[result[1]];
    if (d.resultManual && d.result === btn.dataset.val) d.resultManual = false;
    else { d.resultManual = true; d.result = btn.dataset.val; }
  } else if (btn.dataset.restA) {
    const id = btn.dataset.restA;
    path = `tests.${id}`;
    const d = current.tests[id];
    const add = restA(id, d);
    d.en = { ...d.en, ...add.en };
    d.criteria = { ...d.criteria, ...add.criteria };
  } else if (btn.dataset.en) {
    path = btn.dataset.en;
    const val = getPath(current, path) === btn.dataset.val ? '' : btn.dataset.val;
    const d = current.tests[rowIdOf(path)];
    const key = path.split('.').pop();
    d.en = { ...d.en };
    if (val) d.en[key] = val; else delete d.en[key];
  } else if (btn.dataset.set) {
    path = btn.dataset.set;
    const val = getPath(current, path) === btn.dataset.val ? '' : btn.dataset.val;
    setPath(current, path, val);
    document.querySelectorAll(`[data-set="${path}"]`).forEach((b) => b.classList.toggle('on', b.dataset.val === val));
    if (path.startsWith('header.')) { refreshConditional(); document.querySelector(`[data-old-for="${path}"]`)?.remove(); }
  } else if (btn.dataset.multi) {
    path = btn.dataset.multi;
    let arr = getPath(current, path);
    arr = Array.isArray(arr) ? [...arr] : [];
    const i = arr.indexOf(btn.dataset.val);
    if (i >= 0) arr.splice(i, 1); else arr.push(btn.dataset.val);
    setPath(current, path, arr);
    btn.classList.toggle('on', i < 0);
  } else if (btn.dataset.flight) {
    path = btn.dataset.flight;
    const val = toggleFlight(getPath(current, path), btn.dataset.val);
    setPath(current, path, val);
    const on = btn.classList.toggle('on');
    btn.setAttribute('aria-pressed', on);
    if (!on && btn.classList.contains('extra')) btn.remove();
  } else {
    return;
  }
  if (rowIdOf(path)) refreshRow(rowIdOf(path));
  updateSummary();
  scheduleSave();
});

// "Anti-forgetting": the PDF is shared or downloaded only when nothing is missing (missingItems in
// form-definition.js). Otherwise list what is missing; "Go to" closes the list (and the preview,
// via beforeGo) and shows the first missing row; every missing row is outlined until it is done.
function readyToSend(beforeGo) {
  const items = missingItems(current);
  if (!items.length) return true;
  const overlay = document.createElement('div');
  overlay.className = 'sig-overlay miss-overlay';
  overlay.innerHTML = `
    <div class="sig-box" role="alertdialog" aria-labelledby="miss-title">
      <div class="sig-title" id="miss-title">Not ready to send</div>
      <p class="hint">Fill these in before sharing or downloading the PDF (N/A needs no flight n°):</p>
      <ul class="miss-list">${items.map((m) => `<li><b>${esc(m.no)}</b> ${esc(m.label)}: <span>${esc(m.text)}</span></li>`).join('')}</ul>
      <div class="sig-actions">
        <button type="button" class="btn" data-a="close">Close</button>
        <button type="button" class="btn primary" data-a="go">Go to row ${esc(items[0].no)}</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);
  const close = () => { overlay.remove(); window.removeEventListener('hashchange', close); };
  window.addEventListener('hashchange', close);
  overlay.addEventListener('click', (e) => {
    const a = e.target.closest('button')?.dataset.a;
    if (a === 'close') close();
    if (a === 'go') {
      close();
      if (beforeGo) beforeGo();
      for (const m of items) $app.querySelector(`[data-test="${m.testId}"]`)?.classList.add('missing');
      setTimeout(() => $app.querySelector(`[data-test="${items[0].testId}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    }
  });
  return false;
}

async function doExport(kind) {
  if (saveTimer) await flushSave();
  if ((kind === 'pdf-share' || kind === 'pdf-download') && !readyToSend()) return;
  const base = fileBaseName(current);
  try {
    if (kind.startsWith('pdf')) {
      const key = pdfKey(current);
      const blob = pdfCache && pdfCache.key === key ? pdfCache.blob : new Blob([await buildPdf(current)], { type: 'application/pdf' });
      pdfCache = { key, blob };
      if (kind === 'pdf-preview') {
        const missing = missingItems(current).length;
        let pv = null;
        const send = (preferShare) => {
          if (!readyToSend(() => pv && pv.close())) return;
          shareOrDownload(blob, base + '.pdf', { preferShare }).catch((e) => alert('Export failed: ' + e.message));
        };
        pv = openPdfPreview(blob, base + '.pdf', {
          onShare: () => send(true), onDownload: () => send(false),
          warning: missing ? `${missing} item${missing > 1 ? 's' : ''} missing: Share and Download are blocked` : '',
        });
        return;
      }
      await shareOrDownload(blob, base + '.pdf', { preferShare: kind === 'pdf-share' });
    } else {
      const data = { ...current, exportedAt: new Date().toISOString(), app: { name: 'flight-test-report', version: APP_VERSION },
        classification: { standard: EN_STANDARD, gradingVersion: GRADING_VERSION } };
      // Per test: every EN 926-2 answer (also the ones taken from the paper circles or computed),
      // the class of each answer and the automatic result. Derived: ignored when imported again.
      data.tests = Object.fromEntries(Object.entries(current.tests).map(([id, d]) => {
        const x = enExport(id, d, current.header);
        return [id, { ...d, en: { ...d.en, ...x.answers }, enGrades: x.grades, autoResult: x.auto }];
      }));
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      await shareOrDownload(blob, base + '.json', { preferShare: kind === 'json-share' });
    }
  } catch (e) {
    console.error(e);
    alert('Export failed: ' + e.message);
  }
}

// ---------- service worker (offline + updates) ----------
let updating = false;
if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('./sw.js');
      const offerUpdate = (worker) => {
        if (document.querySelector('.update-bar')) return;
        const bar = document.createElement('div');
        bar.className = 'update-bar';
        bar.innerHTML = 'A new version is available. <button type="button" class="btn small primary">Update</button>';
        bar.querySelector('button').onclick = async () => {
          if (saveTimer) await flushSave();
          updating = true;
          worker.postMessage('SKIP_WAITING');
        };
        document.body.appendChild(bar);
      };
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
      // Phones often resume the app from memory without reloading it: look for a new version
      // each time the app comes back to the foreground (at most every 10 minutes).
      let lastCheck = Date.now();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine && Date.now() - lastCheck > 10 * 60 * 1000) {
          lastCheck = Date.now();
          reg.update().catch(() => {});
        }
      });
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(w);
        });
      });
      // Reload only when the user asked for the update (not when the first install takes control).
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!updating) return;
        updating = false;
        location.reload();
      });
    } catch (e) {
      console.warn('Service worker not registered', e);
    }
  });
}

route();

// Download / refresh the EN 926-2 reference in the background (kept on the phone for offline use).
const refreshRef = () => refreshReference().catch(() => {});
refreshRef();
window.addEventListener('online', refreshRef);
