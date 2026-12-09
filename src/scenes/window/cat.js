// The cat: where it is, which way it faces, how it holds itself, and how it moves.
//
// By day it sits on the windowsill watching the rain, its gaze drifting, ears twitching, tail
// tip flicking now and then. As night falls it glances back at the room, gets up, turns round,
// looks down at the desk, reaches its front paws down and hops its back legs after, walks over
// into the lamp light, turns, sits, lowers itself into a loaf and dozes off (breathing slowly).
// At dawn it lifts its head, has a long stretch, walks back, wiggles its rear and jumps up to
// the sill. Tap it and it looks round at you.
//
// It's a skeleton (shaders/scene.glsl.js, catSDF, puts round flesh on it):
//   spine   rump, waist, ribcage, chest, neck base, head, from the pose
//   legs    shoulder / hip from the spine; paw from the pose (or the walk); wrist / hock set
//           from the paw by how upright the foot is; elbow / knee worked out so the bones keep
//           their lengths (two-bone IK)
//   tail    five points, bending segment by segment
// Walking: paws stay planted on the desk while the body passes over them, then lift and swing
// forward, one at a time in a cat's order (back left, front left, back right, front right).
// Everything is in the cat's own space: metres before CAT_S, ground under its body, facing +z.

const PI = Math.PI;
const LEN = { hum: .085, rad: .092, mc: .03, fem: .085, tib: .095, mt: .055 };   // bone lengths

// Poses. Paws are given for the right side (+x); the left is a mirror. foot: how far the front
// and back feet lean from upright (0 = standing on its toes, PI/2 = flat on the ground). bend:
// which way elbows (back) and knees (forward) fold, as a tilt up, and how far knees splay out.
// tail: start angle up from straight back, then how much each segment bends up, starts sideways,
// bends sideways. squash: how much narrower than deep the body is, at the chest and at the rear
// (under 1: wider than deep, as the haunches of a sitting cat). look: head yaw (+ toward its right), pitch (+ nose down).
const POSES = {
  sit: {
    rump: [0, .058, -.035], waist: [0, .11, -.005], rib: [0, .155, .025], chest: [0, .192, .05], neck: [0, .225, .065], head: [0, .27, .08],
    look: [0, 0], pawF: [.025, .012, .085], pawH: [.034, .012, .045], foot: [.12, 1.5], bend: [0, 1.1, .15], tail: [-1.2, 1.2, 1.45, .62], squash: [1.25, .7] },
  stand: {
    rump: [0, .175, -.13], waist: [0, .168, -.04], rib: [0, .163, .05], chest: [0, .168, .11], neck: [0, .2, .15], head: [0, .25, .2],
    look: [0, -.05], pawF: [.03, .012, .12], pawH: [.033, .012, -.112], foot: [.2, .45], bend: [0, 0, .25], tail: [1.1, -.32, 0, 0], squash: [1.3, 1.25] },
  crouch: {
    rump: [0, .115, -.12], waist: [0, .105, -.035], rib: [0, .1, .05], chest: [0, .105, .11], neck: [0, .13, .15], head: [0, .165, .2],
    look: [0, .15], pawF: [.03, .012, .15], pawH: [.033, .012, -.1], foot: [.45, 1], bend: [0, .2, .35], tail: [.15, -.05, 0, 0], squash: [1.3, 1.2] },
  // front paws reaching down onto the desk, 22cm below, while the back feet stay on the sill
  reach: {
    rump: [0, .19, -.12], waist: [0, .15, -.03], rib: [0, .08, .045], chest: [0, .01, .1], neck: [0, .015, .15], head: [0, .035, .19],
    look: [0, .3], pawF: [.03, -.213, .2], pawH: [.033, .012, -.115], foot: [.2, .5], bend: [0, 0, .25], tail: [.7, -.25, 0, 0], squash: [1.3, 1.25] },
  // front paws far forward, chest down, rear up: the long stretch on waking
  stretch: {
    rump: [0, .19, -.13], waist: [0, .14, -.045], rib: [0, .095, .045], chest: [0, .07, .11], neck: [0, .08, .155], head: [0, .11, .2],
    look: [0, -.35], pawF: [.028, .012, .255], pawH: [.033, .012, -.13], foot: [1.2, .4], bend: [.3, 0, .25], tail: [1, -.2, 0, 0], squash: [1.3, 1.25] },
  leap: {
    rump: [0, .17, -.14], waist: [0, .175, -.05], rib: [0, .18, .045], chest: [0, .19, .11], neck: [0, .22, .155], head: [0, .255, .2],
    look: [0, -.1], pawF: [.03, .1, .27], pawH: [.033, .06, -.3], foot: [.3, 1.4], bend: [0, 0, .2], tail: [.15, -.05, 0, 0], squash: [1.3, 1.25] },
  loaf: {
    rump: [0, .062, -.085], waist: [0, .066, -.005], rib: [0, .07, .06], chest: [0, .078, .11], neck: [0, .11, .145], head: [0, .145, .18],
    look: [0, .15], pawF: [.028, .012, .13], pawH: [.05, .012, -.005], foot: [1.5, 1.5], bend: [.5, -.25, .3], tail: [-1.1, 1.1, 1.35, .55], squash: [1, .85] },
};
// standing with its paws gathered (to turn round on the narrow sill), and landing bunched up
POSES.tight = { ...POSES.stand, pawF: [.028, .012, .09], pawH: [.03, .012, -.09], rump: [0, .17, -.11], chest: [0, .17, .095] };
POSES.land = { ...POSES.crouch, pawF: [.03, .012, .11], pawH: [.033, .012, -.08] };
// in the air on the way up, pitched nose-up
POSES.leapUp = pitchPose(POSES.leap, .35);

