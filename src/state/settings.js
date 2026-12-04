// The user's choices from the control panel, restored from localStorage.
//
// Two kinds:
//   - the look of a scene (season, weather, time, vibe, fairy lights): each scene remembers its
//     own, saved as "look:<scene>" (photos share one, "look:photo"), so switching scenes brings
//     back how you left that one;
//   - everything else (style, detail, clock, flashing, battery saver, fps counter, sound): the
//     same in every scene.
import { OPTIONS } from '../config/presets.js';
import { store } from '../core/storage.js';

const pick = (k, v, d) => OPTIONS[k].some(o => o[0] === v) ? v : d;
// 12- or 24-hour clock: the system's own preference until the visitor picks one
const sysClock = (() => { try { return new Intl.DateTimeFormat([], { hour: 'numeric' }).resolvedOptions().hour12 === false ? '24h' : '12h'; } catch (e) { return '12h'; } })();
export const ui = {
  // the look: filled in for the showing scene by useLook()
  season: 'auto', weather: 'auto', time: 'auto', vibe: 'cozy', lights: true,
  mode: pick('mode', store.get('mode', 'dots'), 'dots'),
  detail: pick('detail', store.get('detail', 'normal'), 'normal'),
  clock: pick('clock', store.get('clock', sysClock), sysClock),
  fps: store.get('fps', false) === true, // show the fps counter next to the clock
  // lightning glows softly instead of flashing; on by default if the system asks for less motion
  calm: store.get('calm', matchMedia('(prefers-reduced-motion: reduce)').matches) === true,
  saver: store.get('saver', true) !== false, // 30 fps while the panel is hidden (main.js)
  scene: String(store.get('scene', 'lake') || 'lake'), // a built-in scene's id or a photo id (see scenes/index.js)
  frame: 'fill', // the current photo's framing (fill / fit); saved with the photo, not here
  preview: null, // minutes after midnight while scrubbing the sun preview; null = live (not saved)
};

export const LOOK = ['season', 'weather', 'time', 'vibe', 'lights'];

// Load a scene's look into ui. defaults: that scene's starting look. Before looks were saved
// per scene there was only one, so the lakeside takes over those old settings once.
export function loadLook(key, defaults) {
  const saved = store.get('look:' + key, null);
  for (const k of LOOK) {
    let v = saved ? saved[k] : undefined;
    if (v === undefined && key === 'lake') v = store.get(k, undefined);
    if (v === undefined) v = defaults[k];
    ui[k] = k === 'lights' ? v !== false : pick(k, v, defaults[k]);
  }
  if (!saved) saveLook(key);
  ui.preview = null;
}
export function saveLook(key) {
  const o = {}; for (const k of LOOK) o[k] = ui[k];
  store.set('look:' + key, o);
}
