// The small overlay text: stats line, clock/fps, now-playing chord, and toasts.
import { P, clockT, activeSeason, sceneDate } from '../state/params.js';
import { ui } from '../state/settings.js';
import { G } from '../state/grid.js';
import { swingS } from '../world/dynamics.js';
import { Sound } from '../audio/index.js';
import { $ } from './dom.js';
import { fmtTime } from './time-format.js';

export function toast(msg) { const el = $('toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2600); }

// Sparkles/flakes are estimates from the current weather (the real ones live on the GPU).
export function updateHud(fps) {
  const s = activeSeason();
  $('s-season').textContent = s;
  const sunGl = P.sunVis * (1 - P.clouds * .85) * (1 - P.gloom) * P.sparkle;
  $('s-spark').textContent = Math.round(G.W * G.H * 0.48 * (sunGl * 0.03 + P.night * (1 - P.clouds) * 0.006) * (0.92 + 0.08 * Math.sin(clockT * 3.1)));
  $('s-flakes').textContent = Math.round((P.snow * 0.5 / 100 + P.snow * 0.4 / 256 + P.snow * 0.3 / 676 + P.leaves * 0.22 / 484 + P.leaves * 0.14 / 1444 + P.petals * 0.25 / 400) * G.W * G.H / (G.ps * G.ps));
  const deg = swingS.th * 180 / Math.PI;
  $('s-swing').textContent = (deg >= 0 ? '+' : '') + deg.toFixed(1) + '°';
  // the clock shows the scene's time: your local time, or the previewed time while scrubbing
  const time = fmtTime(sceneDate());
  $('c-time').textContent = ui.preview == null ? time : `preview ${time}`;
  if (ui.fps) $('c-fps').textContent = fps + ' fps';
  const ch = Sound.chord; $('np').textContent = ch ? '♪ ' + ch : '';
}
