// The lakeside: an old tree on a grassy bank, a rope swing hanging over the lake, the far
// forest and mountains behind. Like the terrace and the rainy window, it's a real 3D model drawn
// by the GPU every frame; the far shore, the mountains and the sky are painted.
//   world.js              the model: the tree (made once from a fixed seed), the bank, the
//                         things at the water's edge
//   swing.js              swing physics and bird flocks
//   shaders/scene.glsl.js the model as distance fields; a 3D texture of it for rough rays
//   shaders/passes.js     VOL: bakes that texture; GBUF: what each cell sees; LIGHT: each frame
//                         one more sample of soft shadow and of light from the sky / bounced
//   shaders/main.glsl.js  the scene pass: colours, the far view, the water, the swing, ducks,
//                         sun rays, falling things
//   sounds.js             rain on the water, lapping, crickets, birds, the swing's creak and push
//   music.js              its theme music: cozy, wistful, dreamy (electric piano, lazy swing)
// Without float render targets (rare) it falls back to a single pass with simpler light.
import { gl, program, tex } from '../../render/gl.js';
import { makeAccum } from '../../render/accum.js';
import { begin, shared } from '../../render/pass.js';
import { P } from '../../state/params.js';
import { G } from '../../state/grid.js';
import FS, { FALLBACK } from './shaders/frag.js';
import { VOL, GBUF, LIGHT } from './shaders/passes.js';
import { pack, ROPE_A, ROPE_B, SEAT, BULBS, BUSHES, REEDS, LILIES, LUPINES, POST } from './world.js';
import { swingS, birds, stepSwing, stepBirds, pushSwing } from './swing.js';
import './sounds.js';
import { THEMES } from './music.js';

const CAM = [0, 1.35, 0], AIM = [-.3, 2.5, 10], FOV = 1.1, FIT = .42;
const VRES = [112, 80, 96];                    // the volume's size (cells over the tree and bank)

