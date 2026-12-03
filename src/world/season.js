// "auto" season: the real season for today's date where the visitor is.
//
// Meteorological seasons (northern hemisphere): spring Mar–May, summer Jun–Aug,
// autumn Sep–Nov, winter Dec–Feb. South of the equator they're flipped. Near the equator
// (within 15°) there's no real winter, so it stays summer all year.
//
// Around each change of season the two looks blend over about three weeks, so early
// December shows a mostly bare late-autumn tree and early March has the first buds.

const SEASONS = ['winter', 'spring', 'summer', 'autumn'];
// day of year each season starts on (non-leap year): Dec 1, Mar 1, Jun 1, Sep 1
const STARTS = { winter: 335, spring: 60, summer: 152, autumn: 244 };
const HALF = 11; // days either side of a change where the two seasons blend

const dayOfYear = d => Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 864e5);
const smooth = t => t * t * (3 - 2 * t);

// Returns { a, b, t, name, label }: blend season a -> b by t (0..1); name is the dominant one.
export function autoSeason(date, lat) {
  if (Math.abs(lat) < 15) return { a: 'summer', b: 'summer', t: 0, name: 'summer', label: 'summer' };
  let d = dayOfYear(date);
  if (lat < 0) d = (d + 182) % 365; // southern hemisphere: six months apart
  for (let i = 0; i < 4; i++) {
    const next = SEASONS[i], prev = SEASONS[(i + 3) % 4];
    let off = d - STARTS[next];
    if (off > 182) off -= 365; else if (off < -182) off += 365;
    if (Math.abs(off) < HALF) {
      const t = smooth((off + HALF) / (2 * HALF));
      return { a: prev, b: next, t, name: t < 0.5 ? prev : next, label: t < 0.5 ? `late ${prev}` : `early ${next}` };
    }
  }
  // inside a season: the one that started most recently
  let best = null, bestOff = 1e9;
  for (const s of SEASONS) { let off = d - STARTS[s]; if (off < 0) off += 365; if (off < bestOff) { bestOff = off; best = s; } }
  return { a: best, b: best, t: 0, name: best, label: best };
}
