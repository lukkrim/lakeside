// Lightning in a storm: a jagged bolt (in grid cells, from the top of the screen), a flash
// that lights the scene, and thunder a moment later. Shared by every built-in scene.
import { P } from '../state/params.js';
import { G } from '../state/grid.js';
import { Sound } from '../audio/index.js';

export const bolt = { pts: new Float32Array(20), a: 0, flash: 0, next: 6 };
export function stepLightning(dt, enabled = true) {
  bolt.a *= Math.exp(-dt * 9); bolt.flash *= Math.exp(-dt * 5);
  if (P.storm < 0.4 || !enabled) return;
  bolt.next -= dt * P.storm;
  if (bolt.next < 0) {
    bolt.next = 4 + Math.random() * 9;
    let x = G.W * (0.08 + Math.random() * 0.6), y = 0; const yEnd = G.H * (0.3 + Math.random() * 0.12);
    for (let k = 0; k < 10; k++) { bolt.pts[k * 2] = x; bolt.pts[k * 2 + 1] = y; x += (Math.random() - 0.5) * G.H * 0.05; y += yEnd / 9; }
    bolt.a = 1; bolt.flash = 1;
    setTimeout(() => { bolt.flash = Math.max(bolt.flash, 0.7); }, 90);
    Sound.thunder(0.4 + Math.random() * 1.4, 0.6 + Math.random() * 0.4);
  }
}
