// EN 926-2 reference: procedure and classification tables for each manoeuvre.
//
// The text is NOT stored in this app's repository. The phone downloads the helper page below
// (it allows cross-site requests), keeps a sanitized copy in IndexedDB for offline use, and
// refreshes it at most once a day when online.
import { kv } from './db.js';

export const REFERENCE_URL = 'https://fredvol.bitbucket.io/Misc/en926_2/index.html';
const KEY = 'en926-reference';
const MAX_AGE = 24 * 60 * 60 * 1000;

// ---------- download + parse ----------

// Only these elements are kept; everything else is unwrapped (text kept) or dropped.
const ALLOWED = new Set(['p', 'h3', 'h4', 'h5', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td', 'ul', 'ol', 'li',
  'b', 'strong', 'i', 'em', 'u', 'br', 'sup', 'sub', 'span', 'div', 'caption']);
const DROPPED = new Set(['script', 'style', 'iframe', 'object', 'embed', 'img', 'svg', 'video', 'audio', 'canvas',
  'form', 'input', 'select', 'textarea', 'link', 'meta', 'template', 'noscript']);

const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();

// Rebuild the source nodes with the allowlist. Sub-accordions (button.accordion_small + div.panel)
// become <details data-sub="i"><summary>title</summary>…</details>.
function sanitize(srcParent) {
  const out = document.createElement('div');
  let subIndex = 0;
  const consumed = new Set();

  const walk = (src, dest) => {
    for (const node of src.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) { dest.append(node.textContent); continue; }
      if (node.nodeType !== Node.ELEMENT_NODE || consumed.has(node)) continue;
      const tag = node.tagName.toLowerCase();
      if (DROPPED.has(tag)) continue;
      if (tag === 'button' && node.classList.contains('accordion_small')) {
        const details = document.createElement('details');
        details.className = 'ref-sub';
        details.dataset.sub = String(subIndex++);
        const summary = document.createElement('summary');
        summary.textContent = norm(node.textContent);
        details.append(summary);
        const panel = node.nextElementSibling;
        if (panel && panel.classList.contains('panel')) { consumed.add(panel); walk(panel, details); }
        dest.append(details);
        continue;
      }
      if (ALLOWED.has(tag)) {
        const el = document.createElement(tag);
        for (const attr of ['colspan', 'rowspan']) {
          const v = node.getAttribute(attr);
          if (v && /^\d{1,2}$/.test(v)) el.setAttribute(attr, v);
        }
        walk(node, el);
        if (tag === 'table') {
          const wrap = document.createElement('div');
          wrap.className = 'ref-table';
          wrap.append(el);
          dest.append(wrap);
        } else {
          dest.append(el);
        }
      } else {
        walk(node, dest); // unknown element (a, font, button…): keep its text only
      }
    }
  };
  walk(srcParent, out);
  return out.innerHTML;
}

function parse(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html'); // scripts in it never run
  const data = { sections: {}, definitions: '', allTests: '', version: norm(doc.querySelector('h2')?.textContent) };
  for (const btn of doc.querySelectorAll('button.accordion')) {
    const panel = btn.nextElementSibling;
    if (!panel || !panel.classList.contains('panel')) continue;
    const title = norm(btn.textContent);
    if (btn.id === 'definitions') data.definitions = sanitize(panel);
    else if (btn.id === 'table_all_tests') data.allTests = sanitize(panel);
    else {
      const m = title.match(/^(\d{1,2})\s*:?\s*(.*)$/);
      if (m) data.sections[m[1]] = { title: m[2], html: sanitize(panel) };
    }
  }
  if (Object.keys(data.sections).length < 20) throw new Error('the reference page has changed its layout');
  return data;
}

export async function getReference() {
  try { return (await kv.get(KEY)) || null; } catch { return null; }
}

// Downloads the page again (force) or when the saved copy is missing / older than a day.
export async function refreshReference({ force = false } = {}) {
  const cached = await getReference();
  if (!force && cached && Date.now() - cached.fetchedAt < MAX_AGE) return cached;
  if (!force && !navigator.onLine) return cached;
  const res = await fetch(REFERENCE_URL, { cache: 'no-cache', mode: 'cors', credentials: 'omit' });
  if (!res.ok) throw new Error('download failed (' + res.status + ')');
  const data = parse(await res.text());
  data.fetchedAt = Date.now();
  data.sourceUrl = REFERENCE_URL;
  await kv.put(KEY, data);
  return data;
}

