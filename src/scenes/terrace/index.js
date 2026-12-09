// The terrace: a whitewashed Mediterranean room, its blue doors swung open onto a sunny terrace
// over the sea. Unlike the other scenes it is a real 3D model, drawn by the GPU every frame:
//   shaders/scene.glsl.js   the model (distance fields), materials, ray marching
//   shaders/passes.js       GBUF: what each cell sees (once per grid size; the camera is still)
//                           LIGHT: each frame adds one more sample of the sun's soft shadow and
//                           of bounced light to a running average, so light settles like a
//                           photograph and follows the sun as it moves
//   shaders/main.glsl.js    the scene pass: colours, the view, curtain, sunbeam, weather
//   sounds.js               the sea, gulls, the wind chime and the lamp's click
//   music.js                its theme music: siesta, harbour, evening
// Without float render targets (rare) it falls back to a single pass with simpler light.
import { gl, program, tex, fbo } from '../../render/gl.js';
import { begin, shared } from '../../render/pass.js';
import { G } from '../../state/grid.js';
import { P } from '../../state/params.js';
import { store } from '../../core/storage.js';
import FS, { FALLBACK } from './shaders/frag.js';
import { GBUF, LIGHT } from './shaders/passes.js';
import { chime, click } from './sounds.js';
import { THEMES } from './music.js';

const CAM = [.25, 1.55, -.55], LOOK = [.05, 1.18, 4.0], FOV = 1.12;
const LAMP = [-2.0, 2.25, 2.25];

let prog = null, progG = null, progL = null, floatOK = false;
const T = {};                  // G-buffer and the two light buffers (ping-pong)
let cur = 0, frame = 0, dirty = true;
// gust: how hard the breeze is blowing now; kick: a tap's push, which the gust swells toward and
// then dies away with; sway: where the curtain's wave is (it speeds up in a gust but never jumps)
const st = { lampOn: store.get('terraceLamp', true) !== false, lamp: 0, gust: 0, kick: 0, sway: 0 };

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rad = Math.PI / 180;
// sky position (screen x 0..1, elevation in degrees) -> direction in the room. We face the sea,
// the same way the lakeside faces its lake, so the sun crosses from left to right.
function skyDir(sx, elDeg) {
  const az = ((sx - .5) / .42) * 95 * rad, el = elDeg * rad;
  return [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
}

// sky x 0..1 and elevation (degrees) -> where it shows through the doorway (view u, v; horizon at v -.03)
const inDoor = (sx, el) => [-.11 + (clamp(sx, 0, 1) - .5) * .22, -.03 + clamp(el, -10, 60) / 60 * .29];

// Everything the light depends on, worked out once a frame from the eased look P.
function light() {
  const sunD = skyDir(P.sunP, P.sunEl);
  const sunStr = P.sunVis * (1 - P.clouds * .85) * (1 - P.gloom) * ss(-1, 5, P.sunEl);
  const moonD = skyDir(P.moonP, (.45 - P.moonV) * 100);
  const lit = .5 - .5 * Math.cos(2 * Math.PI * P.moonPhase);
  const moonStr = P.night * P.moonUp * (1 - P.clouds * .8) * (.3 + .7 * lit) * .1;
  const useSun = sunStr >= moonStr;
  const key = useSun ? sunD : moonD;
  const kc = useSun ? P.sun.map(c => c * sunStr * 1.55) : [.55 * moonStr * 6, .62 * moonStr * 6, .85 * moonStr * 6];
  // the sky: the time-of-day colours, greyed by cloud like the other scenes
  const cm = P.clouds * .7, grey = .62 + (.07 - .62) * P.night;
  const hi = P.skyTop.map((c, i) => c + ([grey * .82, grey * .86, grey * .92][i] - c) * cm);
  const lo = P.skyHz.map((c, i) => c + ([grey, grey * 1.02, grey * 1.05][i] - c) * cm * .85);
  const night = ss(.2, .8, P.night + (1 - P.sunVis) * .3);
  // where the sun and moon show in the doorway. The real sun is mostly outside the narrow view,
  // so the picture keeps them in the frame: across the doorway as they cross the sky, higher as
  // they climb, setting into the sea at the horizon
  const sunUV = inDoor(P.sunP, P.sunEl), moonUV = inDoor(P.moonP, (.45 - P.moonV) * 100);
  return { sunD, moonD, key, kc, keyStr: useSun ? sunStr : clamp(moonStr * 4, 0, 1), sunGlow: P.sunVis * (1 - P.clouds * .8) * ss(-9, -4, P.sunEl), sunUV, moonUV, hi, lo, night };
}

function sceneUniforms(p, L) {
  gl.uniform3f(p.u('uCam'), ...CAM); gl.uniform3f(p.u('uLook'), ...LOOK); gl.uniform1f(p.u('uFov'), FOV);
  gl.uniform1f(p.u('uGust'), st.gust); gl.uniform1f(p.u('uSway'), st.sway); gl.uniform1f(p.u('uLampOn'), st.lamp * L.night);
  gl.uniform3f(p.u('uKeyDir'), ...L.key); gl.uniform3f(p.u('uKeyCol'), ...L.kc); gl.uniform1f(p.u('uKeyStr'), L.keyStr);
  gl.uniform3f(p.u('uMoonDir'), ...L.moonD); gl.uniform3f(p.u('uSunD'), ...L.sunD); gl.uniform1f(p.u('uSunGlow'), L.sunGlow);
  gl.uniform2f(p.u('uSunUV'), ...L.sunUV); gl.uniform2f(p.u('uMoonUV'), ...L.moonUV);
  gl.uniform3f(p.u('uSkyLo'), ...L.lo); gl.uniform3f(p.u('uSkyHi'), ...L.hi);
}

function bindTex(p, name, unit, t) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(p.u(name), unit); }
function into(f) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, G.W, G.H); }

