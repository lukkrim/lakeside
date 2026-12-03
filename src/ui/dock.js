// The control panel (season / weather / time / vibe) plus the toggles and options that
// live in the settings sheet; buttons anywhere with data-key / data-toggle are wired here.
import { OPTIONS, ACCENT } from '../config/presets.js';
import { store } from '../core/storage.js';
import { ui } from '../state/settings.js';
import { activeSeason, activeTime } from '../state/params.js';
import { resize } from '../render/renderer.js';
import { Sound } from '../audio/index.js';
import { $ } from './dom.js';
import { updateSunPanel, bindSunPanel } from './sun-panel.js';
import { bindSettings } from './settings-sheet.js';
import { buildPickers, refreshPickers } from './pickers.js';

const dock = () => $('dock');
export function buildDock() {
  document.querySelectorAll('.seg[data-key]').forEach(seg => {
    const key = seg.dataset.key;
    OPTIONS[key].forEach(([val, label, tip]) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.dataset.val = val;
      if (tip) b.title = tip;
      b.addEventListener('click', () => choose(key, val));
      seg.appendChild(b);
    });
  });
  document.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', () => toggle(b.dataset.toggle)));
  $('dock-head').addEventListener('click', () => {
    dock().classList.toggle('collapsed');
    $('dock-head').setAttribute('aria-expanded', String(!dock().classList.contains('collapsed')));
    store.set('collapsed', dock().classList.contains('collapsed'));
  });
  if (store.get('collapsed', window.innerWidth < 620)) { dock().classList.add('collapsed'); $('dock-head').setAttribute('aria-expanded', 'false'); }
  const vol = $('vol'); vol.value = store.get('vol', 0.6); Sound.setVol(+vol.value);
  vol.addEventListener('input', () => { Sound.setVol(+vol.value); store.set('vol', +vol.value); });
  Sound.state.music = store.get('music', true); Sound.state.amb = store.get('amb', true); Sound.state.muted = store.get('muted', false);
  $('mute-btn').addEventListener('click', () => toggle('mute'));
  buildPickers(choose, toggle);
  Sound.setVibe(ui.vibe);
  bindSunPanel();
  bindSettings();
}
let resizeT = null;
export function choose(key, val) {
  if (key === 'vibe') pickVibe(val);
  if (ui[key] === val) return;
  ui[key] = val; store.set(key, val);
  // rebuilding the grid takes a moment, so wait until the arrows stop being pressed
  if (key === 'detail') { clearTimeout(resizeT); resizeT = setTimeout(resize, 140); }
  if (key === 'time' && val !== 'auto') ui.preview = null; // leaving auto ends any preview
  refresh();
}
// Choosing a vibe means "I want to hear this", so it also turns the music on.
function pickVibe(val) {
  Sound.start();
  Sound.setVibe(val);
  if (!Sound.state.music) { Sound.setMusic(true); store.set('music', true); }
}
export function toggle(name) {
  if (name === 'lights') { ui.lights = !ui.lights; store.set('lights', ui.lights); }
  if (name === 'music') { Sound.start(); Sound.setMusic(!Sound.state.music); store.set('music', Sound.state.music); }
  if (name === 'amb') { Sound.start(); Sound.setAmb(!Sound.state.amb); store.set('amb', Sound.state.amb); }
  if (name === 'mute') { Sound.setMuted(!Sound.state.muted); store.set('muted', Sound.state.muted); if (!Sound.state.muted) Sound.start(); }
  refresh();
}
// Last season painted into the panel; main.js refreshes when the cycle moves on.
export let lastSeasonShown = '';
export function refresh() {
  document.querySelectorAll('.seg[data-key]').forEach(seg => {
    const key = seg.dataset.key;
    seg.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.val === ui[key])));
  });
  const tg = { music: Sound.state.music, amb: Sound.state.amb, lights: ui.lights };
  document.querySelectorAll('[data-toggle]:not(.switch)').forEach(b => b.setAttribute('aria-pressed', String(tg[b.dataset.toggle])));
  refreshPickers(tg);
  const m = $('mute-btn'), muted = Sound.state.muted;
  m.setAttribute('aria-pressed', String(muted));
  m.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute all sound');
  m.title = muted ? 'Unmute (M)' : 'Mute (M)';
  const s = activeSeason(), tm = activeTime();
  const when = ui.time !== 'auto' ? tm : ui.preview == null ? 'auto ' + tm : `preview ${tm}`;
  $('dock-summary').textContent = `${ui.season === 'cycle' ? '↻ ' + s : s} · ${ui.weather} · ${when}`;
  document.documentElement.style.setProperty('--accent', ACCENT[s]);
  updateSunPanel();
  lastSeasonShown = s;
}