function pitchPose(P, a) {
  const c = Math.cos(a), s = Math.sin(a), py = .15;
  const r = v => [v[0], (v[1] - py) * c + v[2] * s + py, -(v[1] - py) * s + v[2] * c];
  const out = { ...P };
  for (const k of ['rump', 'waist', 'rib', 'chest', 'neck', 'head', 'pawF', 'pawH']) out[k] = r(P[k]);
  out.look = [P.look[0], P.look[1] - a];
  return out;
}

const SILL = [-.38, .985, 2.04], DESK_Y = .76;
const SPOT = [.16, DESK_Y, 1.64];                  // where it sleeps: in the lamp light, by the books
const LOAF_YAW = 1.5 * PI - .4;                     // lying sideways to us, head to the left

// The two trips: time (s), where, facing (0 = toward the window; PI/2 = +x), pose; walk: its
// feet step on the way there; head: an extra turn / nod; eyes: open; wiggle: rear wiggling
// before a jump; mid: a pose it passes through halfway; arc: how high it rises on the way (m).
const TO_DESK = [
  { t: 0, pos: SILL, yaw: 0, pose: 'sit' },
  { t: .8, pos: SILL, yaw: 0, pose: 'sit', head: [1.1, 0] },                       // glances back at the room
  { t: 1.8, pos: SILL, yaw: 0, pose: 'sit', head: [1.1, 0] },
  { t: 2.6, pos: SILL, yaw: 0, pose: 'tight' },                                    // gets up
  { t: 4, pos: [-.38, .985, 2.02], yaw: PI, pose: 'tight', walk: 1 },              // turns round on the sill
  { t: 4.5, pos: [-.38, .985, 1.995], yaw: PI, pose: 'stand', walk: 1, head: [0, .45] },  // to the edge, looking down
  { t: 5.2, pos: [-.38, .985, 1.995], yaw: PI, pose: 'stand', head: [0, .55] },    // sizes it up
  { t: 5.8, pos: [-.38, .985, 1.98], yaw: PI, pose: 'reach' },                      // front paws down onto the desk
  { t: 6.25, pos: [-.38, DESK_Y, 1.82], yaw: PI, pose: 'land', arc: .03 },         // back legs hop down after
  { t: 6.8, pos: [-.38, DESK_Y, 1.8], yaw: PI, pose: 'stand' },
  { t: 7.4, pos: [-.31, DESK_Y, 1.71], yaw: PI * .65, pose: 'stand', walk: 1 },    // sets off along the desk
  { t: 8.9, pos: [.13, DESK_Y, 1.64], yaw: PI / 2, pose: 'stand', walk: 1 },
  { t: 10.1, pos: SPOT, yaw: LOAF_YAW, pose: 'stand', walk: 1 },                   // turns round
  { t: 10.9, pos: SPOT, yaw: LOAF_YAW, pose: 'sit' },                              // sits
  { t: 12.1, pos: SPOT, yaw: LOAF_YAW, pose: 'loaf' },                             // lies down
  { t: 13.6, pos: SPOT, yaw: LOAF_YAW, pose: 'loaf', head: [0, .2], eyes: 0 },     // and dozes off
];
const TO_SILL = [
  { t: 0, pos: SPOT, yaw: LOAF_YAW, pose: 'loaf', head: [0, .2], eyes: 0 },
  { t: 1, pos: SPOT, yaw: LOAF_YAW, pose: 'loaf', head: [0, -.15] },               // wakes, lifts its head
  { t: 2, pos: SPOT, yaw: LOAF_YAW, pose: 'stretch' },                            // a long stretch
  { t: 3, pos: SPOT, yaw: LOAF_YAW, pose: 'stretch' },
  { t: 3.8, pos: SPOT, yaw: LOAF_YAW, pose: 'stand' },
  { t: 4.6, pos: [.1, DESK_Y, 1.66], yaw: 1.5 * PI, pose: 'stand', walk: 1 },
  { t: 6, pos: [-.33, DESK_Y, 1.68], yaw: 1.5 * PI, pose: 'stand', walk: 1 },
  { t: 6.9, pos: [-.38, DESK_Y, 1.73], yaw: 2 * PI, pose: 'stand', walk: 1, head: [0, -.4] },  // faces the window, looks up
  { t: 7.4, pos: [-.38, DESK_Y, 1.73], yaw: 2 * PI, pose: 'crouch', head: [0, -.5] },
  { t: 8.2, pos: [-.38, DESK_Y, 1.73], yaw: 2 * PI, pose: 'crouch', head: [0, -.5], wiggle: 1 },  // wiggles its rear
  { t: 8.65, pos: [-.38, .985, 2], yaw: 2 * PI, pose: 'land', mid: 'leapUp', arc: .1 },          // jumps up
  { t: 9.2, pos: [-.38, .985, 2.01], yaw: 2 * PI, pose: 'tight' },
  { t: 10, pos: SILL, yaw: 2 * PI, pose: 'sit' },
];

