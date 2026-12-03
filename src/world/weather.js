// "auto" weather: the real current weather where the visitor is, from Open-Meteo
// (https://open-meteo.com, free, no key). The only thing sent is the rough place the scene
// already uses for the sun: the time zone's city, or the visitor's location rounded to ~10 km
// if they chose to share it. Refreshed every 30 minutes; the last result is kept in this
// browser so a reload doesn't need to ask again. If the request fails, the last known
// weather stays (or clear skies if there is none yet) and it tries again in 5 minutes.
import { store } from '../core/storage.js';
import { getPlace } from './place.js';

const FRESH = 30 * 60e3, RETRY = 5 * 60e3, KEEP = 6 * 3600e3;

// WMO weather code -> [scene weather, strength 0..1, label]. Strength blends from a milder
// base look (clear for cloud, cloudy for rain/snow) so drizzle isn't a downpour.
const CODES = {
  0: ['clear', 1, 'clear'], 1: ['clear', 1, 'mostly clear'], 2: ['cloudy', 0.5, 'partly cloudy'], 3: ['cloudy', 1, 'overcast'],
  45: ['fog', 1, 'fog'], 48: ['fog', 1, 'freezing fog'],
  51: ['rain', 0.35, 'drizzle'], 53: ['rain', 0.45, 'drizzle'], 55: ['rain', 0.55, 'heavy drizzle'],
  56: ['rain', 0.45, 'freezing drizzle'], 57: ['rain', 0.6, 'freezing drizzle'],
  61: ['rain', 0.55, 'light rain'], 63: ['rain', 0.8, 'rain'], 65: ['rain', 1, 'heavy rain'],
  66: ['rain', 0.6, 'freezing rain'], 67: ['rain', 0.9, 'freezing rain'],
  71: ['snow', 0.5, 'light snow'], 73: ['snow', 0.8, 'snow'], 75: ['snow', 1, 'heavy snow'], 77: ['snow', 0.4, 'snow grains'],
  80: ['rain', 0.6, 'showers'], 81: ['rain', 0.85, 'showers'], 82: ['rain', 1, 'heavy showers'],
  85: ['snow', 0.65, 'snow showers'], 86: ['snow', 1, 'heavy snow showers'],
  95: ['storm', 1, 'thunderstorm'], 96: ['storm', 1, 'thunderstorm, hail'], 99: ['storm', 1, 'thunderstorm, hail'],
};

// What the scene uses: kind (a WP preset), strength, wind (0..1 or null), label, and state.
export const live = { kind: 'clear', strength: 1, wind: null, label: '', state: 'idle', at: 0 };
const listeners = [];
export const onWeather = cb => listeners.push(cb);

function apply(r) {
  const [kind, strength, label] = CODES[r.code] || ['cloudy', 1, 'cloudy'];
  Object.assign(live, { kind, strength, label, wind: Number.isFinite(r.kmh) ? Math.min(1, 0.08 + r.kmh / 35) : null, at: r.at });
}

const near = (a, b) => a && b && Math.abs(a.lat - b.lat) < 0.05 && Math.abs(a.lon - b.lon) < 0.05;
let busy = false, nextTry = 0, lastKey = '';

// Call often (it decides itself whether a request is due). Only used while weather is on auto.
export async function refreshWeather() {
  const place = getPlace(), now = Date.now(), key = `${place.lat},${place.lon}`;
  if (key !== lastKey) { lastKey = key; nextTry = 0; } // moved (e.g. shared location): ask right away
  if (busy || now < nextTry) return;
  const cached = store.get('wx', null);
  if (cached && near(cached, place) && now - cached.at < KEEP && live.at !== cached.at) { apply(cached); live.state = 'ok'; listeners.forEach(cb => cb()); }
  if (cached && near(cached, place) && now - cached.at < FRESH) { nextTry = cached.at + FRESH; return; }

  busy = true; if (live.state === 'idle') live.state = 'loading';
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${place.lat.toFixed(1)}&longitude=${place.lon.toFixed(1)}&current=weather_code,wind_speed_10m`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(res.status);
    const c = (await res.json()).current;
    if (!c || !Number.isFinite(c.weather_code)) throw new Error('no data');
    const r = { lat: place.lat, lon: place.lon, code: c.weather_code, kmh: c.wind_speed_10m, at: Date.now() };
    store.set('wx', r); apply(r); live.state = 'ok'; nextTry = r.at + FRESH;
  } catch (e) {
    live.state = live.at ? 'ok' : 'offline'; // keep showing the last known weather if we have one
    nextTry = Date.now() + RETRY;
  }
  busy = false;
  listeners.forEach(cb => cb());
}
