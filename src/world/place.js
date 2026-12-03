// Where on Earth to calculate the sun for.
//
// Default: a representative city for the browser's time zone (no permission needed).
// Optional: the visitor's real location, only after they press "use my location". It is rounded
// to one decimal (about 10 km) and kept in this browser's storage. The only place it is sent is
// Open-Meteo, for the live weather, and only while weather is on auto.
import { store } from '../core/storage.js';

// IANA time zone -> [latitude, longitude] of a representative place.
const ZONES = {
  'America/Los_Angeles': [34.1, -118.2], 'America/Tijuana': [32.5, -117.0], 'America/Vancouver': [49.3, -123.1],
  'America/Phoenix': [33.4, -112.1], 'America/Denver': [39.7, -105.0], 'America/Boise': [43.6, -116.2],
  'America/Edmonton': [53.5, -113.5], 'America/Chicago': [41.9, -87.6], 'America/Winnipeg': [49.9, -97.1],
  'America/Mexico_City': [19.4, -99.1], 'America/New_York': [40.7, -74.0], 'America/Toronto': [43.7, -79.4],
  'America/Detroit': [42.3, -83.0], 'America/Indiana/Indianapolis': [39.8, -86.2], 'America/Halifax': [44.6, -63.6],
  'America/St_Johns': [47.6, -52.7], 'America/Anchorage': [61.2, -149.9], 'Pacific/Honolulu': [21.3, -157.9],
  'America/Havana': [23.1, -82.4], 'America/Panama': [9.0, -79.5], 'America/Guatemala': [14.6, -90.5],
  'America/Puerto_Rico': [18.5, -66.1], 'America/Bogota': [4.7, -74.1], 'America/Lima': [-12.0, -77.0],
  'America/Caracas': [10.5, -66.9], 'America/Santiago': [-33.4, -70.7], 'America/Argentina/Buenos_Aires': [-34.6, -58.4],
  'America/Sao_Paulo': [-23.6, -46.6],
  'Europe/London': [51.5, -0.1], 'Europe/Dublin': [53.3, -6.3], 'Europe/Lisbon': [38.7, -9.1], 'Europe/Madrid': [40.4, -3.7],
  'Europe/Paris': [48.9, 2.4], 'Europe/Brussels': [50.8, 4.4], 'Europe/Amsterdam': [52.4, 4.9], 'Europe/Berlin': [52.5, 13.4],
  'Europe/Zurich': [47.4, 8.5], 'Europe/Rome': [41.9, 12.5], 'Europe/Vienna': [48.2, 16.4], 'Europe/Prague': [50.1, 14.4],
  'Europe/Warsaw': [52.2, 21.0], 'Europe/Budapest': [47.5, 19.0], 'Europe/Bucharest': [44.4, 26.1], 'Europe/Athens': [38.0, 23.7],
  'Europe/Stockholm': [59.3, 18.1], 'Europe/Oslo': [59.9, 10.8], 'Europe/Copenhagen': [55.7, 12.6], 'Europe/Helsinki': [60.2, 24.9],
  'Europe/Istanbul': [41.0, 29.0], 'Europe/Kiev': [50.5, 30.5], 'Europe/Kyiv': [50.5, 30.5], 'Europe/Moscow': [55.8, 37.6],
  'Africa/Cairo': [30.0, 31.2], 'Africa/Casablanca': [33.6, -7.6], 'Africa/Lagos': [6.5, 3.4], 'Africa/Accra': [5.6, -0.2],
  'Africa/Nairobi': [-1.3, 36.8], 'Africa/Addis_Ababa': [9.0, 38.7], 'Africa/Johannesburg': [-26.2, 28.0],
  'Asia/Jerusalem': [31.8, 35.2], 'Asia/Baghdad': [33.3, 44.4], 'Asia/Riyadh': [24.7, 46.7], 'Asia/Dubai': [25.2, 55.3],
  'Asia/Tehran': [35.7, 51.4], 'Asia/Karachi': [24.9, 67.0], 'Asia/Tashkent': [41.3, 69.3], 'Asia/Almaty': [43.2, 76.9],
  'Asia/Kolkata': [23.0, 79.0], 'Asia/Calcutta': [23.0, 79.0], 'Asia/Kathmandu': [27.7, 85.3], 'Asia/Dhaka': [23.8, 90.4],
  'Asia/Yangon': [16.9, 96.2], 'Asia/Bangkok': [13.8, 100.5], 'Asia/Ho_Chi_Minh': [10.8, 106.7], 'Asia/Saigon': [10.8, 106.7],
  'Asia/Jakarta': [-6.2, 106.8], 'Asia/Kuala_Lumpur': [3.1, 101.7], 'Asia/Singapore': [1.35, 103.8], 'Asia/Manila': [14.6, 121.0],
  'Asia/Shanghai': [31.2, 121.5], 'Asia/Hong_Kong': [22.3, 114.2], 'Asia/Taipei': [25.0, 121.6], 'Asia/Seoul': [37.6, 127.0],
  'Asia/Tokyo': [35.7, 139.7], 'Australia/Perth': [-32.0, 115.9], 'Australia/Adelaide': [-34.9, 138.6],
  'Australia/Brisbane': [-27.5, 153.0], 'Australia/Sydney': [-33.9, 151.2], 'Australia/Melbourne': [-37.8, 145.0],
  'Pacific/Auckland': [-36.8, 174.8],
};

const tz = (() => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } })();

// Best guess from the time zone. Unknown zones fall back to the UTC offset for longitude and a
// typical latitude for the region.
const zonePlace = (() => {
  const city = (tz.split('/').pop() || '').replace(/_/g, ' ');
  const hit = ZONES[tz];
  if (hit) return { lat: hit[0], lon: hit[1], label: `near ${city}`, source: 'zone' };
  const lon = -new Date().getTimezoneOffset() / 4;
  const region = tz.split('/')[0];
  const lat = { America: 38, Europe: 48, Africa: 5, Asia: 30, Australia: -30, Pacific: -15, Atlantic: 40, Indian: -10, Antarctica: -75 }[region] ?? 35;
  return { lat, lon, label: city ? `${city} time zone` : 'your time zone', source: 'zone' };
})();

let geo = store.get('geo', null);

export function getPlace() {
  if (geo && Number.isFinite(geo.lat) && Number.isFinite(geo.lon)) return { lat: geo.lat, lon: geo.lon, label: 'your location', source: 'geo' };
  return zonePlace;
}

// Geolocation only exists on secure pages (https or localhost).
export const canLocate = () => !!navigator.geolocation && window.isSecureContext;

// Asks the browser once; resolves with the rounded position or rejects if refused/unavailable.
export function useMyLocation() {
  return new Promise((resolve, reject) => {
    if (!canLocate()) { reject(new Error('unavailable')); return; }
    navigator.geolocation.getCurrentPosition(p => {
      geo = { lat: Math.round(p.coords.latitude * 10) / 10, lon: Math.round(p.coords.longitude * 10) / 10 };
      store.set('geo', geo);
      resolve(geo);
    }, reject, { enableHighAccuracy: false, timeout: 12000, maximumAge: 6 * 3600 * 1000 });
  });
}

export function forgetLocation() { geo = null; store.set('geo', null); }