let prog = null, progG = null, progL = null, progV = null;
const acc = makeAccum();
const T = {};
let baked = null;                              // how leafy the tree was when the model was last built
// a rebuild after the season changes is spread over frames (a few volume slices and a band of
// the screen each), so the scene never stalls: where it's got to (-1: not rebuilding)
let volNext = -1, bandNext = -1;
const SLICES = 8, BANDS = 12;
const birdBuf = new Float32Array(18);
const fish = [0, 0, -100]; let fishT = 12;

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rad = Math.PI / 180;
// a sky position (screen x 0..1, elevation in degrees) as a direction: the sun crosses from left
// to right as we look out over the lake
function skyDir(sx, elDeg) {
  const az = ((sx - .5) / .42) * 95 * rad, el = elDeg * rad;
  return [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
}
function light() {
  const sunD = skyDir(P.sunP, P.sunEl);
  const sunStr = P.sunVis * (1 - P.clouds * .85) * (1 - P.gloom) * ss(-1, 5, P.sunEl);
  const moonD = skyDir(P.moonP, (.45 - P.moonV) * 100);
  const lit = .5 - .5 * Math.cos(2 * Math.PI * P.moonPhase);
  const moonStr = P.night * P.moonUp * (1 - P.clouds * .8) * (.3 + .7 * lit) * .1;
  const useSun = sunStr >= moonStr;
  const key = useSun ? sunD : moonD;
  const kc = useSun ? P.sun.map(c => c * sunStr * 1.5) : [.55 * moonStr * 6, .62 * moonStr * 6, .85 * moonStr * 6];
  return { sunD, moonD, key, kc, keyStr: useSun ? sunStr : clamp(moonStr * 4, 0, 1), sunGlow: P.sunVis * (1 - P.clouds * .8) * ss(-3, 2, P.sunEl) };
}

// the swing: the seat swings about the line through the two ropes' tops
const sub = (a, b) => a.map((v, i) => v - b[i]), add = (a, b) => a.map((v, i) => v + b[i]);
const mul = (a, k) => a.map(v => v * k), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => mul(a, 1 / Math.hypot(...a));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function swingPose(th) {
  const e = norm(sub(ROPE_B, ROPE_A)), M = mul(add(ROPE_A, ROPE_B), .5), v0 = sub(SEAT, M);
  const c = Math.cos(th), s = Math.sin(th);
  const v = add(add(mul(v0, c), mul(cross(e, v0), s)), mul(e, dot(e, v0) * (1 - c)));   // Rodrigues
  const Y = norm(mul(v, -1)), X = norm(sub(e, mul(Y, dot(e, Y))));
  return { C: add(M, v), X, Y };
}

const flat = a => new Float32Array(a.flat());
function uniforms(p, L) {
  // (on tall screens the view turns a little right, so the trunk stays in at the edge)
  const tall = clamp((1 - (G.R || 1.6)) / .55, 0, 1);
  gl.uniform3f(p.u('uCam'), ...CAM); gl.uniform3f(p.u('uAim'), AIM[0] + 1.5 * tall, AIM[1], AIM[2]);
  gl.uniform1f(p.u('uFov'), FOV); gl.uniform1f(p.u('uFit'), FIT);
  gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, T.tree); gl.uniform1i(p.u('uTree'), 4);
  if (T.vol) { gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_3D, T.vol); gl.uniform1i(p.u('uVol'), 5); }
  gl.uniform4i(p.u('uTreeOff'), T.off.seg, T.off.grp, T.off.clump, T.off.vine); gl.uniform1i(p.u('uNGroups'), T.nGroups);
  gl.uniform1f(p.u('uVolReady'), volNext < 0 && T.vol ? 1 : 0);
  gl.uniform1f(p.u('uLeafAmt'), baked.leaf); gl.uniform1f(p.u('uVineAmt'), baked.vine); gl.uniform1f(p.u('uVineLen'), baked.vlen);
  gl.uniform4fv(p.u('uBush'), T.bush); gl.uniform4fv(p.u('uReed'), T.reed); gl.uniform4fv(p.u('uLily'), T.lily);
  gl.uniform4fv(p.u('uLupine'), T.lupine); gl.uniform3fv(p.u('uBulb'), T.bulb); gl.uniform3f(p.u('uPost'), ...POST);
  gl.uniform3f(p.u('uKeyDir'), ...L.key); gl.uniform3f(p.u('uKeyCol'), ...L.kc); gl.uniform1f(p.u('uKeyStr'), L.keyStr);
}
function sceneOnly(p, L) {
  gl.uniform3f(p.u('uSunD'), ...L.sunD); gl.uniform3f(p.u('uMoonD'), ...L.moonD); gl.uniform1f(p.u('uSunGlow'), L.sunGlow);
  const sw = swingPose(swingS.th);
  gl.uniform3f(p.u('uRopeA'), ...ROPE_A); gl.uniform3f(p.u('uRopeB'), ...ROPE_B);
  gl.uniform3f(p.u('uSeatC'), ...sw.C); gl.uniform3f(p.u('uSeatX'), ...sw.X); gl.uniform3f(p.u('uSeatY'), ...sw.Y);
  gl.uniform4fv(p.u('uDuck'), T.ducks); gl.uniform4f(p.u('uFish'), ...fish, 0);
  const nb = Math.min(6, birds.length);
  for (let i = 0; i < nb; i++) { birdBuf[i * 3] = birds[i].x; birdBuf[i * 3 + 1] = birds[i].y; birdBuf[i * 3 + 2] = birds[i].ph; }
  gl.uniform3fv(p.u('uBirds'), birdBuf); gl.uniform1i(p.u('uBirdN'), nb);
}

