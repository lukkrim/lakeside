// Lightning in a storm: a jagged bolt (in grid cells, from the top of the screen), a flash
// that lights the scene, and thunder a moment later. Shared by every built-in scene.
import { P } from '../state/params.js';
import { G } from '../state/grid.js';
import { Sound } from '../audio/index.js';
import { ui } from '../state/settings.js';

// flash follows peak: at once normally (a hard white flash, then a second one), or with
// "reduce flashing" on, a slow swell to about a quarter of the brightness and no second flash.
export const bolt = { pts: new Float32Array(20), a: 0, flash: 0, peak: 0, next: 6 };
export function stepLightning(dt, enabled = true) {
  bolt.a *= Math.exp(-dt * 9); bolt.peak *= Math.exp(-dt * 5);
  bolt.flash += (bolt.peak - bolt.flash) * Math.min(1, dt * (ui.calm ? 3 : 60));
  if (P.storm < 0.4 || !enabled) return;
  bolt.next -= dt * P.storm;
  if (bolt.next < 0) {
    bolt.next = 4 + Math.random() * 9;
    let x = G.W * (0.08 + Math.random() * 0.6), y = 0; const yEnd = G.H * (0.3 + Math.random() * 0.12);
    for (let k = 0; k < 10; k++) { bolt.pts[k * 2] = x; bolt.pts[k * 2 + 1] = y; x += (Math.random() - 0.5) * G.H * 0.05; y += yEnd / 9; }
    bolt.a = ui.calm ? 0.5 : 1; bolt.peak = ui.calm ? 0.9 : 1;
    if (!ui.calm) setTimeout(() => { bolt.peak = Math.max(bolt.peak, 0.7); }, 90);
    Sound.thunder(0.4 + Math.random() * 1.4, 0.6 + Math.random() * 0.4);
  }
}
