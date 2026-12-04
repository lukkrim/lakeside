// The rainy-window scene's layout and the things you can play with in it.
//
// Layout is in scene units (the screen is R wide and 1 tall, y down), worked out from the
// screen shape so the window, desk and objects fit a wide monitor or a tall phone. The shader
// draws from these numbers and the taps are tested against them, so they always agree.
//
//   tap the lamp   -> switch it on / off (remembered)
//   tap the cat    -> it looks round, then back out of the window
//   tap the glass  -> a big drop wanders down from where you tapped
import { store } from '../../core/storage.js';
import { G } from '../../state/grid.js';
import { click, tapGlass, purr } from './sounds.js';

export const room = {
  win: [0, 0, 1, 1],   // window opening: left, top, right, bottom
  mull: 1,             // a centre bar (wide screens only)
  desk: .8,            // desk top
  plant: [0, 0], cat: [0, 0], mug: [0, 0], lamp: [0, 0],
  scale: 1,            // size of the things on the desk
  lampOn: store.get('lamp', true) !== false,
  lampLvl: 1,          // eased brightness 0..1
  look: 0,             // the cat looking round 0..1
  taps: new Float32Array(96), // up to 32 drops at once: x, y, start time (each lasts ~16s)
};
room.lampLvl = room.lampOn ? 1 : 0;
for (let i = 2; i < 96; i += 3) room.taps[i] = -1e3; // no tapped drops yet
let tapI = 0, lookT = -1;

export function layoutRoom() {
  const R = G.R || innerWidth / innerHeight;
  const ww = Math.min(R * (R < .8 ? .9 : .8), 1.28), cx = R / 2; // (a little wider on phones)
  const l = cx - ww / 2, r = cx + ww / 2;
  room.win = [l, .1, r, .64];
  room.mull = ww > .75 ? 1 : 0;
  room.desk = .78;
  const narrow = ww < .7;
  room.scale = Math.min(1, Math.max(.55, ww / 1.1));
  room.plant = narrow ? [-9, room.desk] : [l + ww * .09, room.desk];
  room.cat = [l + ww * (narrow ? .28 : .36), room.desk];
  room.mug = [l + ww * (narrow ? .58 : .63), room.desk];
  room.lamp = [r - ww * (narrow ? .12 : .07), room.desk];
}

export function stepRoom(dt, t) {
  const want = room.lampOn ? 1 : 0;
  room.lampLvl += (want - room.lampLvl) * Math.min(1, dt * 14);
  // the cat looks round for a couple of seconds, then turns back to the rain
  const target = lookT >= 0 && t - lookT < 2.4 ? 1 : 0;
  room.look += (target - room.look) * Math.min(1, dt * 5);
}

export function toggleLamp() {
  room.lampOn = !room.lampOn; store.set('lamp', room.lampOn);
  click(room.lampOn);
}

// What's at x, y (scene units), if it does something when tapped: 'lamp', 'cat' or 'glass'.
export function hitRoom(x, y) {
  const [l, top, r, b] = room.win, d = room.desk, S = room.scale;
  if (Math.abs(x - room.lamp[0]) < .08 * S + .01 && y > d - .3 * S && y < d + .02) return 'lamp';
  if (Math.abs(x - room.cat[0]) < .06 * S + .01 && y > d - .17 * S && y < d + .01) return 'cat';
  if (x > l && x < r && y > top && y < b - .02) return 'glass';
  return null;
}

// A tap: switch the lamp, the cat looks round (and purrs), or a drop runs from the fingertip.
export function tapRoom(x, y, t) {
  const hit = hitRoom(x, y);
  if (hit === 'lamp') toggleLamp();
  if (hit === 'cat') { if (!(lookT >= 0 && t - lookT < 2.4)) purr(); lookT = t; }
  if (hit === 'glass') {
    room.taps.set([x, y, t], tapI * 3); tapI = (tapI + 1) % 32;
    tapGlass((x / (G.R || 1)) * 2 - 1);
  }
  return hit;
}
