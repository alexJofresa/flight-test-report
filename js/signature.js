// Full-screen finger signature pad. Resolves with a PNG data URL, '' (cleared) or null (cancelled).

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
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, rect.width, rect.height);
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
      if (a === 'ok') close(drawn ? canvas.toDataURL('image/png') : '');
    });
  });
}
