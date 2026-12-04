// Pointer, keyboard and window events: idle auto-hide, first-tap audio start,
// taps on the scene (each scene decides what a tap does), shortcuts and debounced resize.
import { OPTIONS } from '../config/presets.js';
import { ui } from '../state/settings.js';
import { canvas } from '../render/gl.js';
import { resize } from '../render/renderer.js';
import { Sound } from '../audio/index.js';
import { choose, toggle, refresh } from './dock.js';
import { $ } from './dom.js';
import { toggleSettings, closeSettings, settingsOpen } from './settings-sheet.js';
import { toggleGallery, closeGallery, galleryOpen } from './gallery.js';
import { bindFraming } from '../scenes/photo/gestures.js';
import { isPhoto, current, onScene } from '../scenes/index.js';
import { store } from '../core/storage.js';
import { clockT } from '../state/params.js';
import { toast } from './hud.js';
import { PHOTO_OFF } from './dock.js';

// Hide the panel and cursor after a few seconds without input.
let idleT = null;
export function wake() {
  document.body.classList.remove('idle');
  clearTimeout(idleT);
  idleT = setTimeout(() => document.body.classList.add('idle'), 3800);
}

// Browsers only allow audio after a user gesture, so any click/tap/key (panel buttons
// included) resumes it if autoplay was blocked on load.
function firstGesture() {
  if (Sound.running || Sound.state.muted || !(Sound.state.music || Sound.state.amb)) return;
  Sound.start();
}

// Keep the "click to start" prompt in sync with whether sound is actually playing.
export function syncAudioPrompt() {
  const want = (Sound.state.music || Sound.state.amb) && !Sound.state.muted;
  const waiting = want && !Sound.running;
  $('hint').textContent = (matchMedia('(pointer: coarse)').matches ? '♪ tap' : '♪ click') + ' anywhere to start the music';
  $('hint').classList.toggle('gone', !waiting);
  document.body.classList.toggle('audio-on', !waiting);
  refresh();
}

// (frame is cycled with the panel picker; it has no shortcut)
const cycle = key => { const o = OPTIONS[key].map(x => x[0]); choose(key, o[(o.indexOf(ui[key]) + 1) % o.length]); };

// Fullscreen. Normally the browser grabs Esc to leave fullscreen before the page sees it.
// Chrome and Edge let a page "keyboard lock" Esc while fullscreen, so Esc can close Settings
// first and exit fullscreen on the next press. Other browsers keep their own Esc behaviour.
async function enterFullscreen() {
  const el = document.documentElement;
  if (!el.requestFullscreen) return;
  try { await el.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { return; }
  try { await navigator.keyboard?.lock?.(['Escape']); } catch (e) { /* not supported */ }
}
function exitFullscreen() { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
const toggleFullscreen = () => (document.fullscreenElement ? exitFullscreen() : enterFullscreen());

// Space/Enter on a focused button should press that button, not trigger a shortcut.
const isControl = el => !!el && el.closest && !!el.closest('button, input, select, textarea, a, [contenteditable], [role=slider]');

function onKey(e) {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') { if (galleryOpen()) closeGallery(); else if (settingsOpen()) closeSettings(); else exitFullscreen(); return; }
  if ((k === ' ' || k === 'enter') && isControl(e.target)) return;
  if (k === ',') { closeGallery(); toggleSettings(); }
  else if (k === 'g') { closeSettings(); toggleGallery(); }
  else if (k === 'h') { closeSettings(); closeGallery(); document.body.classList.toggle('zen'); }
  else if (k === 'f') toggleFullscreen();
  else if (k === ' ') { e.preventDefault(); current().space?.(); } // push the swing, switch the lamp...
  else if (k === 's' || k === 'w' || k === 't') {
    if (isPhoto()) toast(PHOTO_OFF, 3600);
    else cycle({ s: 'season', w: 'weather', t: 'time' }[k]);
  }
  else if (k === 'd') cycle('mode');
  else if (k === 'm') toggle('mute');
  else if (k === 'v') cycle('vibe');
}

// The first time someone sees a built-in scene, say what they can tap (once per scene, and
// not if they've already found it). Waits until the "click to start the music" hint has gone.
let tipT = null;
const tipKey = () => 'tip:' + current().id;
function tipSeen() { clearTimeout(tipT); if (current().tip) store.set(tipKey(), true); }
function sceneTip() {
  clearTimeout(tipT);
  const s = current();
  if (!s.tip || store.get(tipKey(), false)) return;
  tipT = setTimeout(function show() {
    if (current() !== s || store.get(tipKey(), false)) return;
    if (!document.body.classList.contains('audio-on') || settingsOpen() || galleryOpen()) { tipT = setTimeout(show, 3000); return; }
    store.set(tipKey(), true);
    toast(matchMedia('(pointer: coarse)').matches ? s.tip.replace('click', 'tap') : s.tip, 5200);
  }, 6000);
}

export function bindInput() {
  ['pointermove', 'pointerdown', 'keydown', 'touchstart'].forEach(e => window.addEventListener(e, wake, { passive: true }));
  // capture phase so it runs before any button handler; these are the events browsers accept
  for (const ev of ['pointerdown', 'pointerup', 'keydown', 'touchend']) window.addEventListener(ev, firstGesture, true);
  Sound.onChange(syncAudioPrompt);
  window.addEventListener('keydown', onKey);
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) navigator.keyboard?.unlock?.(); });
  // tap the scene: the scene decides (push the swing, the lamp, the cat, the glass...);
  // photos are framed by dragging instead (scenes/photo/gestures.js)
  canvas.addEventListener('pointerdown', e => {
    if (current().tap?.(e.clientX / window.innerHeight, e.clientY / window.innerHeight, clockT)) tipSeen();
  });
  // a hand over things that do something when tapped (scenes without hover() take a tap anywhere)
  canvas.addEventListener('pointermove', e => {
    const h = current().hover;
    document.body.classList.toggle('no-tap', !!h && !h(e.clientX / window.innerHeight, e.clientY / window.innerHeight));
  });
  onScene(what => { if (what === 'scene') { document.body.classList.remove('no-tap'); sceneTip(); } });
  sceneTip();
  bindFraming();
  let resizeT = null;
  window.addEventListener('resize', () => { clearTimeout(resizeT); resizeT = setTimeout(resize, 160); });
}
