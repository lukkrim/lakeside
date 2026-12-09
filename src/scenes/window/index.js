// The rainy window: a cosy desk under a deep window over a city in the rain. Like the terrace,
// the room is a real 3D model drawn by the GPU every frame; the city outside stays painted.
//   room.js               the camera (fits any screen), and the lamp, the cat and the drops you
//                         tap onto the glass
//   cat.js                the cat: its poses, and its trips between the sill and the desk
//   shaders/scene.glsl.js the model (distance fields), materials, ray marching, the lights
//   shaders/passes.js     GBUF: what each cell sees; LIGHT: each frame one more sample of the
//                         lamp's soft shadow, the window's light and bounced light
//   shaders/main.glsl.js  the scene pass: colours, the painted city, the glass, steam
//   sounds.js             rain on the glass, drips, the city's hum, the lamp's click
//   music.js              its theme music: rainy day, late night, café (felt piano, brushes)
// Without float render targets (rare) it falls back to a single pass with simpler light.
import { gl, program } from '../../render/gl.js';
import { makeAccum } from '../../render/accum.js';
import { begin, shared } from '../../render/pass.js';
import { P } from '../../state/params.js';
import FS, { FALLBACK } from './shaders/frag.js';
import { GBUF, LIGHT } from './shaders/passes.js';
import { room, layoutRoom, stepRoom, tapRoom, hitRoom, toggleLamp, FOV, FIT } from './room.js';
import { cat } from './cat.js';
import './sounds.js';
import { THEMES } from './music.js';

let prog = null, progG = null, progL = null;
const acc = makeAccum();

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rad = Math.PI / 180;

// What comes in through the window, worked out once a frame from the eased look P: the grey
// daylight (or the city's glow at night) near the bottom and top of the glass, and the sun.
function light() {
  const night = ss(.05, .85, P.night + (1 - P.sunVis) * .35);
  const cm = P.clouds * .7, grey = .62 + (.07 - .62) * P.night;
  const hz = P.skyHz.map((c, i) => c + ([grey, grey * 1.02, grey * 1.05][i] - c) * cm * .85);
  const top = P.skyTop.map((c, i) => c + ([grey * .82, grey * .86, grey * .92][i] - c) * cm);
  const day = P.amb * (1 - P.night) * (.5 + .5 * (1 - P.gloom)) * (1 - P.clouds * .2);
  // (the city's glow at night: warm low down where the streets are, blue-grey above)
  const lo = hz.map((c, i) => c * day * 2.3 + [.36, .29, .4][i] * night + [.04, .04, .05][i]);
  const hi = top.map((c, i) => c * day * 1.9 + [.14, .15, .26][i] * night + [.03, .03, .04][i]);
  // the sun, facing out of the window like the terrace faces the sea
  const az = ((P.sunP - .5) / .42) * 95 * rad, el = P.sunEl * rad;
  const sunL = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
  const sunStr = P.sunVis * (1 - P.clouds * .85) * (1 - P.gloom) * ss(-1, 5, P.sunEl);
  return { lo, hi, sunL, sunC: P.sun.map(c => c * sunStr * 1.4) };
}

function uniforms(p, L) {
  gl.uniform3f(p.u('uCam'), ...room.cam); gl.uniform3f(p.u('uAim'), ...room.aim);
  gl.uniform1f(p.u('uFov'), FOV); gl.uniform1f(p.u('uFit'), FIT);
  gl.uniform1f(p.u('uLamp'), room.lampLvl);
  gl.uniform3fv(p.u('uCatU'), cat.u); gl.uniform3f(p.u('uCatPos'), ...cat.pos); gl.uniform1f(p.u('uCatYaw'), cat.yaw);
  gl.uniform1f(p.u('uCatEyes'), cat.eyes); gl.uniform1f(p.u('uCatCoat'), cat.coat);
  gl.uniform4f(p.u('uCatBox'), ...room.catBox); gl.uniform1f(p.u('uCatFast'), cat.moving);
  gl.uniform3f(p.u('uWinLo'), ...L.lo); gl.uniform3f(p.u('uWinHi'), ...L.hi);
  gl.uniform3f(p.u('uSunL'), ...L.sunL); gl.uniform3f(p.u('uSunC'), ...L.sunC);
}

export default {
  id: 'window', name: 'rainy window', blurb: 'a cosy desk by a city window',
  thumb: new URL('./thumb.jpg', import.meta.url).href,
  look: { season: 'auto', weather: 'rain', time: 'auto', vibe: 'rainy', lights: true },
  stats: ['flakes'],
  themes: THEMES,                    // its theme music (music.js)
  init() {
    if (acc.init()) {
      try { prog = program(FS); progG = program(GBUF); progL = program(LIGHT); }
      catch (e) { acc.ok = false; }
    }
    if (!acc.ok) prog = program(FALLBACK);
  },
  resize() { layoutRoom(); acc.resize(); },
  step(dt, t) { stepRoom(dt, t); },
  tap(x, y, t) { return !!tapRoom(x, y, t); },
  hover(x, y) { return !!hitRoom(x, y); },  // shows a hand over the lamp, the cat and the glass
  tip: 'click the lamp, the cat or the window',
  space() { toggleLamp(); },
  draw(t) {
    const L = light();
    const set = p => { shared(p, t); uniforms(p, L); };
    if (acc.ok) {
      acc.gbuffer(progG, set, room.catBox);   // all of it after a resize; then just the cat
      acc.light(progL, set, .018);
    }
    begin(prog); set(prog);
    gl.uniform4f(prog.u('uWin'), ...room.win);
    gl.uniform1f(prog.u('uWinter'), P.winter);
    gl.uniform3fv(prog.u('uTaps'), room.taps);
    if (acc.ok) acc.bind(prog);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  },
};
