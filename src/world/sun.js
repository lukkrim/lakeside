// Where the sun and moon are in the sky for a given time and place.
// Low-precision formulas (about 1° accuracy), which is plenty for lighting a scene.
// Elevation: degrees above the horizon. Azimuth: degrees clockwise from north.

const RAD = Math.PI / 180, DEG = 180 / Math.PI;
const daysSinceJ2000 = date => date.getTime() / 86400000 - 10957.5;

// Convert right ascension / declination (radians) to elevation / azimuth (degrees).
function toHorizontal(ra, dec, d, lat, lon) {
  const gmst = 280.46061837 + 360.98564736629 * d;            // sidereal time, degrees
  const H = ((gmst + lon) * RAD - ra) % (2 * Math.PI);          // hour angle
  const phi = lat * RAD;
  const el = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H));
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi)) + Math.PI;
  return { el: el * DEG, az: ((az * DEG) % 360 + 360) % 360, morning: Math.sin(H) < 0 };
}

export function sunPosition(date, lat, lon) {
  const d = daysSinceJ2000(date);
  const g = (357.529 + 0.98560028 * d) * RAD;                   // mean anomaly
  const q = 280.459 + 0.98564736 * d;                           // mean longitude
  const L = (q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 0.00000036 * d) * RAD;                    // tilt of Earth's axis
  const ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L));
  const dec = Math.asin(Math.sin(e) * Math.sin(L));
  return { ...toHorizontal(ra, dec, d, lat, lon), eclLon: L };
}

// phase: 0 new moon, 0.25 first quarter, 0.5 full, 0.75 last quarter.
export function moonPosition(date, lat, lon) {
  const d = daysSinceJ2000(date);
  const L = (218.316 + 13.176396 * d) * RAD, M = (134.963 + 13.064993 * d) * RAD, F = (93.272 + 13.229350 * d) * RAD;
  const lonE = L + 6.289 * RAD * Math.sin(M), latE = 5.128 * RAD * Math.sin(F);
  const e = 23.4397 * RAD;
  const ra = Math.atan2(Math.sin(lonE) * Math.cos(e) - Math.tan(latE) * Math.sin(e), Math.cos(lonE));
  const dec = Math.asin(Math.sin(latE) * Math.cos(e) + Math.cos(latE) * Math.sin(e) * Math.sin(lonE));
  let phase = ((lonE - sunPosition(date, lat, lon).eclLon) / (2 * Math.PI)) % 1;
  if (phase < 0) phase += 1;
  return { ...toHorizontal(ra, dec, d, lat, lon), phase };
}

// Today's sunrise and sunset (local Date objects, or null near the poles).
// Scans the day in 10-minute steps, then narrows each crossing down to the second.
export function sunTimes(day, lat, lon) {
  const start = new Date(day); start.setHours(0, 0, 0, 0);
  const at = m => new Date(start.getTime() + m * 60000);
  const above = m => sunPosition(at(m), lat, lon).el > -0.833;  // standard horizon incl. refraction
  const refine = (a, b) => { const want = above(b); for (let i = 0; i < 14; i++) { const mid = (a + b) / 2; if (above(mid) === want) b = mid; else a = mid; } return at(b); };
  let rise = null, set = null, prev = above(0);
  for (let m = 10; m <= 1440; m += 10) {
    const cur = above(m);
    if (!prev && cur && !rise) rise = refine(m - 10, m);
    if (prev && !cur && !set) set = refine(m - 10, m);
    prev = cur;
  }
  return { rise, set };
}
