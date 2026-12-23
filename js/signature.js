// Full-screen finger signature pad. Resolves with a PNG data URL, '' (cleared) or null (cancelled).

// Makes the background of a signature transparent (older signatures were saved on white) and crops
// it to the ink, so it can be placed on the signature line of the form. Resolves with a PNG data URL.
export function cleanSignature(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth, h = img.naturalHeight;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      g.drawImage(img, 0, 0);
      const data = g.getImageData(0, 0, w, h);
      const px = data.data;
      let x0 = w, y0 = h, x1 = -1, y1 = -1;
      for (let i = 0; i < px.length; i += 4) {
        // white -> transparent, ink stays (light anti-aliased edges become half-transparent)
        const light = (px[i] + px[i + 1] + px[i + 2]) / 3;
        const a = Math.round(px[i + 3] * Math.min(1, Math.max(0, (250 - light) / 120)));
        px[i + 3] = a;
        if (a > 24) {
          const p = i / 4, x = p % w, y = (p - x) / w;
          if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
      }
      if (x1 < 0) { resolve(''); return; } // nothing drawn
      g.putImageData(data, 0, 0);
      const pad = 4;
      x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
      const out = document.createElement('canvas');
      out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
      out.getContext('2d').drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
      resolve(out.toDataURL('image/png'));
    };
    img.onerror = () => reject(new Error('bad signature image'));
    img.src = dataUrl;
  });
}

export function openSignaturePad(existing = '') {
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.className = 'sig-overlay';
    overlay.innerHTML = `
      <div class="sig-box">
        <div class="sig-title">Sign with your finger</div>
        <canvas class="sig-canvas"></canvas>
        <div class="sig-actions">
          <button type="button" class="btn" data-a="cancel">Cancel</button>
          <button type="button" class="btn" data-a="clear">Clear</button>
          <button type="button" class="btn primary" data-a="ok">Save</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    document.body.classList.add('no-scroll');

    const canvas = overlay.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    let drawn = false;

    function setup() {
      const ratio = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.round(rect.width * ratio);
      canvas.height = Math.round(rect.height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#1a3fb0';
      ctx.clearRect(0, 0, rect.width, rect.height); // transparent: the white is only the canvas CSS background
      if (existing) {
        const img = new Image();
        img.onload = () => {
          const s = Math.min(rect.width / img.width, rect.height / img.height);
          ctx.drawImage(img, (rect.width - img.width * s) / 2, (rect.height - img.height * s) / 2, img.width * s, img.height * s);
          drawn = true;
        };
        img.src = existing;
      }
    }
    requestAnimationFrame(setup);

    let last = null;
    const pos = (e) => {
      const r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      last = pos(e);
      ctx.beginPath();
      ctx.arc(last.x, last.y, 1, 0, Math.PI * 2);
      ctx.fillStyle = '#1a3fb0';
      ctx.fill();
      drawn = true;
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!last) return;
      const p = pos(e);
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      last = p;
    });
    const end = () => { last = null; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);

    function close(value) {
      window.removeEventListener('hashchange', onNavigate);
      overlay.remove();
      document.body.classList.remove('no-scroll');
      resolve(value);
    }
    // Leaving the report (e.g. Android back button) cancels the signature instead of leaving the pad on screen.
    function onNavigate() { close(null); }
    window.addEventListener('hashchange', onNavigate);

    overlay.addEventListener('click', (e) => {
      const a = e.target.dataset && e.target.dataset.a;
      if (a === 'cancel') close(null);
      if (a === 'clear') { existing = ''; drawn = false; setup(); }
      if (a === 'ok') {
        if (!drawn) close('');
        else cleanSignature(canvas.toDataURL('image/png')).then(close, () => close(canvas.toDataURL('image/png')));
      }
    });
  });
}
