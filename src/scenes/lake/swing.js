// The lakeside's moving parts on the CPU: swing physics and bird flocks.
import { P } from '../../state/params.js';
import { G } from '../../state/grid.js';
import { Sound } from '../../audio/index.js';
import { creak, push } from './sounds.js';

export const swingS = { th: 0.02, w: 0, lastSign: 1 };
export function stepSwing(dt, t) {
  const w0 = 2 * Math.PI / 3.4, c = 0.25;
  const target = (2.2 + P.wind * 10) * Math.PI / 180;
  const F = target * c * w0 * (1 + 0.3 * Math.sin(t * 0.13));
  const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
  for (let i = 0; i < n; i++) { const acc = -w0 * w0 * swingS.th - c * swingS.w + F * Math.sin(w0 * t); swingS.w += acc * h; swingS.th += swingS.w * h; }
  const sign = Math.sign(swingS.w);
  if (sign !== swingS.lastSign) { swingS.lastSign = sign; const amp = Math.abs(swingS.th) * 180 / Math.PI; if (amp > 5 && Sound.running) creak(Math.min(1, (amp - 5) / 10)); }
}
export function pushSwing(xNorm) {
  const sx = G.swing ? (G.swing.pivot[0] + Math.sin(swingS.th) * G.swing.L) / G.R : 0.5;
  swingS.w += (xNorm < sx ? 1 : -1) * 0.26;
  push();
}
export const birds = []; let birdTimer = 6;
export function stepBirds(dt) {
  birdTimer -= dt;
  if (birdTimer < 0 && P.birds > 0.3 && birds.length === 0) {
    birdTimer = 18 + Math.random() * 25;
    const n = 3 + (Math.random() * 4 | 0), dir = Math.random() < 0.5 ? 1 : -1, y0 = G.H * (0.12 + Math.random() * 0.2), x0 = dir > 0 ? -10 : G.W + 10;
    const s = G.ps;
    for (let i = 0; i < n; i++) birds.push({ x: x0 - dir * i * (4 + Math.random() * 4) * s, y: y0 + (i % 2 ? 2 : -1) * Math.ceil(i / 2) * 1.6 * s, vx: dir * (9 + Math.random() * 2) * s, ph: Math.random() * 6.28 });
  }
  for (const b of birds) { b.x += b.vx * dt; b.y += Math.sin(b.x / G.ps * 0.05 + b.ph) * 0.6 * G.ps * dt; }
  for (let i = birds.length - 1; i >= 0; i--) if (birds[i].x < -30 || birds[i].x > G.W + 30) birds.splice(i, 1);
}
