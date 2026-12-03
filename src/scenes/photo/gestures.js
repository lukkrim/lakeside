// Framing a photo on the scene itself: drag to move it, scroll or pinch to zoom, double-click
// (or double-tap) to reset. Only while a photo is showing; on the lake a click pushes the swing.
import { canvas } from '../../render/gl.js';
import { isPhoto } from '../index.js';
import { scene } from '../state.js';
import { pan, zoomAt, resetFrame } from './framing.js';

const pts = new Map(); // active pointers: id -> {x, y}
let pinch = 0;          // distance between two fingers at the last move

function sync() {
  document.body.classList.toggle('photo', isPhoto() && !!scene.rec);
}

export function bindFraming() {
  canvas.addEventListener('pointerdown', e => {
    if (!isPhoto() || !scene.rec) return;
    canvas.setPointerCapture(e.pointerId);
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a.x - b.x, a.y - b.y); }
    document.body.classList.add('dragging');
  });
  canvas.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return;
    if (pts.size === 1) pan((e.clientX - p.x) / innerWidth, (e.clientY - p.y) / innerHeight);
    p.x = e.clientX; p.y = e.clientY;
    if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch > 0) zoomAt(d / pinch, (a.x + b.x) / 2 / innerWidth, (a.y + b.y) / 2 / innerHeight);
      pinch = d;
    }
  });
  const up = e => {
    pts.delete(e.pointerId); pinch = 0;
    if (!pts.size) document.body.classList.remove('dragging');
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => {
    if (!isPhoto() || !scene.rec) return;
    e.preventDefault();
    // trackpad pinch arrives as ctrl+wheel with small deltas; a mouse wheel as bigger steps
    const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
    zoomAt(k, e.clientX / innerWidth, e.clientY / innerHeight);
  }, { passive: false });
  canvas.addEventListener('dblclick', () => { if (isPhoto()) resetFrame(); });
  // touch: double-tap
  let lastTap = 0;
  canvas.addEventListener('pointerup', e => {
    if (e.pointerType !== 'touch' || !isPhoto()) return;
    const now = performance.now();
    if (now - lastTap < 300) { resetFrame(); lastTap = 0; } else lastTap = now;
  });
  sync();
}
export const syncFraming = sync;
