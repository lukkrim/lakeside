// The rainy-window scene's camera and the things you can play with in it.
//
// The room is a 3D model (shaders/scene.glsl.js, in metres); this file keeps the camera that
// looks at it (fitted to the screen's shape), works out where things in the room show on
// screen (scene units: the screen is R wide and 1 tall, y down), and handles taps:
//
//   tap the lamp   -> switch it on / off (remembered)
//   tap the cat    -> it turns its head to look at you (the cat itself lives in cat.js)
//   tap the glass  -> a big drop wanders down from where you tapped
import { store } from '../../core/storage.js';
import { G } from '../../state/grid.js';
import { P } from '../../state/params.js';
import { click, tapGlass, purr } from './sounds.js';
import { cat, stepCat, lookAtYou } from './cat.js';

// (these match the constants at the top of shaders/scene.glsl.js)
const WX = 1.2, WY0 = .98, WY1 = 2.42, GZ = 2.2;
const LAMP = [1., 1.27, 1.62];                  // the middle of the shade
const CAT_S = 1.12;
export const FOV = .86, FIT = .44;                // vertical field of view; what must fit across

export const room = {
  cam: [.3, 1.32, -.95], aim: [0, 1.5, 2.1],
  win: [0, 0, 1, 1],    // the window opening on screen: left, top, right, bottom
  catBox: [0, 0, 0, 0], // the cat on screen, in cells, now and last frame (redrawn every frame: it moves)
  lampOn: store.get('lamp', true) !== false,
  lampLvl: 1,           // eased brightness 0..1
  taps: new Float32Array(96), // up to 32 drops at once: x, y, start time (each lasts ~16s)
};
room.lampLvl = room.lampOn ? 1 : 0;
for (let i = 2; i < 96; i += 3) room.taps[i] = -1e3; // no tapped drops yet
let tapI = 0, lastBox = null;

// Where a point in the room shows on screen: [x, y, scene units per metre there].
// Uses the same camera rule as camRay() in the shader.
export function project(pt) {
  const { cam, aim } = room, R = G.R || innerWidth / innerHeight;
  const f = aim.map((v, i) => v - cam[i]), fl = Math.hypot(...f); f.forEach((v, i) => (f[i] = v / fl));
  let rt = [f[2], 0, -f[0]]; const rl = Math.hypot(...rt); rt = rt.map(v => v / rl);
  const up = [f[1] * rt[2] - f[2] * rt[1], f[2] * rt[0] - f[0] * rt[2], f[0] * rt[1] - f[1] * rt[0]];
  const d = pt.map((v, i) => v - cam[i]), z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  const vf = Math.max(FOV * .5, FIT / R);
  const ux = (d[0] * rt[0] + d[1] * rt[1] + d[2] * rt[2]) / z / (vf * R), uy = (d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / z / vf;
  return [(ux * .5 + .5) * R, .5 - uy * .5, 1 / (z * 2 * vf)];
}

export function layoutRoom() {
  const R = G.R || innerWidth / innerHeight;
  // a little to the right of the window on wide screens (so the deep recess shows); centred
  // on narrow ones, where every bit of width counts
  room.cam = [.3 * Math.min(1, Math.max(0, (R - .8) / .8)), 1.32, -.95];
  // tall screens see floor to ceiling whatever we do (the window has to fit across), so look a
  // little down: less bare ceiling at the top, more of the desk below the window
  room.aim = [0, 1.5 - .5 * Math.min(1, Math.max(0, (1 - R) / .55)), 2.1];
  const cs = [[-WX, WY1], [WX, WY1], [-WX, WY0], [WX, WY0]].map(([x, y]) => project([x, y, GZ]));
  room.win = [Math.min(...cs.map(c => c[0])), Math.min(...cs.map(c => c[1])), Math.max(...cs.map(c => c[0])), Math.max(...cs.map(c => c[1]))];
  lastBox = null;
}

// The cat on screen, in cells: a box round wherever it is (any pose, any way it faces), padded.
function catBoxNow() {
  const H = G.H || 100, [x, y, z] = cat.pos, b = [];
  for (const dx of [-.42, .42]) for (const dy of [-.3, .5]) for (const dz of [-.42, .42]) b.push(project([x + dx, y + dy, z + dz]));
  return [Math.min(...b.map(c => c[0])) * H - 2, Math.min(...b.map(c => c[1])) * H - 2, Math.max(...b.map(c => c[0])) * H + 2, Math.max(...b.map(c => c[1])) * H + 2];
}

export function stepRoom(dt, t) {
  const want = room.lampOn ? 1 : 0;
  room.lampLvl += (want - room.lampLvl) * Math.min(1, dt * 14);
  stepCat(dt, t, P, room.cam);
  // redraw where the cat is now and where it was last frame (so nothing of it is left behind)
  const now = catBoxNow(), was = lastBox || now;
  room.catBox = [Math.min(now[0], was[0]), Math.min(now[1], was[1]), Math.max(now[2], was[2]), Math.max(now[3], was[3])];
  lastBox = now;
}

export function toggleLamp() {
  room.lampOn = !room.lampOn; store.set('lamp', room.lampOn);
  click(room.lampOn);
}

// What's at x, y (scene units), if it does something when tapped: 'lamp', 'cat' or 'glass'.
export function hitRoom(x, y) {
  const [lx, ly, lk] = project(LAMP);
  if (Math.abs(x - lx) < .17 * lk + .01 && y > ly - .1 * lk - .01 && y < project([LAMP[0], .76, LAMP[2]])[1] + .01) return 'lamp';
  const [cx, cy, ck] = project([cat.pos[0], cat.pos[1] + (cat.where === 'desk' ? .09 : .17) * CAT_S, cat.pos[2]]);
  const [hw, hh] = cat.where === 'desk' ? [.2, .11] : [.12, .2];
  if (Math.abs(x - cx) < hw * ck + .01 && Math.abs(y - cy) < hh * ck + .01) return 'cat';
  const [l, top, r, b] = room.win;
  if (x > l && x < r && y > top && y < b - .02) return 'glass';
  return null;
}

// A tap: switch the lamp, the cat looks round (and purrs), or a drop runs from the fingertip.
export function tapRoom(x, y, t) {
  const hit = hitRoom(x, y);
  if (hit === 'lamp') toggleLamp();
  if (hit === 'cat' && lookAtYou(t)) purr();
  if (hit === 'glass') {
    room.taps.set([x, y, t], tapI * 3); tapI = (tapI + 1) % 32;
    tapGlass((x / (G.R || 1)) * 2 - 1);
  }
  return hit;
}