// bake the model's distances into the 3D texture, slices z0..z1
function bakeVolume(set, z0, z1) {
  if (!T.vol) {
    T.vol = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, T.vol);
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RG16F, ...VRES, 0, gl.RG, gl.HALF_FLOAT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, k, v);
    T.vfb = gl.createFramebuffer();
  }
  gl.useProgram(progV); set(progV);
  gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_3D, null);   // (not read while it's written)
  gl.uniform3f(progV.u('uVolRes'), ...VRES);
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.vfb); gl.viewport(0, 0, VRES[0], VRES[1]);
  for (let z = z0; z < z1; z++) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T.vol, 0, z);
    gl.uniform1f(progV.u('uSlice'), z);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}

export default {
  id: 'lake', name: 'lakeside', blurb: 'the original scene',
  thumb: new URL('./thumb.jpg', import.meta.url).href,
  // this scene's own starting settings (each scene remembers its own; see state/settings.js)
  look: { season: 'auto', weather: 'auto', time: 'auto', vibe: 'cozy', lights: true },
  stats: ['spark', 'flakes', 'swing'],
  themes: THEMES,                    // its theme music (music.js)
  init() {
    const pk = pack();
    T.tree = tex(pk.w, pk.h, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST, pk.data);
    T.off = pk.off; T.nGroups = pk.nGroups;
    T.bush = flat(BUSHES); T.reed = flat(REEDS); T.lily = flat(LILIES); T.lupine = flat(LUPINES); T.bulb = flat(BULBS);
    T.ducks = new Float32Array(8);
    if (acc.init()) {
      try { prog = program(FS); progG = program(GBUF); progL = program(LIGHT); progV = program(VOL); }
      catch (e) { acc.ok = false; }
    }
    if (!acc.ok) prog = program(FALLBACK);
  },
  resize() { acc.resize(); },
  step(dt, t) {
    stepSwing(dt, t); stepBirds(dt);
    // two ducks paddling slowly across the lake (not in winter, at night or in heavy rain)
    const show = P.foliage > .2 && P.night < .6 && P.rain < .5 ? 1 : 0;
    const dx = 3 - ((t * .045) % 11);
    T.ducks.set([dx - .65, 11.4, -1.35, show, dx, 12.1, -1.45, show]);
    // a fish rises now and then
    fishT -= dt;
    if (fishT < 0) { fishT = 15 + Math.random() * 30; fish[0] = -2 + Math.random() * 3.5; fish[1] = 5 + Math.random() * 5; fish[2] = t; }
  },
  tap() { pushSwing(); return true; },
  space() { pushSwing(); },
  tip: 'click anywhere to push the swing',   // (the whole scene pushes it, so no hover())
  draw(t) {
    const L = light();
    // the model follows the season (leaves, vines): rebuild it when they've changed enough
    const want = { leaf: P.foliage, vine: P.strand, vlen: P.strandLen };
    const first = !baked;
    if (first || Math.abs(want.leaf - baked.leaf) > .04 || Math.abs(want.vine - baked.vine) > .05 || Math.abs(want.vlen - baked.vlen) > .05) {
      baked = want; volNext = 0; bandNext = 0;
    }
    const set = p => { shared(p, t); uniforms(p, L); };
    if (acc.ok) {
      if (first || !T.vol) { bakeVolume(set, 0, VRES[2]); volNext = -1; }
      else if (volNext >= 0) { bakeVolume(set, volNext, Math.min(VRES[2], volNext + SLICES)); volNext += SLICES; if (volNext >= VRES[2]) volNext = -1; }
      if (acc.dirty) { acc.gbuffer(progG, set); bandNext = -1; }               // all of it (after a resize)
      else if (bandNext >= 0 && volNext < 0) {                                  // (once the volume's done)
        acc.gbuffer(progG, set, [0, G.H * bandNext / BANDS, G.W, G.H * (bandNext + 1) / BANDS]);
        if (++bandNext >= BANDS) bandNext = -1;
      }
      acc.light(progL, set);
    }
    begin(prog); set(prog); sceneOnly(prog, L);
    if (acc.ok) acc.bind(prog);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  },
};
