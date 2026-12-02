// The user's choices from the control panel, restored from localStorage.
import { OPTIONS } from '../config/presets.js';
import { store } from '../core/storage.js';

const pick = (k, v, d) => OPTIONS[k].some(o => o[0] === v) ? v : d;
export const ui = {
  season: pick('season', store.get('season', 'summer'), 'summer'),
  weather: pick('weather', store.get('weather', 'clear'), 'clear'),
  time: pick('time', store.get('time', 'day'), 'day'),
  mode: pick('mode', store.get('mode', 'dots'), 'dots'),
  detail: pick('detail', store.get('detail', 'normal'), 'normal'),
  vibe: pick('vibe', store.get('vibe', 'cozy'), 'cozy'),
  lights: store.get('lights', true) !== false,
  preview: null, // minutes after midnight while scrubbing the sun preview; null = live (not saved)
};
