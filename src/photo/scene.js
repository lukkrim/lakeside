// Which scene is showing: the lakeside, or one of the visitor's photos.
//
// Switching fades the picture out, swaps while it's dark, and fades back in. The choice is
// remembered, so a returning visitor reopens what they were looking at (or the lake, if that
// photo is gone). Each photo keeps its own framing: fill (crop to the screen, the default) or
// fit (show it all), plus where it's centred and how far it's zoomed.
import { store } from '../core/storage.js';
import { clamp } from '../core/utils.js';
import { ui } from '../state/settings.js';
import { G } from '../state/grid.js';
import { getPhoto, savePhoto } from './store.js';

export const LAKE = 'lake';
export const isPhoto = () => ui.scene !== LAKE;

// What the renderer reads: the decoded photo, its record, and how faded-in the scene is.
export const scene = { img: null, rec: null, version: 0, fade: 1, fadeTo: 1 };
const listeners = [];
export const onScene = cb => listeners.push(cb);
const changed = (what = 'scene') => listeners.forEach(cb => cb(what)); // 'scene' or 'frame'

async function decodeBlob(blob) {
  try { return await createImageBitmap(blob); } catch (e) {
    const url = URL.createObjectURL(blob);
    try { const img = new Image(); img.src = url; await img.decode(); return img; } finally { URL.revokeObjectURL(url); }
  }
}

const OUT = 0.2, IN = 0.45; // seconds
let pending = null, seq = 0;
const waitDark = () => new Promise(res => { const t = () => (scene.fade <= 0.001 ? res() : requestAnimationFrame(t)); t(); });

// Show the lake or a photo by id. Resolves to false if the photo couldn't be loaded.
export async function showScene(id, { instant } = {}) {
  const my = ++seq;
  scene.fadeTo = 0;
  if (instant) scene.fade = 0;
  let rec = null, img = null;
  if (id !== LAKE) {
    try { rec = await getPhoto(id); img = rec && await decodeBlob(rec.blob); } catch (e) { img = null; }
  }
  if (my !== seq) return false; // a newer choice won
  await waitDark();
  if (my !== seq) return false;
  const ok = id === LAKE || !!img;
  if (scene.img && scene.img.close && scene.img !== img) scene.img.close();
  scene.img = ok && id !== LAKE ? img : null;
  scene.rec = ok && id !== LAKE ? rec : null;
  scene.version++;
  ui.scene = ok ? id : LAKE;
  ui.frame = scene.rec?.frame.fit ? 'fit' : 'fill';
  store.set('scene', ui.scene);
  scene.fadeTo = 1;
  changed();
  return ok;
}

export function stepFade(dt) {
  const d = scene.fadeTo - scene.fade;
  if (!d) return;
  const r = dt / (d < 0 ? OUT : IN);
  scene.fade = Math.abs(d) <= r ? scene.fadeTo : scene.fade + Math.sign(d) * r;
}

// ---- framing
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
