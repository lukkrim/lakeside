// A photo's framing: fill (crop to the screen, the default) or fit (show it all), plus where it's
// centred and how far it's zoomed. Saved with each photo.
import { clamp } from '../../core/utils.js';
import { G } from '../../state/grid.js';
import { scene, changed } from '../state.js';
import { savePhoto } from './store.js';

// The view is a window onto the photo in its own 0..1 coordinates: centre + span.
// Fill: the photo covers the screen (span ≤ 1 on both axes). Fit: the whole photo shows
// (span ≥ 1 on one axis; the shader fills the margins with a dim, blurred continuation).
export function view() {
  const rec = scene.rec; if (!rec) return null;
  const f = rec.frame, A = G.R || innerWidth / innerHeight, a = rec.w / rec.h;
  const base = f.fit ? [Math.max(1, A / a), Math.max(1, a / A)] : [Math.min(1, A / a), Math.min(1, a / A)];
  const span = base.map(v => v / f.zoom);
  const c = [f.x, f.y].map((v, i) => (span[i] >= 1 ? 0.5 : clamp(v, span[i] / 2, 1 - span[i] / 2)));
  return { span, c };
}

let saveT = null;
function keep() {
  const rec = scene.rec; if (!rec) return;
  const v = view(); rec.frame.x = v.c[0]; rec.frame.y = v.c[1]; // store the clamped centre
  clearTimeout(saveT); saveT = setTimeout(() => savePhoto(rec), 400);
}
// Move by a fraction of the screen (dragging right moves the photo right).
export function pan(dxScreen, dyScreen) {
  const v = view(); if (!v) return;
  scene.rec.frame.x = v.c[0] - dxScreen * v.span[0];
  scene.rec.frame.y = v.c[1] - dyScreen * v.span[1];
  keep();
}
// Zoom by a factor, keeping the point under (sx, sy) (0..1 on screen) where it is.
export function zoomAt(k, sx, sy) {
  const v = view(); if (!v) return;
  const f = scene.rec.frame, z = clamp(f.zoom * k, 1, 4);
  if (z === f.zoom) return;
  const px = v.c[0] + (sx - 0.5) * v.span[0], py = v.c[1] + (sy - 0.5) * v.span[1];
  const s = z / f.zoom; f.zoom = z;
  f.x = px - (sx - 0.5) * v.span[0] / s; f.y = py - (sy - 0.5) * v.span[1] / s;
  keep();
}
export function setFit(fit) {
  const rec = scene.rec; if (!rec || rec.frame.fit === fit) return;
  rec.frame.fit = fit; rec.frame.zoom = 1; keep(); changed('frame');
}
export function resetFrame() {
  const rec = scene.rec; if (!rec) return;
  Object.assign(rec.frame, { x: 0.5, y: 0.5, zoom: 1 }); keep(); changed('frame');
}