// ---------------------------------------------------------------- little vector helpers
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(a[0], a[1], a[2]);
const norm = a => mul(a, 1 / (len(a) || 1));
const mix = (a, b, t) => a + (b - a) * t;
const mixv = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const ease = u => u * u * (3 - 2 * u);
const rotY = (v, a) => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)];
const mirror = v => [-v[0], v[1], v[2]];

function blend(A, B, t) {
  const out = {};
  for (const k in A) out[k] = Array.isArray(A[k]) ? mixv(A[k], B[k], t) : mix(A[k], B[k], t);
  return out;
}

// two-bone IK: from root a to end c with bone lengths l1, l2, folding toward hint. Returns the
// middle joint and the end (moved in if it was out of reach).
function ik(a, c, l1, l2, hint) {
  let d = sub(c, a), dl = len(d);
  const u = mul(d, 1 / (dl || 1));
  if (dl > (l1 + l2) * .999) { dl = (l1 + l2) * .999; c = add(a, mul(u, dl)); }
  dl = Math.max(dl, Math.abs(l1 - l2) + 1e-4);
  const al = (l1 * l1 - l2 * l2 + dl * dl) / (2 * dl), h = Math.sqrt(Math.max(0, l1 * l1 - al * al));
  const v = norm(sub(hint, mul(u, dot(hint, u))));
  return [add(a, add(mul(u, al), mul(v, h))), c];
}

