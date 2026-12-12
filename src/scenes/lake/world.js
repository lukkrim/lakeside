// The lakeside's 3D model, made once (the same every time: a fixed random seed). Metres; the
// lake surface is y=0 and the camera stands at the water's edge looking out along +z.
//
//   the tree   a trunk, roots and five main limbs (smooth curves), each with branches that
//              fork into twigs. Branch ends grow clumps of leaves, and vines hang below some of
//              them. Everything is in groups (a limb's own curve, one branch and its twigs with
//              their leaves and vines), each with a bounding sphere, so the shader only works
//              out the parts near a ray.
//   the bank   the ground under the tree (bankH, also in the shader), rocks, bushes, lupines,
//              reeds and cattails, lily pads, a rowboat tied to a post
//   the swing  hung from the long left limb (ROPE_A, ROPE_B, SEAT)
// pack() puts the tree into one float texture for the shader (see shaders/scene.glsl.js).
import { rng } from '../../core/utils.js';

const R = rng(20261211);
const rnd = () => R();
const gauss = () => { let u = 0, v = 0; while (u === 0) u = rnd(); v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => mul(a, 1 / (len(a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mixv = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
function bez(P, t) { let Q = P; while (Q.length > 1) { const n = []; for (let i = 0; i < Q.length - 1; i++) n.push(mixv(Q[i], Q[i + 1], t)); Q = n; } return Q[0]; }

// the bank's height (the same function as bankH() in the shader); below 0 is under water
const h2 = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
function vn(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = h2(ix, iy), b = h2(ix + 1, iy), c = h2(ix, iy + 1), d = h2(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function bankH(x, z) {
  const m = .55 * Math.exp(-((x - 4.6) ** 2 / 10 + (z - 7.6) ** 2 / 14)) + .42 * Math.exp(-((x - 3.6) ** 2 / 3.2 + (z - 2.8) ** 2 / 10));
  return m - .26 + .03 * (vn(x * .8, z * .8) - .5) - .5 * ss(9, 20, z);
}

// ---------------------------------------------------------------- the tree
const segs = [], groups = [], clumps = [], vines = [];
let cur = null;
const begin = () => { cur = { s: segs.length, c: clumps.length, v: vines.length }; };
const end = () => { groups.push({ s: cur.s, ns: segs.length - cur.s, c: cur.c, nc: clumps.length - cur.c, v: cur.v, nv: vines.length - cur.v }); };
const seg = (a, b, r0, r1) => segs.push([a, b, r0, r1]);
function curve(pts, r0, r1, n) {
  for (let k = 0; k < n; k++) {
    const t0 = k / n, t1 = (k + 1) / n;
    seg(bez(pts, t0), bez(pts, t1), r0 + (r1 - r0) * t0 ** .8, r0 + (r1 - r0) * t1 ** .8);
  }
  return t => bez(pts, t);
}
const tips = [];
function branch(base, d, L, r0, depth) {
  d = norm(d);
  const mid = add(add(base, mul(d, L * .5)), [0, .15 * L, 0]);
  const e = add(add(base, mul(d, L)), [0, (rnd() - .3) * .35 * L, 0]);
  seg(base, mid, r0, r0 * .7); seg(mid, e, r0 * .7, r0 * .4);
  if (depth > 0) {
    for (let k = 0; k < 3; k++) {
      const t = .45 + .5 * rnd(), b2 = mixv(base, e, t);
      const nd = [d[0] + gauss() * .8, 0, d[2] + gauss() * .8]; nd[1] = Math.abs(d[1] + gauss() * .8) * .6 + .15;
      branch(b2, nd, L * (.45 + .2 * rnd()), r0 * .45, depth - 1);
    }
  } else tips.push(e);
}
// leaves round a branch's tips, and vines hanging below some of them
function leaves(from) {
  for (const p of tips.splice(from)) {
    for (let k = 0; k < 2; k++) {
      const q = add(p, [gauss() * .35, gauss() * .17, gauss() * .35]);
      if (clumps.some(c => len(sub(q, c)) < .55)) continue;
      const r = .45 + .3 * rnd();
      clumps.push([...q, r]);
      if (q[1] < 7.5 && q[0] < 5.5 && rnd() < .6) vines.push([q[0] + gauss() * .2, q[1] - r * .5, q[2] + gauss() * .2, 1.5 + 2.8 * rnd()]);
    }
  }
}

begin();
const trunk = curve([[4.25, -.4, 7.6], [4.1, 1.2, 7.55], [4.15, 2.4, 7.6], [4, 3.1, 7.55]], .42, .27, 5);
for (let k = 0; k < 7; k++) {                       // roots spreading into the bank
  const a = k / 7 * 2 * Math.PI + .3, dr = [Math.cos(a), 0, Math.sin(a)], s0 = add(trunk(.12), mul(dr, .2));
  seg(s0, add(add(s0, mul(dr, .9)), [0, -.35, 0]), .16, .05);
}
end();
const LIMBS = [
  [[[4, 2.95, 7.5], [2.7, 4.5, 7.3], [.6, 5.15, 7], [-2.2, 4.75, 6.8]], .24, .055, 8],   // the swing limb, out over the water
  [[[4.05, 3.2, 7.6], [2.9, 5.4, 8.5], [1.6, 6.5, 9.2], [-.3, 7.2, 9.6]], .2, .05, 6],
  [[[4.1, 3, 7.6], [4.5, 5.4, 8.1], [4.9, 7, 8.4], [5.4, 8.3, 8.9]], .2, .05, 6],
  [[[4.2, 2.8, 7.4], [5.9, 4, 6.8], [7.2, 4.9, 6.1], [8.6, 5.3, 5.4]], .19, .05, 6],
  [[[4, 3.3, 7.4], [2.9, 5.1, 5.7], [1.4, 5.9, 4.2], [-.6, 6.1, 3]], .18, .045, 6],    // reaching over our heads
];
const limbCurves = [];
for (const [pts, r0, r1, n] of LIMBS) {
  begin(); limbCurves.push(curve(pts, r0, r1, n)); end();
  const f = limbCurves[limbCurves.length - 1];
  for (const t of [.35, .55, .72, .88, 1]) {
    const p = f(t), dd = sub(p, f(Math.max(0, t - .05)));
    const side = norm(cross(dd, [0, 1, 0]));
    for (const sg of [1, -1]) {
      begin();
      const nd = add(add(add(mul(norm(dd), .6), mul(side, sg * .7)), [0, .45, 0]), [gauss() * .2, gauss() * .2, gauss() * .2]);
      const from = tips.length;
      branch(p, nd, 1.1 + .7 * rnd(), t < .6 ? .07 : .045, 2);
      leaves(from);
      end();
    }
  }
}
// bounding spheres
for (const g of groups) {
  const pts = [];
  for (let i = g.s; i < g.s + g.ns; i++) { const [a, b, r0, r1] = segs[i]; pts.push([a, r0], [b, r1]); }
  for (let i = g.c; i < g.c + g.nc; i++) pts.push([clumps[i].slice(0, 3), clumps[i][3] * 1.35]);
  for (let i = g.v; i < g.v + g.nv; i++) { const v = vines[i]; pts.push([v.slice(0, 3), .2], [[v[0], v[1] - v[3], v[2]], .2]); }
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const [p, r] of pts) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p[k] - r); hi[k] = Math.max(hi[k], p[k] + r); }
  g.c0 = mixv(lo, hi, .5); g.r = len(sub(hi, lo)) * .5;
}

// the swing hangs from the long limb: two ropes, tied a seat-width apart
function limbAtX(x) { let best = null, bd = 1e9; for (let i = 0; i <= 400; i++) { const p = limbCurves[0](i / 400), d = Math.abs(p[0] - x); if (d < bd) { bd = d; best = p; } } return best; }
export const ROPE_A = limbAtX(.62), ROPE_B = limbAtX(.02);
export const SEAT = [.32, 1.25, 6.95];
// fairy lights along the long limb
export const BULBS = [];
for (let x = -1.8; x < 3.6; x += .26) BULBS.push(add(limbAtX(x), [0, -.16 - .08 * Math.abs(Math.sin(x * 2.1)), 0]));

// ---------------------------------------------------------------- the bank and the water's edge
export const BUSHES = [];         // x, y, z, r: leafy blobs, five to a bush
for (const [bx, bz, sz] of [[5.8, 9.9, .65], [6.6, 5.7, .55], [2.95, 3.75, .42], [3.15, 8.35, .5], [5.2, 3.2, .45]]) {
  const by = bankH(bx, bz);
  for (let k = 0; k < 5; k++) BUSHES.push([bx + gauss() * .33 * sz, by + sz * .5 + Math.abs(gauss() * .33) * sz * .5, bz + gauss() * .33 * sz, sz * (.45 + .25 * rnd())]);
}
export const REEDS = [];          // x, z, height, cattail (1) or not
for (const [cx, cz, n, w, hmin, hran] of [[-2.6, 3, 26, .5, .55, .55], [1.85, 4.3, 8, .16, .3, .35]])
  for (let k = 0; k < n; k++) REEDS.push([cx + gauss() * w, cz + gauss() * w * .7, hmin + hran * rnd(), rnd() < .28 ? 1 : 0]);
export const LILIES = [];         // x, z, radius, flower (1) or not
for (const [cx, cz, n] of [[-1.4, 3.8, 7], [1.55, 4.6, 5]])
  for (let k = 0; k < n; k++) LILIES.push([cx + gauss() * .45, cz + gauss() * .35, .11 + .08 * rnd(), rnd() < .35 ? 1 : 0]);
export const LUPINES = [];        // x, y, z, height: by the roots
for (let k = 0; k < 9; k++) {
  const a = -2.3 + k * .28 + gauss() * .08, r = 1 + .45 * rnd(), x = 4.2 + Math.cos(a) * r, z = 7.55 + Math.sin(a) * r;
  LUPINES.push([x, bankH(x, z), z, .32 + .2 * rnd()]);
}
export const POST = [2.45, bankH(2.45, 9.05), 9.05];

// ---------------------------------------------------------------- packing for the shader
// One RGBA float texture, 512 wide: segments (2 texels: a + r0, b + r1), groups (3 texels:
// centre + radius; first segment, count, first clump, count; first vine, count), clumps (centre +
// radius), vines (top + length).
export function pack() {
  const WID = 512, texels = segs.length * 2 + groups.length * 3 + clumps.length + vines.length;
  const rows = Math.ceil(texels / WID), data = new Float32Array(WID * rows * 4);
  let i = 0; const put = v => { data.set(v, i * 4); i++; };
  const off = { seg: 0 };
  for (const [a, b, r0, r1] of segs) { put([...a, r0]); put([...b, r1]); }
  off.grp = i;
  for (const g of groups) { put([...g.c0, g.r]); put([g.s, g.ns, g.c, g.nc]); put([g.v, g.nv, 0, 0]); }
  off.clump = i; for (const c of clumps) put(c);
  off.vine = i; for (const v of vines) put(v);
  return { data, w: WID, h: rows, off, nGroups: groups.length };
}
export const counts = () => ({ segs: segs.length, groups: groups.length, clumps: clumps.length, vines: vines.length });
