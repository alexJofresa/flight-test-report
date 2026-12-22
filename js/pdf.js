// Builds an A4 PDF that mirrors the paper sheet, using jsPDF (vendor/jspdf.umd.min.js, global window.jspdf).
import { FORM, getForm, SPEED_SYSTEM, resultLabel, finalResult, weightLabel } from './form-definition.js';
import { PDF_IMAGES } from './pdf-images.js';

const INK = [26, 63, 176]; // "pen" blue for everything the pilot filled in
const BLACK = [20, 20, 20];
const GREY = [120, 120, 120];
const LIGHT = [215, 215, 215];
const BRAND = [31, 111, 168];
const ACCENT = [138, 165, 22];
const STAMP_INK = [28, 28, 30];
const STAMP_ANGLE = 12; // degrees, clockwise (text runs down to the right, like a hand-pressed stamp)

const M = 12; // left margin
const R = 198; // right edge
const RES_X = 166; // result box x
const FLT_X = 182; // flight n° column x

export function buildPdf(report) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
  const h = report.header;
  const f = report.footer;
  const form = getForm(report);
  const tandem = form.id === 'tandem';

  const color = (c) => doc.setTextColor(c[0], c[1], c[2]);
  const font = (style, size) => { doc.setFont('helvetica', style); doc.setFontSize(size); };
  const text = (s, x, y, opts) => doc.text(String(s ?? ''), x, y, opts);

  // Writes a value with a dotted guide line; shrinks the font if it is too long.
  function fill(value, x, y, w, size = 10) {
    doc.setDrawColor(...GREY);
    doc.setLineDashPattern([0.3, 0.8], 0);
    doc.setLineWidth(0.2);
    doc.line(x, y + 0.8, x + w, y + 0.8);
    doc.setLineDashPattern([], 0);
    if (value === undefined || value === null || value === '') return;
    let s = size;
    font('normal', s);
    while (s > 5.5 && doc.getTextWidth(String(value)) > w - 1) { s -= 0.5; doc.setFontSize(s); }
    color(INK);
    text(value, x + 0.5, y);
    color(BLACK);
  }

  function label(s, x, y, style = 'normal', size = 9) {
    font(style, size);
    color(BLACK);
    text(s, x, y);
    return x + doc.getTextWidth(s);
  }

  function checkbox(x, y, checked, size = 3) {
    doc.setDrawColor(...BLACK);
    doc.setLineWidth(0.25);
    doc.rect(x, y - size + 0.4, size, size);
    if (checked) {
      doc.setDrawColor(...INK);
      doc.setLineWidth(0.45);
      doc.line(x + 0.5, y - size + 0.9, x + size - 0.5, y - 0.1);
      doc.line(x + size - 0.5, y - size + 0.9, x + 0.5, y - 0.1);
    }
  }

  // "Label [ ] / Label [ ]" choice list (paper checkboxes); returns the x where it ends.
  function choices(x, y, opts, value, sep = ' / ', size = 8.5) {
    opts.forEach((o, i) => {
      x = label(o.l, x, y, 'normal', size) + 1;
      checkbox(x, y, value === o.v);
      x += 3.8;
      if (i < opts.length - 1) x = label(sep, x, y, 'normal', size);
    });
    return x;
  }

  function resultBox(x, y, w, hgt, value) {
    doc.setDrawColor(...BLACK);
    doc.setLineWidth(0.35);
    doc.roundedRect(x, y, w, hgt, 1, 1);
    if (value) {
      font('bold', 10);
      color(INK);
      text(value, x + w / 2, y + hgt / 2 + 1.3, { align: 'center' });
      color(BLACK);
    }
  }

  // Draws an embedded image fitted into a w x h box (keeps aspect ratio), aligned as asked.
  function image(img, x, y, w, hgt, alignX = 'left', alignY = 'top') {
    const s = Math.min(w / img.w, hgt / img.h);
    const iw = img.w * s, ih = img.h * s;
    const ix = alignX === 'right' ? x + w - iw : alignX === 'center' ? x + (w - iw) / 2 : x;
    const iy = alignY === 'bottom' ? y + hgt - ih : alignY === 'middle' ? y + (hgt - ih) / 2 : y;
    try { doc.addImage(img.src, 'PNG', ix, iy, iw, ih, undefined, 'FAST'); } catch { /* skip a bad image */ }
    return { x: ix, y: iy, w: iw, h: ih };
  }

  // ---------- Letterhead ----------
  image(PDF_IMAGES.logoBig, R - 46, 7, 46, 18, 'right', 'top');
  font('bold', 13); color(BRAND); text(FORM.lab.name, M, 15);
  font('normal', 8); text(FORM.lab.address, M, 19.5);
  font('normal', 7.5); color(GREY); text(FORM.lab.tagline, M, 23.5);

  let x = label(form.title + ' | ', M, 32, 'bold', 14);
  font('bold', 14); color(ACCENT); text(FORM.standard, x, 32); color(BLACK);

  // ---------- Header ----------
  let y = 40;
  const glider = [h.gliderManufacturer, h.gliderModel, h.gliderSize].filter(Boolean).join(' ');
  const opt = (v) => ({ v, l: weightLabel(v) });
  if (!tandem) {
    x = label('Place:', M, y); fill(h.place, x + 1, y, 60 - x);
    x = label('Pilot:', 64, y); fill(h.pilot, x + 1, y, 120 - x);
    x = label('Total weight in flight:', 124, y); fill(h.totalWeight, x + 1, y, 170 - x);
    x = label('kg', 171, y);
    label('Min', 177, y, 'normal', 8); checkbox(183, y, h.weightConfig === 'min');
    label('Max', 188, y, 'normal', 8); checkbox(195, y, h.weightConfig === 'max');

    y = 46.5;
    x = label('Date:', M, y); fill(formatDate(h.date), x + 1, y, 60 - x);
    x = label('Glider:', 64, y); fill(glider, x + 1, y, 160 - x);
    x = label('Trimmers:', 164, y); fill(h.trimmers, x + 1, y, R - x);
  } else {
    x = label('Place:', M, y); fill(h.place, x + 1, y, 58 - x);
    x = label('Pilot:', 60, y); fill(h.pilot, x + 1, y, 106 - x);
    x = label('Total weight in flight:', 109, y); fill(h.totalWeight, x + 1, y, 151 - x);
    label('kg  /', 152, y);
    choices(161, y, [opt('min'), opt('mid'), opt('max')], h.weightConfig, '  ', 8);

    y = 46.5;
    x = label('Date:', M, y); fill(formatDate(h.date), x + 1, y, 58 - x);
    x = label('Glider:', 60, y); fill(glider, x + 1, y, 128 - x);
    x = label('Trimmers: [', 133, y);
    x = choices(x + 0.5, y, [{ v: 'close', l: 'Close' }, { v: 'open', l: 'Open' }], h.trimmers);
    label(']', x, y);
  }

  y = 53;
  x = label('Harness:', M, y); fill(h.harness, x + 1, y, 100 - x);
  x = label('Dist btwn kara:', 104, y); fill(h.distKara, x + 1, y, 140 - x); label('cm', 141, y);
  x = label('Dist btwn seat:', 152, y); fill(h.distSeat, x + 1, y, 192 - x); label('cm', 193, y);

  if (tandem) {
    y = 59.5;
    x = label('Type of spreaders:', M, y);
    choices(x + 1.5, y, [{ v: 'na', l: 'N/A' }, { v: 'soft', l: 'Soft' }, { v: 'rigid', l: 'Rigid' }], h.spreaderType);
    x = label('Length of spreaders (rigid only):', 104, y); fill(h.spreaderLength, x + 1, y, 186 - x); label('cm', 187, y);
  }

  // ---------- Table ----------
  y = tandem ? 67.5 : 61;
  label('N°', M, y, 'bold', 10);
  label('Definition', 20, y, 'bold', 10);
  label('Result', RES_X - 1, y, 'bold', 10);
  label('Flight n°', FLT_X + 1, y, 'bold', 10);

  const rowH = tandem ? 5.8 : 5.45;
  let top = y + 2;
  for (const t of form.tests) {
    const d = report.tests[t.id] || {};
    const base = top + 3.9;

    font('normal', 8); color(BLACK); text(t.no, M + 1, base);

    // Label (+ grey sub-label)
    let lx = 20;
    if (t.other) {
      font('normal', 7.5); text(t.label, lx, base); lx += doc.getTextWidth(t.label);
    } else {
      font('bold', 8.5); text(t.label, lx, base); lx += doc.getTextWidth(t.label);
      if (t.sub) { font('normal', 8); text(' ' + t.sub, lx, base); lx += doc.getTextWidth(' ' + t.sub); }
    }

    // Criteria: build a list of pieces, measure them, then draw with circles on the chosen ones.
    const pieces = criteriaPieces(t, d);
    if (pieces.length) {
      const limit = t.other ? RES_X - 3 : RES_X - 5;
      let size = 7.5;
      const GAP = 1.6; // extra space around separators so neighbouring circles don't touch
      const width = () => pieces.reduce((s, p) => { font(p.bold ? 'bold' : 'normal', size); return s + doc.getTextWidth(p.s) + (p.sep ? GAP : 0); }, 0);
      let w = width();
      let cx = Math.max(lx + 3, Math.min(98, limit - w));
      while (cx + w > limit && size > 5.5) { size -= 0.25; w = width(); cx = Math.max(lx + 3, Math.min(98, limit - w)); }
      for (const p of pieces) {
        font(p.bold ? 'bold' : 'normal', size);
        const pw = doc.getTextWidth(p.s);
        if (p.sep) cx += GAP / 2;
        color(p.ink ? INK : p.dim ? GREY : BLACK);
        text(p.s, cx, base);
        if (p.selected) {
          doc.setDrawColor(...INK);
          doc.setLineWidth(0.35);
          doc.ellipse(cx + pw / 2, base - size * 0.13, pw / 2 + 0.75, size * 0.27);
        }
        cx += pw + (p.sep ? GAP / 2 : 0);
      }
      color(BLACK);
    }

    // Result + flight
    if (t.twice) { font('normal', 9); text('*', RES_X - 3, base + 0.8); }
    resultBox(RES_X, top + 0.4, 12, rowH - 0.8, resultLabel(d.result));
    if (t.at170) {
      // light-blue "170kg" cell, as on the paper tandem sheet
      doc.setFillColor(207, 234, 252);
      doc.rect(FLT_X + 1, top + 0.5, R - FLT_X - 1, rowH - 1, 'F');
      font('normal', 6.5); doc.setTextColor(11, 92, 143); text('170kg', FLT_X + 1.6, base);
      if (d.flight) {
        let fs = 9; font('normal', fs);
        while (fs > 6 && doc.getTextWidth(d.flight) > 7) { fs -= 0.5; doc.setFontSize(fs); }
        color(INK); text(d.flight, FLT_X + 12.3, base + 0.1, { align: 'center' });
      }
      color(BLACK);
    } else if (d.flight) { font('normal', 10); color(INK); text(d.flight, FLT_X + 8, base + 0.2, { align: 'center' }); color(BLACK); }
    doc.setDrawColor(...LIGHT); doc.setLineWidth(0.15);
    doc.line(FLT_X + 1, top + rowH - 0.2, R, top + rowH - 0.2);
    doc.line(M, top + rowH, RES_X - 4, top + rowH);

    top += rowH;
  }

  // ---------- Footer ----------
  const t23 = report.tests.t23_other_procedure || {};
  y = top + 4.5;
  label('If yes, describe:', 20, y, 'normal', 8);
  fill(oneLine(t23.note), 45, y, R - 45, 8.5);

  y += 6.5;
  label('Comments', M, y, 'bold', 9.5);
  x = label(' of test pilot :', M + doc.getTextWidth('Comments') + 0.2, y, 'normal', 9);
  font('normal', 8.5);
  const commentLines = f.comments ? doc.splitTextToSize(f.comments, R - 52) : [];
  const firstLines = commentLines.slice(0, 3);
  const overflow = commentLines.length > 3;
  for (let i = 0; i < 3; i++) {
    const ly = y + i * 4.2;
    doc.setDrawColor(...LIGHT); doc.setLineWidth(0.15); doc.line(52, ly + 0.8, R, ly + 0.8);
    if (firstLines[i]) { font('normal', 8.5); color(INK); text(firstLines[i] + (overflow && i === 2 ? ' (…see page 2)' : ''), 52.5, ly); }
  }
  color(BLACK);

  y += 15;
  x = label('Folding line used:', 20, y, 'bold', 9.5);
  label('Yes', x + 5, y, 'normal', 9); checkbox(x + 11.5, y, f.foldingLine === 'yes');
  label('No', x + 17, y, 'normal', 9); checkbox(x + 22.5, y, f.foldingLine === 'no');
  x = label('Cross line used:', 104, y, 'bold', 9.5);
  label('Yes', x + 5, y, 'normal', 9); checkbox(x + 11.5, y, f.crossLine === 'yes');
  label('No', x + 17, y, 'normal', 9); checkbox(x + 22.5, y, f.crossLine === 'no');

  if (form.speedSystem) {
    y += 8;
    label('Speed system configuration in flight:', 20, y, 'bold', 9.5);
    // as on the paper: pulley drawing, then the box, label under the box
    SPEED_SYSTEM.forEach((so, i) => {
      const sx = 86 + i * 28;
      const pic = PDF_IMAGES.pulley[so.v];
      if (pic) image(pic, sx, y - 5.8, 12.5, 8.2, 'right', 'middle');
      checkbox(sx + 13.5, y, f.speedSystem === so.v, 4);
      font('normal', 7.5); color(BLACK); text(so.pdf || so.l, sx + 15.5, y + 4.6, { align: 'center' });
    });
    y += 11.5;
  } else {
    y += 9;
  }
  label('Result of manufacturer requirements:', 20, y, 'bold', 9.5);
  resultBox(84, y - 4.2, 10, 5.6, f.manufacturerReq);
  label('(P: Passed / F: Failed)', 97, y, 'normal', 7.5);
  label('Test final result:', 136, y, 'bold', 9.5);
  resultBox(RES_X, y - 4.2, 12, 5.6, finalResult(report));
  label('(A/B/C/D/F)', FLT_X + 1, y, 'normal', 7);

  y += 9;
  label('Inspector signature:', 20, y, 'bold', 9.5);
  if (f.signature) {
    try {
      const props = doc.getImageProperties(f.signature);
      const maxW = 55, maxH = 20;
      const s = Math.min(maxW / props.width, maxH / props.height);
      doc.addImage(f.signature, 'PNG', 56, y - 6, props.width * s, props.height * s);
    } catch { /* bad image: skip */ }
  }
  if (f.inspectorName) drawStamp(f.inspectorName, 112, y - 9.5);
  font('normal', 8); color(BLACK); text('* Executed twice', R, y, { align: 'right' });

  // Inspector stamp: black logo + "Inspector" + name, tilted like a rubber stamp (see img/logo-stamp.png).
  function drawStamp(name, ox, oy) {
    const a = STAMP_ANGLE * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    // local (u along the tilted text line, v perpendicular, downwards) -> page
    const P = (u, v) => [ox + u * ca - v * sa, oy + u * sa + v * ca];
    const hasG = typeof doc.GState === 'function';
    if (hasG) doc.setGState(new doc.GState({ opacity: 0.88 }));
    // logo (already rotated in the image) centred on the local point (5, 5)
    const L = PDF_IMAGES.logoStamp, lw = 11.5, lh = lw * L.h / L.w;
    const [lx, ly] = P(5, 5);
    try { doc.addImage(L.src, 'PNG', lx - lw / 2, ly - lh / 2, lw, lh, undefined, 'FAST'); } catch { /* skip */ }
    doc.setTextColor(...STAMP_INK);
    // "Inspector" to the right of the logo, the name under it (keep long names inside ~36 mm)
    let ns = 12.5; font('bold', ns);
    while (ns > 8 && doc.getTextWidth(name) > 36) { ns -= 0.5; doc.setFontSize(ns); }
    font('bold', 14);
    const [ix, iy] = P(12.4, 6.4);
    doc.text('Inspector', ix, iy, { angle: -STAMP_ANGLE });
    font('bold', ns);
    const [nx, ny] = P(9.2, 13.4);
    doc.text(name, nx, ny, { angle: -STAMP_ANGLE });
    if (hasG) doc.setGState(new doc.GState({ opacity: 1 }));
    color(BLACK);
  }

  // ---------- Page 2: notes / long comments ----------
  const notes = form.tests.filter((t) => !t.other && (report.tests[t.id]?.note || '').trim());
  if (notes.length || overflow) {
    doc.addPage();
    let py = 18;
    font('bold', 12); color(BRAND); text('Additional notes', M, py);
    font('normal', 9); color(GREY); text(`${tandem ? 'Tandem  ·  ' : ''}${glider || ''}  ·  ${h.totalWeight ? h.totalWeight + ' kg' : ''}  ·  ${formatDate(h.date)}`, M, py + 5);
    py += 14;
    const block = (title, body) => {
      font('bold', 9.5); color(BLACK);
      const lines = doc.splitTextToSize(body, R - M - 4);
      if (py + 6 + lines.length * 4.4 > 280) { doc.addPage(); py = 18; }
      text(title, M, py);
      font('normal', 9.5); color(INK);
      text(lines, M + 4, py + 5, { lineHeightFactor: 1.3 });
      py += 8 + lines.length * 4.4;
    };
    if (overflow) block('Comments of test pilot', f.comments);
    for (const t of notes) {
      const d = report.tests[t.id];
      block(`${t.no}  ${t.label}${d.result ? '  —  ' + resultLabel(d.result) : ''}${d.flight ? '  (flight ' + d.flight + ')' : ''}`, d.note);
    }
  }

  // ---------- Page footer on every page ----------
  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...GREY); doc.setLineWidth(0.3);
    doc.line(M, 286, R, 286);
    font('normal', 7); color(GREY);
    text(form.revision, M, 290);
    text(`Page ${p}/${pages}  ·  digital report ${new Date().toLocaleString('en-GB')}`, 105, 290, { align: 'center' });
    text(form.iso, R, 290, { align: 'right' });
  }
  doc.setPage(1);
  return doc;
}

