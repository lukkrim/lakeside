// Helpers every scene's draw() uses: start the scene pass (one pixel per character cell,
// drawn into the offscreen target the renderer owns) and set the uniforms all built-in scenes
// share (time, grid, the eased look P, sun, moon, lightning, the music's beat).
import { gl } from './gl.js';
import { G } from '../state/grid.js';
import { P } from '../state/params.js';
import { bolt } from '../world/lightning.js';
import { Sound } from '../audio/index.js';
import { ui } from '../state/settings.js';

export const target = { fbo: null }; // set by renderer.resize()

export function begin(p) {
  gl.useProgram(p);
  gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo); gl.viewport(0, 0, G.W, G.H);
}

export const U3 = (p, n, v) => gl.uniform3f(p.u(n), v[0], v[1], v[2]);
const V3 = ['skyTop', 'skyHz', 'sun', 'tint', 'leafD', 'leafM', 'leafL', 'accent', 'grassD', 'grassL', 'water', 'forestD', 'forestL', 'forestAcc', 'bark'];
const V1 = ['amb', 'night', 'sunVis', 'clouds', 'gloom', 'rain', 'snow', 'fog', 'wind', 'storm', 'foliage', 'strand', 'strandLen', 'accentAmt', 'forestAccAmt', 'bareForest', 'flowers', 'litter', 'rays', 'petals', 'leaves', 'mtnSnow', 'snowCover', 'fireflies', 'lights', 'sparkle'];
const cap = k => 'u' + k[0].toUpperCase() + k.slice(1);

export function shared(p, t) {
  const { W, H, R } = G;
  gl.uniform2f(p.u('uGrid'), W, H); gl.uniform1f(p.u('uT'), t); gl.uniform1f(p.u('uPS'), G.ps);
  for (const k of V3) U3(p, cap(k), P[k]);
  for (const k of V1) gl.uniform1f(p.u(cap(k)), P[k]);
  gl.uniform1f(p.u('uFlash'), bolt.flash * 0.6);
  // the fairy lights glow a little brighter on the beat (not with "reduce flashing" on)
  gl.uniform1f(p.u('uBeat'), ui.calm ? 0 : Sound.beatPulse());
  gl.uniform2f(p.u('uSunPos'), P.sunP * R, P.sunV);
  gl.uniform2f(p.u('uMoonPos'), P.moonP * R, P.moonV);
  gl.uniform2f(p.u('uSunDir'), P.sunDirX, P.sunDirY);
  gl.uniform1f(p.u('uSunEl'), P.sunEl);
  gl.uniform1f(p.u('uMoonPhase'), P.moonPhase);
  gl.uniform1f(p.u('uMoonUp'), P.moonUp);
  gl.uniform2fv(p.u('uBolt'), bolt.pts); gl.uniform1f(p.u('uBoltA'), bolt.a);
}