// ---------- viewer ----------

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// section: '1'..'24'; sub: index of the sub-test to open (sections 10 and 14).
export function openReference(section, sub = null) {
  const overlay = document.createElement('div');
  overlay.className = 'ref-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.innerHTML = `
    <div class="ref-sheet">
      <div class="ref-head">
        <div class="ref-title"></div>
        <button type="button" class="ref-close" aria-label="Close">✕</button>
      </div>
      <div class="ref-body"></div>
    </div>`;
  document.body.appendChild(overlay);
  document.body.classList.add('no-scroll');
  const $title = overlay.querySelector('.ref-title');
  const $body = overlay.querySelector('.ref-body');

  let view = { kind: 'section' };

  function close() {
    window.removeEventListener('hashchange', close);
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    document.body.classList.remove('no-scroll');
  }
  function onKey(e) { if (e.key === 'Escape') close(); }
  window.addEventListener('hashchange', close); // Android back button
  document.addEventListener('keydown', onKey);

  function footer(data) {
    const nav = [
      view.kind !== 'section' ? `<button type="button" class="btn small" data-ref-nav="section">‹ Back to test ${esc(section)}</button>` : '',
      view.kind !== 'definitions' && data?.definitions ? '<button type="button" class="btn small" data-ref-nav="definitions">Terms and definitions</button>' : '',
      view.kind !== 'allTests' && data?.allTests ? '<button type="button" class="btn small" data-ref-nav="allTests">Table of all tests</button>' : '',
      `<a class="btn small" href="${REFERENCE_URL}" target="_blank" rel="noopener noreferrer">Open original page</a>`,
    ].join('');
    const when = data ? new Date(data.fetchedAt).toLocaleDateString('en-GB') : '';
    return `
      <div class="ref-nav">${nav}</div>
      ${data ? `<p class="ref-source">Source: fredvol.bitbucket.io – ${esc(data.version || 'EN 926-2 helper page')}. A helper page, not the official standard. Downloaded ${esc(when)}.
        <button type="button" class="btn small" data-ref-nav="refresh">Refresh</button></p>` : ''}`;
  }

  let autoTried = false;
  async function render() {
    let data = await getReference();
    if (!data && !autoTried && navigator.onLine) {
      // First use: download it now instead of asking the pilot to tap.
      autoTried = true;
      $title.textContent = `EN 926-2 – test ${section}`;
      $body.innerHTML = '<p class="ref-empty">Downloading the EN 926-2 reference…</p>';
      try { data = await refreshReference({ force: true }); } catch { data = null; }
      if (!overlay.isConnected) return; // closed meanwhile
    }
    if (!data) {
      $title.textContent = `EN 926-2 – test ${section}`;
      $body.innerHTML = `
        <div class="ref-empty">
          <p><b>The EN 926-2 reference is not on this phone yet.</b></p>
          <p>Connect to the internet once, then tap “Try again”. After that it works offline.</p>
          <button type="button" class="btn primary" data-ref-nav="refresh">Try again</button>
        </div>` + footer(null);
      return;
    }
    if (view.kind === 'definitions' || view.kind === 'allTests') {
      $title.textContent = view.kind === 'definitions' ? 'Terms and definitions' : 'Table of all tests';
      $body.innerHTML = `<div class="ref-content">${data[view.kind]}</div>` + footer(data);
      $body.scrollTop = 0;
      return;
    }
    const s = data.sections[section];
    if (!s) {
      $title.textContent = `EN 926-2 – test ${section}`;
      $body.innerHTML = '<p class="ref-empty">This test was not found in the downloaded reference.</p>' + footer(data);
      return;
    }
    $title.textContent = `${section}: ${s.title}`;
    $body.innerHTML = `<div class="ref-content">${s.html}</div>` + footer(data);
    $body.scrollTop = 0;
    if (sub !== null && sub !== undefined) {
      const d = $body.querySelector(`details[data-sub="${Number(sub)}"]`);
      if (d) {
        d.open = true;
        d.classList.add('ref-target');
        requestAnimationFrame(() => d.scrollIntoView({ block: 'start' }));
      }
    }
  }

  overlay.addEventListener('click', async (e) => {
    if (e.target.closest('.ref-close')) { close(); return; }
    const nav = e.target.closest('[data-ref-nav]');
    if (!nav) return;
    const what = nav.dataset.refNav;
    if (what === 'refresh') {
      nav.disabled = true;
      nav.textContent = 'Downloading…';
      try {
        await refreshReference({ force: true });
      } catch (err) {
        nav.disabled = false;
        nav.textContent = 'Try again';
        alert('Could not download the EN 926-2 reference: ' + (navigator.onLine ? err.message : 'no internet connection'));
        return;
      }
      render();
    } else {
      view = { kind: what };
      render();
    }
  });

  render();
}