function criteriaPieces(t, d) {
  const pieces = [];
  if (t.fields) {
    pieces.push({ s: '[' });
    t.fields.forEach((fd, i) => {
      const v = d.values && d.values[fd.id];
      pieces.push(v !== undefined && v !== '' ? { s: ' ' + v + ' ', ink: true, bold: true } : { s: ' …… ', dim: true });
      if (i < t.fields.length - 1) pieces.push({ s: '|' });
    });
    pieces.push({ s: (t.fields[t.fields.length - 1].unit || '') + ']' });
    if (t.groups) pieces.push({ s: '      ' });
  }
  (t.groups || []).forEach((g, gi) => {
    if (gi > 0 && g.prefix) pieces.push({ s: g.prefix, sep: true });
    const chosen = d.criteria ? d.criteria[g.id] : undefined;
    g.options.forEach((opt, i) => {
      const sel = Array.isArray(chosen) ? chosen.includes(opt.v) : chosen === opt.v;
      pieces.push({ s: opt.l, selected: sel, ink: sel });
      if (i < g.options.length - 1) pieces.push({ s: g.sep, sep: true });
    });
  });
  return pieces;
}

function formatDate(iso) {
  if (!iso) return '';
  const [y, m, d] = String(iso).split('-');
  return d && m && y ? `${d}/${m}/${y}` : iso;
}

function oneLine(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}