// one leg: root (shoulder / hip), paw, how upright the foot is, which way the middle joint folds.
// Returns [root, middle, wrist/hock, paw].
function leg(root, paw, footAng, l1, l2, lFoot, hint) {
  let ank = add(paw, mul([0, Math.cos(footAng), -Math.sin(footAng)], lFoot));
  const [mid, ank2] = ik(root, ank, l1, l2, hint);
  if (ank2 !== ank) { paw = add(paw, sub(ank2, ank)); ank = ank2; }
  return [root, mid, ank, paw];
}

// the tail: from its base, segment by segment
function tailPts(base, [e0, eb, s0, sb], sway, t) {
  const pts = [base]; let e = e0, s = s0, p = base;
  for (let k = 0; k < 4; k++) {
    const sk = s + sway * Math.sin(t * 1.7 - k * .8) * (k + 1) * .25;
    const dir = [Math.sin(sk) * Math.cos(e), Math.sin(e), -Math.cos(sk) * Math.cos(e)];
    p = add(p, mul(dir, .066));
    if (p[1] < .011) p = [p[0], .011, p[2]];
    pts.push(p); e += eb; s += sb;
    if (e0 < 0) e = Math.min(e, 0);              // a tail resting on the ground stays down
  }
  return pts;
}

// ---------------------------------------------------------------- state
export const cat = {
  where: 'sill',            // 'sill', 'desk', or on the way ('toDesk', 'toSill')
  pos: SILL.slice(), yaw: 0,
  u: new Float32Array(30 * 3),   // the skeleton for the shader (uCatU)
  look: 0,                  // looking round at you, 0..1
  moving: 0,                // 1 while it's on the move (the light around it catches up faster)
  eyes: 0,                  // its eyes open and showing, 0..1
  coat: 0,                  // 0 ginger tabby, 1 tuxedo (black and white), 2 silver tabby
};
let track = null, tt = 0, lookT = -1, started = false, held = false;
// walking: how far through the stride cycle, how much of the motion is going forward (vs turning
// on the spot), how much it's walking at all; the last position and facing
let phase = 0, linFrac = 1, walkW = 0, lastPos = null, lastYaw = 0;
// little life: where it's gazing, ear twitches, blinks, tail flicks
const life = { gaze: [0, 0], gazeTo: [0, 0], gazeT: 2, ear: [0, 0], earT: 4, blink: 0, blinkT: 3, flick: 0, flickT: 6 };

// where the cat is along a track at time t
function sample(tr, t) {
  let i = 0;
  while (i < tr.length - 2 && t > tr[i + 1].t) i++;
  const a = tr[i], b = tr[i + 1];
  const u = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))), e = ease(u);
  let pose = blend(POSES[a.pose], POSES[b.pose], e);
  if (b.mid) pose = blend(pose, POSES[b.mid], Math.sin(PI * u));
  const lin = b.walk || b.arc ? u : e;            // walking and jumping go at a steady pace
  const pos = mixv(a.pos, b.pos, lin);
  if (b.arc) pos[1] += b.arc * 4 * u * (1 - u);
  const ha = a.head || [0, 0], hb = b.head || [0, 0];
  return {
    pos, yaw: mix(a.yaw, b.yaw, b.walk ? u : e), pose, walk: b.walk ? 1 : 0,
    head: mixv(ha, hb, e), eyes: mix(a.eyes ?? 1, b.eyes ?? 1, e), wiggle: b.wiggle ? Math.sin(PI * u) : 0,
  };
}

// how dark it is (as the shader's nightness())
const nightOf = P => { const x = P.night + (1 - P.sunVis) * .35; const t = Math.min(1, Math.max(0, (x - .05) / .8)); return t * t * (3 - 2 * t); };

// A tap on the cat: it looks round at you (true if it wasn't already, for the purr).
export function lookAtYou(t) {
  if (cat.where !== 'sill' && cat.where !== 'desk') return false;
  const fresh = !(lookT >= 0 && t - lookT < 2.4);
  lookT = t; return fresh;
}

