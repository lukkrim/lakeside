// Entry point: boots everything and runs the frame loop.
import { gl } from './render/gl.js';
import { initRenderer, resize, draw } from './render/renderer.js';
import { ui } from './state/settings.js';
import { P, clockT, advanceClock, stepParams, activeSeason } from './state/params.js';
import { stepLightning } from './world/lightning.js';
import { buildDock, refresh, lastSeasonShown } from './ui/dock.js';
import { updateHud, toast } from './ui/hud.js';
import { bindInput, wake, syncAudioPrompt } from './ui/input.js';
import { Sound } from './audio/index.js';
import { initAutoplayTip } from './ui/autoplay-tip.js';
import { showScene, stepFade, onScene, isPhoto, current, scene, useLook } from './scenes/index.js';
import { guardSmoothness, pauseGuard } from './render/smoothness.js';
import { settingsOpen } from './ui/settings-sheet.js';
import { galleryOpen } from './ui/gallery.js';
import { syncFraming } from './scenes/photo/gestures.js';

if (!gl) {
  document.getElementById('nogl').hidden = false;
  document.getElementById('dock').style.display = 'none';
} else {
  useLook(ui.scene); // the showing scene's own season, weather, time, vibe and lights
  initRenderer();
  buildDock();
  resize();
  // the scene swaps while the picture is dark, so jump straight to the new look then
  onScene(what => { if (what === 'scene') { stepParams(0, true); syncFraming(); pauseGuard(3); } });
  // reopen the photo the visitor was looking at last time (the lake if it's gone)
  if (isPhoto()) showScene(ui.scene, { instant: true });
  stepParams(0, true);
  refresh();
  bindInput();
  wake();
  // Try to play straight away; if the browser blocks autoplay, the prompt shows until the first gesture.
  if (Sound.state.music || Sound.state.amb) Sound.start();
  syncAudioPrompt();
  initAutoplayTip();
  requestAnimationFrame(frame);
}

let last = performance.now(), hudT = 0, fps = 60, saving = false;
const setDetail = d => { ui.detail = d; resize(); refresh(); };

// Battery saver: people leave this open for hours, often on a laptop. Once the panel has faded
// out (a few seconds without input), draw 30 frames a second instead of 60 or more: everything
// here moves slowly, so it looks the same for about half the work. Any input brings back the
// full rate. (The smoothness guard doesn't judge the capped frames.)
const dockEl = document.getElementById('dock');
const SAVER_MS = 1000 / 30 - 4; // a little under 33 ms, so a 60 Hz screen draws every other frame

function frame(now) {
  requestAnimationFrame(frame);
  const save = ui.saver && document.body.classList.contains('idle') && !settingsOpen() && !galleryOpen() && !dockEl.matches(':hover, :focus-within');
  if (save !== saving) { saving = save; pauseGuard(2); }
  if (save && now - last < SAVER_MS) return;
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.1) dt = 0.1; // tab was hidden; don't jump
  advanceClock(dt);
  stepParams(dt);
  current().step?.(dt, clockT);
  stepLightning(dt, !isPhoto()); // (no lightning over a photo)
  stepFade(dt);
  Sound.update(P, dt);
  draw(clockT);
  fps = guardSmoothness(dt, saving || settingsOpen() || galleryOpen() || scene.fade < 1, setDetail, toast);

  hudT += dt;
  if (hudT > 0.15) {
    hudT = 0;
    if (activeSeason() !== lastSeasonShown || ui.time === 'auto') refresh();
    updateHud(fps, saving);
  }
}
