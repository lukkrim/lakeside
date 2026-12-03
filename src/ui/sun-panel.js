// The sun card that floats above the panel while time is on auto: today's sunrise and sunset, where they're
// calculated for, and a slider to preview any time of day. Also the "place" section in
// Settings, which picks that place (time zone city, or the visitor's location) for the sun,
// the auto season and the live weather.
import { ui } from '../state/settings.js';
import { sceneDate } from '../state/params.js';
import { getPlace, canLocate, useMyLocation, forgetLocation } from '../world/place.js';
import { sunTimes, sunPosition } from '../world/sun.js';
import { toast } from './hud.js';
import { $ } from './dom.js';
import { fmtTime as fmt } from './time-format.js';
const minutesOf = d => d.getHours() * 60 + d.getMinutes();

let timesKey = '', times = null, locating = false;

function todaysTimes() {
  const place = getPlace(), day = sceneDate();
  const key = `${day.toDateString()}|${place.lat}|${place.lon}`;
  if (key !== timesKey) { timesKey = key; times = sunTimes(day, place.lat, place.lon); paintStrip(); }
  return times;
}

// Colour the slider track with today's real night / twilight / day spans.
function paintStrip() {
  const { rise, set } = times;
  if (!rise || !set) { $('scrub').style.background = ''; return; }
  const r = minutesOf(rise) / 1440 * 100, s = minutesOf(set) / 1440 * 100;
  const N = '#1b2340', T = '#e7a46a', D = '#9cc4e6';
  $('scrub').style.background = `linear-gradient(90deg, ${N} 0%, ${N} ${r - 4}%, ${T} ${r}%, ${D} ${r + 5}%, ${D} ${s - 5}%, ${T} ${s}%, ${N} ${s + 4}%, ${N} 100%)`;
}

export function updateSunPanel() {
  const show = ui.time === 'auto';
  const card = $('sun-card');
  card.classList.toggle('show', show); card.inert = !show;
  if (!show) return;
  const place = getPlace(), { rise, set } = todaysTimes();
  const where = place.label;
  if (rise || set) $('sun-info').textContent = `sunrise ${fmt(rise)} · sunset ${fmt(set)} · ${where}`;
  else {
    const up = sunPosition(sceneDate(), place.lat, place.lon).el > 0;
    $('sun-info').textContent = `${up ? 'sun up all day' : 'sun down all day'} · ${where}`;
  }
  const live = ui.preview == null;
  if (live) $('scrub').value = minutesOf(new Date());
  $('scrub-label').textContent = live ? 'live' : fmt(sceneDate());
  $('scrub-now').hidden = live;
}

// Settings > place
export function updatePlace() {
  const place = getPlace(), geo = $('geo-btn');
  $('place-name').textContent = place.label;
  geo.hidden = !canLocate();
  if (!locating) geo.textContent = place.source === 'geo' ? 'use time zone instead' : 'use my location';
  geo.title = place.source === 'geo'
    ? 'Go back to estimating from your time zone (forgets the saved location)'
    : 'More exact sun times, season and weather. Your browser asks first; it is rounded to about 10 km.';
}

export function bindSunPanel(onPlaceChange) {
  $('geo-btn').addEventListener('click', async () => {
    if (getPlace().source === 'geo') { forgetLocation(); toast('using your time zone'); }
    else {
      locating = true; $('geo-btn').textContent = 'locating…';
      try { await useMyLocation(); toast('using your location'); }
      catch (e) { toast('location not shared, still using your time zone'); }
      locating = false;
    }
    updatePlace(); onPlaceChange();
  });
  $('scrub').addEventListener('input', () => { ui.preview = +$('scrub').value; updateSunPanel(); });
  $('scrub-now').addEventListener('click', () => { ui.preview = null; updateSunPanel(); });
}
