// Look presets. SP = per season, WP = per weather, TP = per time of day.
// Every number here is a target the scene eases toward, so tweaking a value is safe.

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const SP = {
  spring: { foliage: .87, strand: .8, strandLen: .9, leafD: [.16, .30, .12], leafM: [.42, .62, .26], leafL: [.80, .91, .52], accent: [1, .74, .84], accentAmt: .26,
    grassD: [.13, .29, .10], grassL: [.52, .76, .30], water: [.10, .34, .26], forestD: [.08, .22, .10], forestL: [.50, .74, .32], forestAcc: [.98, .76, .86], forestAccAmt: .14, bareForest: 0,
    flowers: 1, litter: 0, rays: .8, petals: 1, leaves: 0, mtnSnow: .45, ff: .5, crick: .4, birds: 1, sparkle: .85, bark: [.31, .28, .24] },
  summer: { foliage: 1, strand: 1, strandLen: 1, leafD: [.07, .19, .05], leafM: [.27, .50, .12], leafL: [.72, .88, .32], accent: [.92, .96, .52], accentAmt: .04,
    grassD: [.09, .24, .06], grassL: [.48, .72, .18], water: [.05, .34, .20], forestD: [.04, .16, .06], forestL: [.42, .70, .18], forestAcc: [.76, .86, .30], forestAccAmt: .1, bareForest: 0,
    flowers: .5, litter: 0, rays: 1, petals: 0, leaves: .06, mtnSnow: .12, ff: 1, crick: 1, birds: 1, sparkle: 1, bark: [.30, .27, .23] },
  autumn: { foliage: .78, strand: .8, strandLen: .85, leafD: [.36, .11, .04], leafM: [.84, .40, .10], leafL: [1, .75, .28], accent: [.90, .22, .10], accentAmt: .2,
    grassD: [.27, .24, .10], grassL: [.74, .62, .27], water: [.10, .26, .22], forestD: [.22, .11, .05], forestL: [.94, .60, .20], forestAcc: [.78, .18, .08], forestAccAmt: .35, bareForest: .1,
    flowers: 0, litter: .9, rays: .75, petals: 0, leaves: 1, mtnSnow: .4, ff: .1, crick: .5, birds: .6, sparkle: .85, bark: [.30, .25, .20] },
  winter: { foliage: 0, strand: .55, strandLen: .8, leafD: [.20, .15, .11], leafM: [.36, .27, .19], leafL: [.56, .45, .33], accent: [.7, .45, .28], accentAmt: .1,
    grassD: [.33, .30, .19], grassL: [.76, .69, .46], water: [.11, .21, .25], forestD: [.07, .11, .09], forestL: [.36, .38, .34], forestAcc: [.09, .21, .13], forestAccAmt: .25, bareForest: .75,
    flowers: 0, litter: .1, rays: .4, petals: 0, leaves: 0, mtnSnow: 1, ff: 0, crick: 0, birds: .3, sparkle: .6, bark: [.34, .32, .30] },
};
export const WP = {
  clear:  { clouds: .12, gloom: 0,   rain: 0,   snow: 0, fog: .05, wind: .3,  storm: 0 },
  cloudy: { clouds: .8,  gloom: .3,  rain: 0,   snow: 0, fog: .12, wind: .5,  storm: 0 },
  rain:   { clouds: .92, gloom: .5,  rain: .65, snow: 0, fog: .25, wind: .45, storm: 0 },
  storm:  { clouds: 1,   gloom: .72, rain: 1,   snow: 0, fog: .3,  wind: 1,   storm: 1 },
  fog:    { clouds: .5,  gloom: .25, rain: 0,   snow: 0, fog: .9,  wind: .12, storm: 0 },
  snow:   { clouds: .75, gloom: .12, rain: 0,   snow: 1, fog: .3,  wind: .3,  storm: 0 },
};
export const TP = {
  dawn:  { skyTop: [.30, .38, .62], skyHz: [.98, .76, .64], sun: [1, .80, .64], amb: .82, tint: [1.02, .94, .94], night: 0, sunVis: .8, lightsAuto: .35 },
  day:   { skyTop: [.28, .52, .84], skyHz: [.70, .82, .90], sun: [1, .95, .80], amb: 1, tint: [1, 1, 1], night: 0, sunVis: 1, lightsAuto: 0 },
  // golden hour: sun still up but low (auto mode blends through this between day and dusk/dawn)
  golden: { skyTop: [.30, .46, .74], skyHz: [1, .80, .56], sun: [1, .80, .50], amb: .92, tint: [1.06, .96, .86], night: 0, sunVis: 1, lightsAuto: .15 },
  dusk:  { skyTop: [.26, .25, .50], skyHz: [1, .60, .34], sun: [1, .64, .32], amb: .78, tint: [1.06, .9, .8], night: .1, sunVis: .9, lightsAuto: .8 },
  night: { skyTop: [.02, .03, .085], skyHz: [.08, .11, .21], sun: [.7, .8, 1], amb: .55, tint: [.72, .82, 1.18], night: 1, sunVis: 0, lightsAuto: 1 },
};
// Sun and moon for the fixed time choices (azimuth from north, elevation in degrees, moon phase 0..1).
// "auto" ignores these and uses the real sky for the visitor's place and time.
export const FIXED_SKY = {
  dawn:  { sun: { az: 108, el: 3, morning: true },   moon: { az: 290, el: -10, phase: 0.5 } },
  day:   { sun: { az: 165, el: 48, morning: true },  moon: { az: 0, el: -40, phase: 0.5 } },
  dusk:  { sun: { az: 252, el: 3, morning: false },  moon: { az: 80, el: -5, phase: 0.5 } },
  night: { sun: { az: 340, el: -35, morning: false }, moon: { az: 143, el: 28, phase: 0.5 } },
};
export const ACCENT = { spring: '#f2aac6', summer: '#c4dc78', autumn: '#f2a457', winter: '#a9c8e8' };
export const OPTIONS = {
  // "auto" = the real season / live weather / real sun for the visitor's place and time
  season: [['auto', 'auto'], ['spring', 'spring'], ['summer', 'summer'], ['autumn', 'autumn'], ['winter', 'winter'], ['cycle', '↻ cycle']],
  weather: [['auto', 'auto'], ['clear', 'clear'], ['cloudy', 'cloudy'], ['rain', 'rain'], ['storm', 'storm'], ['fog', 'fog'], ['snow', 'snow']],
  time: [['auto', 'auto'], ['dawn', 'dawn'], ['day', 'day'], ['dusk', 'dusk'], ['night', 'night']],
  mode: [['dots', 'dots'], ['ascii', 'ascii']],
  frame: [['fill', 'fill', 'Fill the screen, cropping the edges that don’t fit'], ['fit', 'fit', 'Show the whole photo']],
  clock: [['12h', '12-hour'], ['24h', '24-hour']],
  detail: [['chunky', 'chunky'], ['normal', 'normal'], ['fine', 'fine'], ['ultra', 'ultra']], // low → high, so → means more detail
  // music chord loops (defined in audio/music.js); the third item is the hover tooltip
  vibe: [
    ['cozy', 'cozy', 'Dm9 · G13 · Cmaj9 · Am9 — warm jazz café, 72 bpm'],
    ['wistful', 'wistful', 'Am9 · Fmaj9 · Dm9 · E7b9 — bittersweet and slow, 64 bpm'],
    ['dreamy', 'dreamy', 'Ebmaj9 · Cm9 · Abmaj9 · Bb13 — floaty and hopeful, 78 bpm'],
  ],
};

// Size of one character cell in CSS pixels for each detail level.
export const CELL_CSS = { ultra: 2.6, fine: 3.6, normal: 5, chunky: 7.5 };
// From most to least detailed; the smoothness guard steps down this list.
export const DETAIL_ORDER = ['ultra', 'fine', 'normal', 'chunky'];
