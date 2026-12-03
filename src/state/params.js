// Turns season + weather + time into the numbers the scene uses, and eases them over time
// so switching settings fades smoothly instead of popping.
//
// Time of day: the fixed choices (dawn/day/dusk/night) use a typical sun and moon position.
// "auto" uses the real sun and moon for the visitor's place and time, and blends the
// night / twilight / day looks continuously by how high the sun really is.
import { SEASONS, SP, WP, TP, FIXED_SKY } from '../config/presets.js';
import { clamp, smoothstep } from '../core/utils.js';
import { ui } from './settings.js';
import { sunPosition, moonPosition } from '../world/sun.js';
import { getPlace } from '../world/place.js';
import { autoSeason } from '../world/season.js';
import { live } from '../world/weather.js';

// Seconds since the page loaded; drives every animation.
export let clockT = 0;
export function advanceClock(dt) { clockT += dt; }

// Season: a fixed choice, the demo cycle (30s each), or auto from the real date and place.
let autoS = null, autoSAt = 0;
export function seasonInfo() {
  if (ui.season === 'auto') {
    const now = performance.now();
    if (!autoS || now - autoSAt > 5000) { autoS = autoSeason(new Date(), getPlace().lat); autoSAt = now; }
    return autoS;
  }
  const s = ui.season === 'cycle' ? SEASONS[(Math.floor(clockT / 30) + 1) % 4] : ui.season;
  return { a: s, b: s, t: 0, name: s, label: s };
}
export const activeSeason = () => seasonInfo().name;
export const seasonLabel = () => (ui.season === 'auto' ? seasonInfo().label : activeSeason());

// Weather: a fixed choice, or auto from the live weather (see world/weather.js).
export const activeWeather = () => (ui.weather === 'auto' ? live.kind : ui.weather);
export function weatherLabel() {
  if (ui.weather !== 'auto') return ui.weather;
  if (live.state === 'loading' || live.state === 'idle') return 'checking…';
  if (live.state === 'offline') return 'offline';
  return live.label;
}

// Blend two presets: numbers and colour arrays mix by t.
function mixLook(a, b, t) {
  if (t <= 0 || a === b) return a;
  const o = {};
  for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => v + (b[k][i] - v) * t) : a[k] + (b[k] - a[k]) * t;
  return o;
}
function weatherLook() {
  if (ui.weather !== 'auto') return WP[ui.weather];
  // light rain/snow blend up from cloudy, partly cloudy from clear; real wind speed sets the breeze
  const base = live.kind === 'cloudy' ? WP.clear : WP.cloudy;
  const w = Object.assign({}, mixLook(base, WP[live.kind], live.strength));
  if (live.wind != null) w.wind = live.kind === 'storm' ? Math.max(live.wind, 0.7) : live.wind;
  return w;
}

// The moment the scene shows: now, or the time picked on the preview slider (minutes after midnight).
export function sceneDate() {
  const d = new Date();
  if (ui.preview != null) d.setHours(0, ui.preview, 0, 0);
  return d;
}

// Real sun and moon, recomputed a few times a second (cheap, but no need every frame).
let sky = null, skyAt = 0, skyKey = '';
export function realSky() {
  const now = performance.now(), place = getPlace();
  const key = `${ui.preview}|${place.lat}|${place.lon}`;
  if (!sky || now - skyAt > 250 || key !== skyKey) {
    const date = sceneDate();
    sky = { sun: sunPosition(date, place.lat, place.lon), moon: moonPosition(date, place.lat, place.lon), south: place.lat >= 0 };
    skyAt = now; skyKey = key;
  }
  return sky;
}

// How much of each look applies at a given sun elevation (degrees), from high to low:
//   above 15°  day
//   15° → 4°   day fades into golden hour (blue sky, warm low sun)
//   4° → -2°   golden hour fades into twilight colours as the sun touches the horizon
//   -2° → -10° twilight dims into night
function phaseWeights(el) {
  const w = { day: 0, golden: 0, tw: 0, night: 0 };
  if (el >= 15) w.day = 1;
  else if (el >= 4) { const t = smoothstep(4, 15, el); w.day = t; w.golden = 1 - t; }
  else if (el >= -2) { const t = smoothstep(-2, 4, el); w.golden = t; w.tw = 1 - t; }
  else if (el >= -10) { const t = smoothstep(-10, -2, el); w.tw = t; w.night = 1 - t; }
  else w.night = 1;
  return w;
}

export function activeTime() {
  if (ui.time !== 'auto') return ui.time;
  const { sun } = realSky();
  if (sun.el > 4) return 'day';
  if (sun.el > -8) return sun.morning ? 'dawn' : 'dusk';
  return 'night';
}

