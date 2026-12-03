// Gallery thumbnails drawn as dot or ASCII art (whichever style is on), on a finer grid than
// the scene so a small tile still reads. They show the photo as it is (clear daylight), with
// the photo's own framing, so every tile is easy to compare.
const RAMP = ' .:-=+*#%@';

// src: an image/bitmap/canvas; frame: { fit, x, y, zoom } or null; out: the tile canvas.
export function drawThumb(out, src, frame, mode) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = out.clientWidth || 120, ch = out.clientHeight || 80;
  out.width = Math.round(cw * dpr); out.height = Math.round(ch * dpr);
  const cell = 3.2 * dpr, cols = Math.ceil(out.width / cell), rows = Math.ceil(out.height / cell);

  // 1. the photo, framed like the scene, down to one pixel per cell
  const s = document.createElement('canvas'); s.width = cols; s.height = rows;
  const sx = s.getContext('2d', { willReadFrequently: true });
  sx.fillStyle = '#050706'; sx.fillRect(0, 0, cols, rows);
  sx.imageSmoothingQuality = 'high';
  const iw = src.width || src.naturalWidth, ih = src.height || src.naturalHeight;
  const f = frame || { fit: false, x: 0.5, y: 0.5, zoom: 1 };
  const A = cols / rows, a = iw / ih;
  const span = (f.fit ? [Math.max(1, A / a), Math.max(1, a / A)] : [Math.min(1, A / a), Math.min(1, a / A)]).map(v => v / f.zoom);
  const c = [f.x, f.y].map((v, i) => (span[i] >= 1 ? 0.5 : Math.min(Math.max(v, span[i] / 2), 1 - span[i] / 2)));
  // image rect that maps onto the whole thumbnail
  const x0 = (c[0] - span[0] / 2) * iw, y0 = (c[1] - span[1] / 2) * ih;
  if (f.fit) { sx.globalAlpha = 0.35; sx.filter = 'blur(2px)'; sx.drawImage(src, 0, 0, cols, rows); sx.filter = 'none'; sx.globalAlpha = 1; }
  sx.drawImage(src, -x0 / (span[0] * iw) * cols, -y0 / (span[1] * ih) * rows, cols / span[0], rows / span[1]);
  const px = sx.getImageData(0, 0, cols, rows).data;

  // 2. one dot or glyph per cell, like the display shader
  const x = out.getContext('2d');
  x.fillStyle = '#050706'; x.fillRect(0, 0, out.width, out.height);
  if (mode === 'ascii') { x.font = `700 ${cell * 1.05}px "JetBrains Mono", ui-monospace, monospace`; x.textAlign = 'center'; x.textBaseline = 'middle'; }
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const k = (j * cols + i) * 4, r = px[k], g = px[k + 1], b = px[k + 2];
    const l = (0.3 * r + 0.59 * g + 0.11 * b) / 255;
    const cx = (i + 0.5) * cell, cy = (j + 0.5) * cell;
    if (mode === 'ascii') {
      const gi = Math.max(1, Math.min(RAMP.length - 1, Math.round(l * 1.15 * (RAMP.length - 1))));
      x.fillStyle = `rgba(${r},${g},${b},.18)`; x.fillRect(i * cell, j * cell, cell, cell);
      const boost = Math.min(2.2, 1.5 / Math.max(0.35, l + 0.2));
      x.fillStyle = `rgb(${Math.min(255, r * boost)},${Math.min(255, g * boost)},${Math.min(255, b * boost)})`;
      x.fillText(RAMP[gi], cx, cy + cell * 0.04);
    } else {
      const rad = (0.36 + 0.12 * Math.sqrt(l)) * cell;
      x.fillStyle = `rgb(${Math.min(255, r * 1.18)},${Math.min(255, g * 1.18)},${Math.min(255, b * 1.18)})`;
      x.beginPath(); x.arc(cx, cy, rad, 0, Math.PI * 2); x.fill();
    }
  }
}
