// Entry point: boots everything and runs the frame loop.
import { gl } from './render/gl.js';
import { initRenderer, resize, draw } from './render/renderer.js';
import { ui } from './state/settings.js';
import { DETAIL_ORDER } from './config/presets.js';
import { P, clockT, advanceClock, stepParams, activeSeason } from './state/params.js';
import { stepSwing, stepBirds, stepLightning } from './world/dynamics.js';
import { buildDock, refresh, lastSeasonShown } from './ui/dock.js';
import { updateHud, toast } from './ui/hud.js';
import { bindInput, wake, syncAudioPrompt } from './ui/input.js';
import { Sound } from './audio/index.js';
import { initAutoplayTip } from './ui/autoplay-tip.js';
import { showScene, stepFade, onScene, LAKE } from './photo/scene.js';
import { syncFraming } from './ui/framing.js';

if (!gl) {
  document.getElementById('nogl').hidden = false;
  document.getElementById('dock').style.display = 'none';
} else {
  initRenderer();
  buildDock();
  resize();
  // the scene swaps while the picture is dark, so jump straight to the new look then
  onScene(what => { if (what === 'scene') { stepParams(0, true); syncFraming(); } });
  // reopen the photo the visitor was looking at last time (the lake if it's gone)
  if (ui.scene !== LAKE) showScene(ui.scene, { instant: true });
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

let last = performance.now(), hudT = 0, fpsAcc = 0, fpsN = 0, fps = 60, slowFor = 0;
let detailSeen = ui.detail, graceUntil = 3; // seconds on the scene clock

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000; last = now;
  if (dt > 0.1) dt = 0.1; // tab was hidden; don't jump
  advanceClock(dt);
  stepParams(dt);
  stepSwing(dt, clockT);
  stepBirds(dt);
  stepLightning(dt);
  stepFade(dt);
  Sound.update(P, dt);
  draw(clockT);
  guardSmoothness(dt);

  hudT += dt;
  if (hudT > 0.15) {
    hudT = 0;
    if (activeSeason() !== lastSeasonShown || ui.time === 'auto') refresh();
    updateHud(fps);
  }
}

// If the machine can't hold ~40fps, step detail down one level at a time so it never feels janky.
// Each change (by the user or by us) gets a few seconds' grace while the scene rebuilds.
function guardSmoothness(dt) {
  if (ui.detail !== detailSeen) { detailSeen = ui.detail; graceUntil = clockT + 3; slowFor = 0; }
  fpsAcc += dt; fpsN++;
  if (fpsAcc <= 0.5) return;
  fps = Math.round(fpsN / fpsAcc); fpsAcc = 0; fpsN = 0;
  if (clockT < graceUntil || document.hidden) { slowFor = 0; return; }
  slowFor = fps < 40 ? slowFor + 0.5 : 0;
  const i = DETAIL_ORDER.indexOf(ui.detail);
  if (slowFor >= 2.5 && i < DETAIL_ORDER.length - 1) {
    ui.detail = DETAIL_ORDER[i + 1];
    resize(); refresh();
    toast(`switched to ${ui.detail} detail to keep things smooth`);
  }
}
