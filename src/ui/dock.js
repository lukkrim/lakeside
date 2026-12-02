// The control panel: season / weather / time / view / sound buttons.
import { OPTIONS, ACCENT } from '../config/presets.js';
import { store } from '../core/storage.js';
import { ui } from '../state/settings.js';
import { activeSeason, activeTime } from '../state/params.js';
import { resize } from '../render/renderer.js';
import { Sound } from '../audio/index.js';
import { $ } from './dom.js';
import { updateSunPanel, bindSunPanel } from './sun-panel.js';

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
  Sound.state.music = store.get('music', true); Sound.state.amb = store.get('amb', true);
  Sound.setVibe(ui.vibe);
  bindSunPanel();
}
export function choose(key, val) {
  if (key === 'vibe') pickVibe(val);
  if (ui[key] === val) return;
  ui[key] = val; store.set(key, val);
  if (key === 'detail') { resize(); }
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
  document.querySelectorAll('[data-toggle]').forEach(b => b.setAttribute('aria-pressed', String(tg[b.dataset.toggle])));
  const s = activeSeason(), tm = activeTime();
  const when = ui.time !== 'auto' ? tm : ui.preview == null ? 'auto ' + tm : `preview ${tm}`;
  $('dock-summary').textContent = `${ui.season === 'cycle' ? '↻ ' + s : s} · ${ui.weather} · ${when}`;
  document.documentElement.style.setProperty('--accent', ACCENT[s]);
  updateSunPanel();
  lastSeasonShown = s;
}