export function stepCat(dt, t, P, camPos) {
  dt = Math.min(dt, .1);
  const n = nightOf(P);
  // first frame: just be wherever it belongs (no walk across the room on page load)
  if (!started) { started = true; cat.where = n > .55 ? 'desk' : 'sill'; }
  if (!held) {
    if (cat.where === 'sill' && n > .55) { cat.where = 'toDesk'; track = TO_DESK; tt = 0; }
    if (cat.where === 'desk' && n < .35) { cat.where = 'toSill'; track = TO_SILL; tt = 0; }
  }
  let s;
  if (track) {
    if (!held) tt += dt;
    s = sample(track, tt);
    if (!held && tt >= track[track.length - 1].t) { cat.where = track === TO_DESK ? 'desk' : 'sill'; track = null; }
  }
  if (!s) s = cat.where === 'desk'
    ? { pos: SPOT, yaw: LOAF_YAW, pose: blend(POSES.loaf, POSES.loaf, 0), walk: 0, head: [0, .2], eyes: 0, wiggle: 0 }
    : { pos: SILL, yaw: 0, pose: blend(POSES.sit, POSES.sit, 0), walk: 0, head: [0, 0], eyes: 1, wiggle: 0 };
  const pose = s.pose, asleep = cat.where === 'desk' && !track;

  // ---- walking: how far it moved this frame (forward, and turning) drives the stride
  const fwd = [Math.sin(s.yaw), 0, Math.cos(s.yaw)];
  let dd = 0, dy = 0;
  if (lastPos) { dd = dot(sub(s.pos, lastPos), fwd); dy = s.yaw - lastYaw; }
  lastPos = s.pos.slice(); lastYaw = s.yaw;
  if (Math.abs(dy) > 1) dy = 0;                    // (a jump in facing: the trip just started or ended)
  const R = .13, move = Math.abs(dd) + Math.abs(dy) * R;
  if (move > 1e-5) linFrac += (Math.abs(dd) / move - linFrac) * Math.min(1, dt * 8);
  const STRIDE = .105, DUTY = .62;
  phase += move * DUTY / STRIDE;
  walkW += (s.walk - walkW) * Math.min(1, dt * 6);
  const sd = Math.sign(dd) || 1, sy = Math.sign(dy) || 1;
  // a paw's place in the walk: planted (sliding back under the body as the body moves on), or
  // lifted and swinging forward to its next place
  const gait = (home, off) => {
    const ph = ((phase + off) % 1 + 1) % 1;
    let k, lift = 0;
    if (ph < DUTY) k = .5 - ph / DUTY;
    else { const q = (ph - DUTY) / (1 - DUTY); k = -.5 + ease(q); lift = Math.sin(PI * q); }
    const g = rotY(home, k * (STRIDE / R) * (1 - linFrac) * sy);
    return { p: [g[0], g[1] + lift * .028, g[2] + k * STRIDE * linFrac * sd], lift };
  };
  const bob = .004 * Math.cos(phase * 4 * PI) * walkW;
  for (const k of ['rump', 'waist', 'rib', 'chest']) pose[k] = [pose[k][0], pose[k][1] + bob, pose[k][2]];
  if (s.wiggle) pose.rump = [pose.rump[0] + .012 * Math.sin(t * 26) * s.wiggle, pose.rump[1], pose.rump[2]];

  // ---- the legs
  const legs = [];
  const sides = [['F', 1, .75], ['F', -1, .25], ['H', 1, .5], ['H', -1, 0]];   // walk order: HL, FL, HR, FR
  for (const [fh, side, off] of sides) {
    const front = fh === 'F';
    let home = front ? pose.pawF : pose.pawH;
    if (side < 0) home = mirror(home);
    let paw = home, footAng = pose.foot[front ? 0 : 1];
    if (walkW > .001) {
      const g = gait(home, off);
      paw = mixv(home, g.p, walkW); footAng += g.lift * .5 * walkW;
    }
    const root = front ? add(pose.chest, [side * .025, 0, .03]) : add(pose.rump, [side * .03, -.005, .01]);
    const hint = front ? norm([0, pose.bend[0], -1]) : norm([pose.bend[2] * side, pose.bend[1], 1]);
    legs.push(front ? leg(root, paw, footAng, LEN.hum, LEN.rad, LEN.mc, hint) : leg(root, paw, footAng, LEN.fem, LEN.tib, LEN.mt, hint));
  }

  // ---- little life
  // gazing about while it sits watching the rain; looking round at you when tapped
  if (cat.where === 'sill' && !track) {
    life.gazeT -= dt;
    if (life.gazeT < 0) { life.gazeT = 2 + Math.random() * 4; life.gazeTo = [(Math.random() - .5) * .9, -.15 + Math.random() * .35]; }
  } else life.gazeTo = [0, 0];
  life.gaze = mixv(life.gaze, life.gazeTo, Math.min(1, dt * 1.6));
  const want = lookT >= 0 && t - lookT < 2.4 && !track ? 1 : 0;
  cat.look += (want - cat.look) * Math.min(1, dt * 4);
  let hy = pose.look[0] + s.head[0] + life.gaze[0], hp = pose.look[1] + s.head[1] + life.gaze[1];
  if (cat.look > .001) {
    const toCam = Math.atan2(camPos[0] - s.pos[0], camPos[2] - s.pos[2]);
    let rel = toCam - s.yaw; while (rel > PI) rel -= 2 * PI; while (rel < -PI) rel += 2 * PI;
    rel = Math.max(-1.3, Math.min(1.3, rel));
    hy = mix(hy, rel, cat.look); hp = mix(hp, asleep ? -.1 : 0, cat.look);
  }
  // the head stays steady while the body bobs
  const head = [pose.head[0], pose.head[1] - bob * .7, pose.head[2]];
  // ears: a quick twitch now and then (more often awake)
  life.earT -= dt;
  if (life.earT < 0) { life.earT = (asleep ? 6 : 3) + Math.random() * 6; life.ear[Math.random() < .5 ? 0 : 1] = 1; }
  life.ear = life.ear.map(v => v * Math.exp(-dt * 7));
  // blinks (only seen when its face is toward you)
  life.blinkT -= dt;
  if (life.blinkT < 0) { life.blinkT = 2.5 + Math.random() * 4; life.blink = .14; }
  life.blink = Math.max(0, life.blink - dt);
  // the tail: swaying as it walks, its tip flicking now and then when it sits
  life.flickT -= dt;
  if (life.flickT < 0) { life.flickT = 4 + Math.random() * 6; life.flick = 1; }
  life.flick *= Math.exp(-dt * 2.5);
  const tl = pose.tail.slice();
  tl[3] += .35 * Math.sin(t * 9) * life.flick * (1 - walkW);
  const tail = tailPts(add(pose.rump, [0, .025, -.045]), tl, .25 * walkW + .06, t);
  // breathing: slow and deep asleep
  const br = 1 + (asleep ? .045 * Math.sin(t * 1.5) : .015 * Math.sin(t * 2.6));

  // eyes: open when awake (shut asleep unless it's looking at you), with blinks
  const open = Math.max(s.eyes ?? 1, cat.look) * (life.blink > 0 ? 0 : 1);
  cat.eyes += (open - cat.eyes) * Math.min(1, dt * 12);

  // ---- hand it to the shader
  const U = cat.u, put = (i, v) => U.set(v, i * 3);
  put(0, pose.rump); put(1, pose.waist); put(2, pose.rib); put(3, pose.chest); put(4, pose.neck); put(5, head);
  put(6, [hy, hp, 0]); put(7, [pose.squash[0], br, pose.squash[1]]);
  legs.forEach((L, i) => L.forEach((v, j) => put(8 + i * 4 + j, v)));
  tail.forEach((v, i) => put(24 + i, v));
  put(29, [-.7 * life.ear[0], .7 * life.ear[1], 0]);
  cat.pos = s.pos; cat.yaw = s.yaw; cat.moving = track ? 1 : 0;
}

// For checking poses by hand from the browser console: hold the cat at time t of a trip
// ('toDesk' or 'toSill'); hold(null) lets it carry on by itself.
export function hold(which, t) {
  if (!which) { held = false; return; }
  held = true; track = which === 'toDesk' ? TO_DESK : TO_SILL; tt = t; cat.where = which;
}