function timeLook() {
  if (ui.time !== 'auto') { const f = FIXED_SKY[ui.time]; return { tp: TP[ui.time], sun: f.sun, moon: f.moon, south: true }; }
  const { sun, moon, south } = realSky(), w = phaseWeights(sun.el);
  const tw = TP[sun.morning ? 'dawn' : 'dusk'], tp = {};
  for (const k in TP.day) {
    const n = TP.night[k], t = tw[k], g = TP.golden[k], d = TP.day[k];
    tp[k] = Array.isArray(d)
      ? d.map((_, i) => n[i] * w.night + t[i] * w.tw + g[i] * w.golden + d[i] * w.day)
      : n * w.night + t * w.tw + g * w.golden + d * w.day;
  }
  return { tp, sun, moon, south };
}

// Sky position -> screen. The viewer faces the equator (south in the northern hemisphere), so the
// sun rises on the left, is highest near the middle at noon, and sets on the right.
function skyToScreen(az, el, south) {
  const rel = south ? az - 180 : -(((az + 180) % 360) - 180);
  return { x: 0.5 + clamp(rel / 95, -1.3, 1.3) * 0.42, y: 0.45 - el / 50 * 0.5 };
}

function targets() {
  const si = seasonInfo(), sn = si.name, s = mixLook(SP[si.a], SP[si.b], si.t), w = weatherLook();
  const winter = (si.a === 'winter' ? 1 - si.t : 0) + (si.b === 'winter' ? si.t : 0); // how wintry, 0..1
  const { tp, sun, moon, south } = timeLook();
  const T = Object.assign({}, s, w, tp);
  // a few winter flurries even when it isn't snowing, unless the weather is live (then it's real)
  T.snow = clamp(w.snow + (ui.weather !== 'auto' && !w.rain ? 0.18 * winter : 0), 0, 1);
  T.snowCover = w.snow * (0.45 + 0.5 * winter);
  T.mtnSnow = clamp(s.mtnSnow + w.snow * 0.4, 0, 1);
  T.winter = winter; // the rainy window frosts over in winter
  T.fireflies = s.ff * tp.night * (1 - w.rain) * (1 - w.snow);
  T.lights = ui.lights ? tp.lightsAuto : 0;
  T.leaves = s.leaves * (0.4 + w.wind * 1.2) + s.foliage * w.wind * w.wind * 0.3;
  T.petals = s.petals * (0.5 + w.wind);
  T.birds = s.birds * (1 - tp.night) * (1 - w.rain) * (1 - w.clouds * 0.6) * (1 - w.fog * 0.7);
  // sun: screen position, height, and the direction light comes from (screen space, y down)
  const sp = skyToScreen(sun.az, sun.el, south);
  T.sunP = sp.x; T.sunV = sp.y; T.sunEl = clamp(sun.el, -20, 90);
  const dx = (sp.x - 0.5) * 2, dy = -(0.35 + Math.max(sun.el, -5) / 35), n = Math.hypot(dx, dy) || 1;
  T.sunDirX = dx / n; T.sunDirY = dy / n;
  T.rays = s.rays * tp.sunVis * (1 - w.clouds * 0.92) * (1 - w.gloom) * smoothstep(-1, 4, sun.el) * (0.35 + 0.65 * smoothstep(3, 15, sun.el));
  // moon: real position and phase; hidden while below the horizon
  const mp = skyToScreen(moon.az, moon.el, south);
  T.moonP = mp.x; T.moonV = Math.max(0.07, mp.y); T.moonUp = smoothstep(-2, 4, moon.el); T.moonPhase = moon.phase;
  return T;
}

// Most values ease over ~1.3s. Vines take longer, so a new season grows in over several seconds.
const SLOW = { strand: 3.5, strandLen: 3.5, leaves: 5 }; // leaves = falling leaves: keep falling while the crown empties
// Leafiness moves at a steady rate instead of easing: the leaf clumps switch on and off at
// thresholds that sit close together, so a fast-then-slow ease made almost every leaf drop
// in the first half second of autumn -> winter. Rates are per second [growing, falling]:
// bare -> full spring in ~4s, leaf fall over ~6s, each with a short soft landing.
const RATE = { foliage: [0.22, 0.125] };

// P holds the live, eased values that the renderer reads every frame.
export let P = null;
export function stepParams(dt, instant) {
  const T = targets();
  if (!P || instant) { P = {}; for (const k in T) P[k] = Array.isArray(T[k]) ? T[k].slice() : T[k]; return; }
  for (const key in T) {
    const tv = T[key];
    if (RATE[key]) { const d = tv - P[key], r = RATE[key][d > 0 ? 0 : 1] * dt * Math.min(1, 0.25 + Math.abs(d) * 6); P[key] += Math.abs(d) <= r ? d : Math.sign(d) * r; continue; }
    const k = 1 - Math.exp(-dt / (SLOW[key] || 1.3));
    if (Array.isArray(tv)) { const a = P[key]; for (let i = 0; i < tv.length; i++) a[i] += (tv[i] - a[i]) * k; }
    else if (typeof tv === 'number') P[key] += (tv - P[key]) * k;
  }
}
