// The control panel (season / weather / time / vibe pickers) plus the toggles and options that
// live in the settings sheet; pickers and switches anywhere are wired here.
import { ACCENT } from '../config/presets.js';
import { store } from '../core/storage.js';
import { ui } from '../state/settings.js';
import { activeSeason, activeTime, seasonLabel, weatherLabel } from '../state/params.js';
import { refreshWeather, onWeather } from '../world/weather.js';
import { resize } from '../render/renderer.js';
import { Sound } from '../audio/index.js';
import { $ } from './dom.js';
import { updateSunPanel, bindSunPanel, updatePlace } from './sun-panel.js';
import { bindSettings } from './settings-sheet.js';
import { buildPickers, refreshPickers, setPickerOff, setSwitchOff } from './pickers.js';
import { isPhoto, scene, onScene, setFit } from '../photo/scene.js';
import { bindGallery, sceneName } from './gallery.js';
import { toast } from './hud.js';

// Photos are shown as they are: the lake's season, weather, time of day, fairy lights and
// nature sounds don't apply to them. Music keeps playing.
export const PHOTO_OFF = 'photos are shown as they are. season, weather and time of day only change the lakeside';
const LAKE_ONLY = ['season', 'weather', 'time'];

// What a picker shows: on auto, also what auto resolved to ("auto · early winter").
function pickLabel(key, val, label) {
  if (LAKE_ONLY.includes(key) && isPhoto()) return 'off for photos';
  if (val !== 'auto') return val === 'cycle' ? `↻ cycle · ${activeSeason()}` : label;
  if (key === 'season') return `auto · ${seasonLabel()}`;
  if (key === 'weather') return `auto · ${weatherLabel()}`;
  if (key === 'time') return `auto · ${ui.preview == null ? activeTime() : 'preview'}`;
  return label;
}

const dock = () => $('dock');
export function buildDock() {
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
  buildPickers(choose, toggle, pickLabel, key => { if (LAKE_ONLY.includes(key)) toast(PHOTO_OFF, 3600); });
  bindGallery();
  onScene(sceneChanged);
  Sound.setVibe(ui.vibe);
  bindSunPanel(placeChanged);
  bindSettings();
  updatePlace();
  // live weather: check now, then every minute (it only asks Open-Meteo every 30 minutes)
  onWeather(refresh);
  const checkWeather = () => { if (ui.weather === 'auto' && !document.hidden && !isPhoto()) refreshWeather(); }; // (not needed for a photo)
  checkWeather(); setInterval(checkWeather, 60e3);
  document.addEventListener('visibilitychange', checkWeather);
  checkWeatherNow = checkWeather;
}
let checkWeatherNow = () => {};

// A new scene is showing. The first time someone opens a photo, say why season is greyed out.
function sceneChanged(what) {
  if (what === 'scene' && !isPhoto()) checkWeatherNow(); // back on the lake: catch up on the weather
  if (isPhoto() && !store.get('photoNote', false)) { store.set('photoNote', true); setTimeout(() => toast(PHOTO_OFF, 5200), 500); }
  refresh();
}
function placeChanged() { checkWeatherNow(); refresh(); }

let resizeT = null;
export function choose(key, val) {
  if (key === 'vibe') pickVibe(val);
  if (ui[key] === val) return;
  // framing belongs to the photo, not to the visitor's general settings
  if (key === 'frame') { ui.frame = val; setFit(val === 'fit'); refresh(); return; }
  ui[key] = val; store.set(key, val);
  // rebuilding the grid takes a moment, so wait until the arrows stop being pressed
  if (key === 'detail') { clearTimeout(resizeT); resizeT = setTimeout(resize, 140); }
  if (key === 'time' && val !== 'auto') ui.preview = null; // leaving auto ends any preview
  if (key === 'weather' && val === 'auto') checkWeatherNow();
  refresh();
}
// Choosing a vibe means "I want to hear this", so it also turns the music on.
function pickVibe(val) {
  Sound.start();
  Sound.setVibe(val);
  if (!Sound.state.music) { Sound.setMusic(true); store.set('music', true); }
}
export function toggle(name) {
  if (isPhoto() && (name === 'lights' || name === 'amb')) {
    toast(name === 'lights' ? 'fairy lights hang on the lakeside tree, so they’re off for photos' : 'ambience is the lake’s nature sounds, so it’s off for photos. music still plays', 3600);
    return;
  }
  if (name === 'lights') { ui.lights = !ui.lights; store.set('lights', ui.lights); }
  if (name === 'fps') { ui.fps = !ui.fps; store.set('fps', ui.fps); }
  if (name === 'music') { Sound.start(); Sound.setMusic(!Sound.state.music); store.set('music', Sound.state.music); }
  if (name === 'amb') { Sound.start(); Sound.setAmb(!Sound.state.amb); store.set('amb', Sound.state.amb); }
  if (name === 'mute') { Sound.setMuted(!Sound.state.muted); store.set('muted', Sound.state.muted); if (!Sound.state.muted) Sound.start(); }
  refresh();
}
// Last summary painted into the panel; main.js refreshes when it would change.
export let lastSeasonShown = '';
export function refresh() {
  const photo = isPhoto();
  // fairy lights and ambience read "off" on a photo, without changing the visitor's choice
  const tg = { music: Sound.state.music, amb: Sound.state.amb && !photo, lights: ui.lights && !photo, fps: ui.fps };
  Sound.holdAmb(photo);
  $('c-fps').hidden = !ui.fps;
  const m = $('mute-btn'), muted = Sound.state.muted;
  m.setAttribute('aria-pressed', String(muted));
  m.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute all sound');
  m.title = muted ? 'Unmute (M)' : 'Mute (M)';
  const s = activeSeason(), tm = activeTime();
  const when = ui.preview == null ? tm : `preview ${tm}`;
  const sl = ui.season === 'cycle' ? '↻ ' + s : ui.season === 'auto' ? seasonLabel() : s;
  $('dock-summary').textContent = photo ? `your photo · ${sceneName()}` : `${sl} · ${ui.weather === 'auto' ? weatherLabel() : ui.weather} · ${when}`;
  // photos take their accent colour from the photo itself
  document.documentElement.style.setProperty('--accent', photo && scene.rec ? scene.rec.accent : ACCENT[s]);
  $('scene-name').textContent = sceneName();
  $('frame-row').hidden = $('frame-hint').hidden = !photo;
  for (const k of LAKE_ONLY) setPickerOff(k, photo, 'Photos are shown as they are; this only changes the lakeside');
  setSwitchOff('lights', photo, 'Off for photos: the lights hang on the lakeside tree');
  setSwitchOff('amb', photo, 'Off for photos: these are the lake’s nature sounds');
  refreshPickers(tg);
  updateSunPanel();
  if (photo) $('sun-group').hidden = true;
  lastSeasonShown = s;
}
