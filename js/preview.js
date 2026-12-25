// PDF preview inside the app, before sharing or downloading.
// Phones can't show a PDF inside a web app (Android downloads it, an iPhone home-screen app shows
// only page 1 as a picture), so the pages are drawn on canvases with PDF.js (vendor/pdfjs, Mozilla,
// Apache-2.0, legacy build for older iPhones). It is loaded the first time a preview is opened and
// cached by the service worker, so the preview also works offline.

const PDFJS = new URL('../vendor/pdfjs/pdf.min.js', import.meta.url).href;
const WORKER = new URL('../vendor/pdfjs/pdf.worker.min.js', import.meta.url).href;
const ZOOM = 2.5; // "Zoom": the page is 2.5x the screen width, scroll to move around

let pdfjsPromise = null;
function loadPdfjs() {
  if (!pdfjsPromise) {
    pdfjsPromise = import(PDFJS).then((lib) => {
      lib.GlobalWorkerOptions.workerSrc = WORKER;
      return lib;
    }).catch((e) => { pdfjsPromise = null; throw e; });
  }
  return pdfjsPromise;
}

// Opens the preview; actions: { onShare, onDownload } (called with no argument).
// warning: text shown at the top (e.g. what is missing before it can be shared).
export function openPdfPreview(blob, filename, { onShare, onDownload, warning = '' } = {}) {
  const overlay = document.createElement('div');
  overlay.className = 'pv-overlay';
  overlay.innerHTML = `
    <div class="pv-top"><span class="pv-name"></span><button type="button" class="btn small" data-a="zoom" disabled>Zoom</button></div>
    <div class="pv-warn" hidden></div>
    <div class="pv-pages"><p class="pv-msg">Preparing the preview…</p></div>
    <div class="pv-actions">
      <button type="button" class="btn" data-a="close">Close</button>
      <button type="button" class="btn" data-a="download">Download</button>
      <button type="button" class="btn primary" data-a="share">Share</button>
    </div>`;
  overlay.querySelector('.pv-name').textContent = filename;
  if (warning) { const w = overlay.querySelector('.pv-warn'); w.textContent = warning; w.hidden = false; }
  document.body.appendChild(overlay);
  document.body.classList.add('no-scroll');
  const pagesEl = overlay.querySelector('.pv-pages');
  const zoomBtn = overlay.querySelector('[data-a="zoom"]');

  // The phone's back button / gesture closes the preview (not the report).
  let closed = false;
  history.pushState({ pdfPreview: true }, '');
  const onPop = () => close(false);
  window.addEventListener('popstate', onPop);
  window.addEventListener('hashchange', onPop);
  let doc = null;
  function close(popHistory = true) {
    if (closed) return;
    closed = true;
    window.removeEventListener('popstate', onPop);
    window.removeEventListener('hashchange', onPop);
    overlay.remove();
    document.body.classList.remove('no-scroll');
    if (doc) doc.destroy();
    if (popHistory && history.state && history.state.pdfPreview) history.back();
  }

  // Draw every page at the screen width x device pixel ratio (x ZOOM so the zoomed view stays sharp).
  (async () => {
    try {
      const lib = await loadPdfjs();
      doc = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
      if (closed) return;
      const cssWidth = pagesEl.clientWidth - 16;
      const ratio = Math.min(window.devicePixelRatio || 1, 3);
      const frag = document.createDocumentFragment();
      const canvases = [];
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n);
        const base = page.getViewport({ scale: 1 });
        const scale = (cssWidth / base.width) * ratio * 2; // 2x: sharp enough fit and zoomed
        const vp = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.className = 'pv-page';
        canvas.width = Math.round(vp.width);
        canvas.height = Math.round(vp.height);
        canvas.setAttribute('aria-label', `Page ${n} of ${doc.numPages}`);
        await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
        if (closed) return;
        canvases.push(canvas);
        frag.appendChild(canvas);
      }
      pagesEl.innerHTML = '';
      pagesEl.appendChild(frag);
      if (doc.numPages > 1) overlay.querySelector('.pv-name').textContent = `${filename} · ${doc.numPages} pages`;
      zoomBtn.disabled = false;
    } catch (e) {
      console.error(e);
      if (!closed) pagesEl.innerHTML = '<p class="pv-msg">The preview could not be shown on this phone. Share or download the PDF to open it.</p>';
    }
  })();

  overlay.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    const a = btn && btn.dataset.a;
    if (a === 'close') close();
    else if (a === 'share' && onShare) onShare();
    else if (a === 'download' && onDownload) onDownload();
    else if (a === 'zoom') {
      // Keep the point at the centre of the screen in the centre after zooming.
      const zoomed = overlay.classList.toggle('pv-zoomed');
      const cx = (pagesEl.scrollLeft + pagesEl.clientWidth / 2) / pagesEl.scrollWidth;
      const cy = (pagesEl.scrollTop + pagesEl.clientHeight / 2) / pagesEl.scrollHeight;
      pagesEl.style.setProperty('--pv-zoom', zoomed ? ZOOM : 1);
      btn.textContent = zoomed ? 'Fit' : 'Zoom';
      pagesEl.scrollLeft = cx * pagesEl.scrollWidth - pagesEl.clientWidth / 2;
      pagesEl.scrollTop = cy * pagesEl.scrollHeight - pagesEl.clientHeight / 2;
    }
  });
  return { close };
}
