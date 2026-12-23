import {
  FORM, FORMS, getForm, RESULTS, GRADE_ORDER, SPEED_SYSTEM, SCHEMA_VERSION,
  newReport, normalizeReport, progress, suggestedFinalResult, finalResult, reportTitle,
  fileBaseName, resultLabel, isRowDone, weightLabel, trimmerLabel,
  FLIGHT_NUMBERS, parseFlights, toggleFlight,
} from './form-definition.js';
import { db, requestPersistence } from './db.js';
import { buildPdf, preparePdf } from './pdf.js';
import { openSignaturePad } from './signature.js';
import { openReference, refreshReference } from './reference.js';

export const APP_VERSION = '1.5.0';

const $app = document.getElementById('app');
const DEFAULTS_KEY = 'ftr.defaults';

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
  document.title = 'Flight Test Reports';
  $app.innerHTML = `
    <header class="topbar">
      <div class="topbar-title">Flight Test Reports<small>${esc(FORM.standard)}</small></div>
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
      <p class="fineprint">Reports are stored on this device only. Export the JSON from a report to back it up or move it to another phone.<br>App ${APP_VERSION} · solo form ${esc(FORMS.solo.revision)} · tandem form ${esc(FORMS.tandem.revision)}</p>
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
        delete r.exportedAt; delete r.app;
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
          <button type="button" class="btn primary" data-export="pdf-share">Share PDF</button>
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
    return `<div class="field ${fd.wide ? 'wide' : ''}" ${show}>${label}${seg(`header.${fd.id}`, fd.options, h[fd.id])}</div>`;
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
  const groups = (t.groups || []).map((g) => `
    <div class="chips">${g.options.map((o) => {
      const val = d.criteria[g.id];
      const on = Array.isArray(val) ? val.includes(o.v) : val === o.v;
      return g.type === 'multi'
        ? `<button type="button" class="chip ${on ? 'on' : ''}" data-multi="${p}.criteria.${g.id}" data-val="${esc(o.v)}">${esc(o.l)}</button>`
        : `<button type="button" class="chip ${on ? 'on' : ''}" data-set="${p}.criteria.${g.id}" data-val="${esc(o.v)}">${esc(o.l)}</button>`;
    }).join('')}</div>`).join('');

  const results = RESULTS.map((res) => `<button type="button" class="res res-${res} ${d.result === res ? 'on' : ''}" data-set="${p}.result" data-val="${res}">${resultLabel(res)}</button>`).join('');

  return `
    <section class="card row ${isRowDone(t, d) ? 'done' : ''}" data-test="${t.id}">
      <div class="row-head">
        <span class="no">${esc(t.no)}</span>
        <span class="row-label">${esc(t.label)}${t.sub ? ` <small>${esc(t.sub)}</small>` : ''}</span>
        ${t.at170 ? '<span class="badge kg170" title="Test at 170 kg">170 kg</span>' : ''}
        ${t.twice ? '<span class="twice" title="Executed twice">*</span>' : ''}
        <button type="button" class="ref-btn" data-ref-section="${esc(t.no)}" ${t.refSub !== undefined ? `data-ref-sub="${t.refSub}"` : ''} aria-label="EN 926-2 description of test ${esc(t.no)}">EN 926-2</button>
      </div>
      ${fields ? `<div class="fields">${fields}</div>` : ''}
      ${groups}
      <div class="row-foot">
        <div class="results">${results}</div>
        ${flightHtml(p, d.flight)}
      </div>
      ${t.other
        ? `<label class="field wide"><span>If yes, describe</span><textarea rows="2" data-path="${p}.note">${esc(d.note)}</textarea></label>`
        : `<details class="note" ${d.note ? 'open' : ''}><summary>Note</summary><textarea rows="2" data-path="${p}.note" placeholder="Optional remark for this test">${esc(d.note)}</textarea></details>`}
    </section>`;
}

// Flight n°: tap one or more of 1..10. Old free-text values that aren't 1..10 show as extra
// chips (tap to remove).
function flightHtml(p, value) {
  const { nums, extra } = parseFlights(value);
  const btn = (v, on, cls = '') => `<button type="button" class="fl ${cls} ${on ? 'on' : ''}" data-flight="${p}.flight" data-val="${esc(v)}" aria-pressed="${on}">${esc(v)}</button>`;
  return `
        <div class="flight" role="group" aria-label="Flight n°"><span>Flight n°</span>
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
    : (sug ? `(automatic: ${sug} = worst test grade)` : '(automatic from the test grades)');
  // show the automatic grade as a hint on the segmented control
  document.querySelectorAll('[data-set="footer.finalResult"]').forEach((b) => {
    b.classList.toggle('auto', !current.footer.finalResult && b.dataset.val === sug);
  });
  const title = document.getElementById('form-title');
  if (title && title.firstChild) title.firstChild.textContent = reportTitle(current);
}

function refreshRowDone(el) {
  const row = el.closest('[data-test]');
  if (!row) return;
  const t = getForm(current).tests.find((x) => x.id === row.dataset.test);
  row.classList.toggle('done', isRowDone(t, current.tests[t.id]));
}

// Text inputs
$app.addEventListener('input', (e) => {
  const path = e.target.dataset && e.target.dataset.path;
  if (!path || !current) return;
  setPath(current, path, e.target.value);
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
  if (btn.dataset.set) {
    const path = btn.dataset.set;
    const val = getPath(current, path) === btn.dataset.val ? '' : btn.dataset.val;
    setPath(current, path, val);
    document.querySelectorAll(`[data-set="${path}"]`).forEach((b) => b.classList.toggle('on', b.dataset.val === val));
    if (path.startsWith('header.')) refreshConditional();
  } else if (btn.dataset.multi) {
    const path = btn.dataset.multi;
    let arr = getPath(current, path);
    arr = Array.isArray(arr) ? [...arr] : [];
    const i = arr.indexOf(btn.dataset.val);
    if (i >= 0) arr.splice(i, 1); else arr.push(btn.dataset.val);
    setPath(current, path, arr);
    btn.classList.toggle('on', i < 0);
  } else if (btn.dataset.flight) {
    const path = btn.dataset.flight;
    const val = toggleFlight(getPath(current, path), btn.dataset.val);
    setPath(current, path, val);
    const on = btn.classList.toggle('on');
    btn.setAttribute('aria-pressed', on);
    if (!on && btn.classList.contains('extra')) btn.remove();
  } else {
    return;
  }
  refreshRowDone(btn);
  updateSummary();
  scheduleSave();
});

async function doExport(kind) {
  if (saveTimer) await flushSave();
  const base = fileBaseName(current);
  try {
    if (kind.startsWith('pdf')) {
      const key = pdfKey(current);
      const blob = pdfCache && pdfCache.key === key ? pdfCache.blob : new Blob([await buildPdf(current)], { type: 'application/pdf' });
      pdfCache = { key, blob };
      await shareOrDownload(blob, base + '.pdf', { preferShare: kind === 'pdf-share' });
    } else {
      const data = { ...current, exportedAt: new Date().toISOString(), app: { name: 'flight-test-report', version: APP_VERSION } };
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