// Where a point in the room shows on screen (scene units: x 0..R, y 0..1 down), for taps.
function project(pt) {
  const f = LOOK.map((v, i) => v - CAM[i]), fl = Math.hypot(...f); f.forEach((v, i) => (f[i] = v / fl));
  let rt = [f[2], 0, -f[0]]; const rl = Math.hypot(...rt); rt = rt.map(v => v / rl);
  const up = [f[1] * rt[2] - f[2] * rt[1], f[2] * rt[0] - f[0] * rt[2], f[0] * rt[1] - f[1] * rt[0]]; // f x rt, as in the shader
  const d = pt.map((v, i) => v - CAM[i]), z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  const aspect = G.R, vf = Math.max(FOV * .5 * Math.min(1, 2 / aspect), .36 / aspect);
  const ux = (d[0] * rt[0] + d[1] * rt[1] + d[2] * rt[2]) / z / (vf * aspect), uy = (d[0] * up[0] + d[1] * up[1] + d[2] * up[2]) / z / vf;
  return [(ux * .5 + .5) * aspect, .5 - uy * .5, 1 / (z * 2 * vf)]; // x, y, scene units per metre there
}

export function toggleLamp() { st.lampOn = !st.lampOn; store.set('terraceLamp', st.lampOn); click(st.lampOn); }
function gust() { st.kick = 1; chime(); }

export default {
  id: 'terrace', name: 'terrace', blurb: 'a sunny room open to the sea',
  thumb: new URL('./thumb.jpg', import.meta.url).href,
  look: { season: 'auto', weather: 'clear', time: 'auto', vibe: 'siesta', lights: true },
  stats: ['flakes'],
  themes: THEMES,
  tip: 'click the lamp to switch it, anywhere else for a breeze',
  init() {
    floatOK = !!gl.getExtension('EXT_color_buffer_float');
    if (floatOK) {
      try { prog = program(FS); progG = program(GBUF); progL = program(LIGHT); }
      catch (e) { floatOK = false; }
    }
    if (!floatOK) prog = program(FALLBACK);
  },
  resize() {
    if (!floatOK) return;
    for (const k of ['gA', 'gB', 'a0', 'a1']) if (T[k]) gl.deleteTexture(T[k]);
    for (const k of ['fA', 'fB', 'f0', 'f1']) if (T[k]) gl.deleteFramebuffer(T[k]);
    T.gA = tex(G.W, G.H, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST); T.fA = fbo(T.gA);
    T.gB = tex(G.W, G.H, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST); T.fB = fbo(T.gB);
    T.a0 = tex(G.W, G.H, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.NEAREST); T.f0 = fbo(T.a0);
    T.a1 = tex(G.W, G.H, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.NEAREST); T.f1 = fbo(T.a1);
    gl.clearColor(0, 0, 0, 0);
    for (const f of [T.f0, T.f1]) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.clear(gl.COLOR_BUFFER_BIT); }
    dirty = true; frame = 0;
  },
  step(dt) {
    st.kick *= Math.exp(-dt * .5);
    st.gust += (st.kick - st.gust) * Math.min(1, dt * 2.5);
    st.sway += dt * (.8 + st.gust * 1.6) * (1 + P.wind * .3);
    st.lamp += ((st.lampOn ? 1 : 0) - st.lamp) * Math.min(1, dt * 10);
  },
  tap(x, y) {
    const [lx, ly, k] = project(LAMP);
    if (Math.hypot(x - lx, y - ly) < Math.max(.3 * k, .04)) toggleLamp(); else gust();
    return true;
  },
  space() { gust(); },
  draw(t) {
    const L = light();
    if (floatOK) {
      if (dirty) {
        gl.useProgram(progG); shared(progG, t); sceneUniforms(progG, L);
        into(T.fA); gl.uniform1i(progG.u('uWhich'), 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
        into(T.fB); gl.uniform1i(progG.u('uWhich'), 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
        dirty = false; frame = 0;
      }
      // one more sample of shadow and bounced light into the running average
      const prev = cur, next = 1 - cur;
      gl.useProgram(progL); shared(progL, t); sceneUniforms(progL, L);
      into(next ? T.f1 : T.f0);
      bindTex(progL, 'uGA', 0, T.gA); bindTex(progL, 'uGB', 1, T.gB); bindTex(progL, 'uPrev', 2, prev ? T.a1 : T.a0);
      gl.uniform1f(progL.u('uFrame'), frame % 4096);
      gl.uniform1f(progL.u('uWI'), Math.max(1 / (frame + 1), .025));
      gl.uniform1f(progL.u('uWS'), Math.max(1 / (frame + 1), .12));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      cur = next; frame++;
    }
    begin(prog); shared(prog, t); sceneUniforms(prog, L);
    if (floatOK) { bindTex(prog, 'uGA', 0, T.gA); bindTex(prog, 'uGB', 1, T.gB); bindTex(prog, 'uAcc', 2, cur ? T.a1 : T.a0); }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  },
};
