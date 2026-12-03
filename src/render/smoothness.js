// Keeps things smooth on slow machines without fighting the visitor's own choice of detail.
//
// If the frame rate stays under ~40fps for a few seconds, detail steps down one level. Then it
// checks whether that actually helped. Often it doesn't: some browsers hold the page to 30fps
// (Safari's Low Power Mode, battery saver, a window in the background), and then no amount of
// lowering detail makes a difference. In that case the visitor's detail is put back and the
// guard stops for the rest of the visit.
//
// It never judges while a menu is open (their blurred backdrop costs frames, not the scene),
// while a scene is fading in, or for a few seconds after any change.
import { ui } from '../state/settings.js';
import { DETAIL_ORDER } from '../config/presets.js';
import { clockT } from '../state/params.js';

let fps = 60, acc = 0, n = 0, slowFor = 0, graceUntil = 3, seen = ui.detail, trial = null, off = false;

// Give the scene a few seconds before judging (after a scene switch, a resize...).
export const pauseGuard = secs => { graceUntil = Math.max(graceUntil, clockT + secs); slowFor = 0; };

// Call every frame. busy: a menu is open or the scene is fading. setDetail(level) rebuilds.
// Returns the latest measured fps (for the counter).
export function guardSmoothness(dt, busy, setDetail, say) {
  acc += dt; n++;
  if (acc <= 0.5) return fps;
  fps = Math.round(n / acc); acc = 0; n = 0;
  if (ui.detail !== seen) { seen = ui.detail; trial = null; pauseGuard(3); } // the visitor picked a level
  if (off || document.hidden) return fps;
  if (busy || clockT < graceUntil) { slowFor = 0; return fps; }
  if (trial) {
    if (clockT < trial.until) return fps;
    const helped = fps > trial.before * 1.15 + 2;
    if (!helped) {
      seen = trial.from; setDetail(trial.from); off = true;
      say(`kept ${trial.from} detail: your browser is limiting the frame rate, not the scene`);
    }
    trial = null; pauseGuard(2);
    return fps;
  }
  slowFor = fps < 40 ? slowFor + 0.5 : 0;
  const i = DETAIL_ORDER.indexOf(ui.detail);
  if (slowFor >= 3 && i < DETAIL_ORDER.length - 1) {
    trial = { from: ui.detail, before: fps, until: clockT + 3 };
    seen = DETAIL_ORDER[i + 1]; setDetail(seen);
    say(`switched to ${seen} detail to keep things smooth`);
    slowFor = 0;
  }
  return fps;
}
