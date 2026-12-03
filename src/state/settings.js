// The user's choices from the control panel, restored from localStorage.
import { OPTIONS } from '../config/presets.js';
import { store } from '../core/storage.js';

const pick = (k, v, d) => OPTIONS[k].some(o => o[0] === v) ? v : d;
// 12- or 24-hour clock: the system's own preference until the visitor picks one
const sysClock = (() => { try { return new Intl.DateTimeFormat([], { hour: 'numeric' }).resolvedOptions().hour12 === false ? '24h' : '12h'; } catch (e) { return '12h'; } })();
export const ui = {
  season: pick('season', store.get('season', 'auto'), 'auto'),
  weather: pick('weather', store.get('weather', 'auto'), 'auto'),
  time: pick('time', store.get('time', 'auto'), 'auto'),
  mode: pick('mode', store.get('mode', 'dots'), 'dots'),
  detail: pick('detail', store.get('detail', 'normal'), 'normal'),
  vibe: pick('vibe', store.get('vibe', 'cozy'), 'cozy'),
  lights: store.get('lights', true) !== false,
  clock: pick('clock', store.get('clock', sysClock), sysClock),
  fps: store.get('fps', false) === true, // show the fps counter next to the clock
  scene: String(store.get('scene', 'lake') || 'lake'), // 'lake' or a photo id (see photo/scene.js)
  frame: 'fill', // the current photo's framing (fill / fit); saved with the photo, not here
  preview: null, // minutes after midnight while scrubbing the sun preview; null = live (not saved)
};
