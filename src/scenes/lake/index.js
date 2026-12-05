// The lakeside: a rope swing under an old tree over a lake, forest and mountains behind.
//   bake.js     builds the tree, limbs, vines, swing anchors and fairy lights (on resize)
//   swing.js    swing physics and bird flocks
//   sounds.js   rain on the water, lapping, crickets, birds, the swing's creak and push
//   music.js    its theme music: cozy, wistful, dreamy (electric piano, lazy swing)
//   shaders/    the scene pass (frag.js joins the pieces)
import { gl, program, tex } from '../../render/gl.js';
import { begin, shared } from '../../render/pass.js';
import { G } from '../../state/grid.js';
import FS from './shaders/frag.js';
import { bakeScene } from './bake.js';
import { swingS, birds, stepSwing, stepBirds, pushSwing } from './swing.js';
import './sounds.js';
import { THEMES } from './music.js';

let prog = null;
const T = {};                         // the baked tree / vines / lights as float textures
const birdBuf = new Float32Array(18);

function upload({ cell, cell2, col, wood }) {
  const { W, H } = G;
  for (const k of ['cell', 'cell2', 'col', 'wood']) if (T[k]) gl.deleteTexture(T[k]);
  T.wood = tex(W, H, gl.R32F, gl.RED, gl.FLOAT, gl.NEAREST, wood);
  T.cell = tex(W, H, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST, cell);
  T.cell2 = tex(W, H, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST, cell2);
  T.col = tex(W, 2, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST, col);
}

export default {
  id: 'lake', name: 'lakeside', blurb: 'the original scene',
  thumb: new URL('./thumb.jpg', import.meta.url).href,
  // this scene's own starting settings (each scene remembers its own; see state/settings.js)
  look: { season: 'auto', weather: 'auto', time: 'auto', vibe: 'cozy', lights: true },
  stats: ['spark', 'flakes', 'swing'],
  themes: THEMES,                    // its theme music (music.js)
  init() { prog = program(FS); },
  resize() { upload(bakeScene()); },
  step(dt, t) { stepSwing(dt, t); stepBirds(dt); },
  tap(x) { pushSwing(x / G.R); return true; },
  space() { pushSwing(0); },
  tip: 'click anywhere to push the swing',   // (the whole scene pushes it, so no hover())
  draw(t) {
    const p = prog, sw = G.swing;
    begin(p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.cell); gl.uniform1i(p.u('uCell'), 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T.cell2); gl.uniform1i(p.u('uCell2'), 1);
    gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, T.col); gl.uniform1i(p.u('uCol'), 2);
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, T.wood); gl.uniform1i(p.u('uWood'), 3);
    shared(p, t);
    gl.uniform4f(p.u('uSw'), sw.pivot[0], sw.pivot[1], sw.L, swingS.th);
    gl.uniform4f(p.u('uAt'), sw.A[0], sw.A[1], sw.B[0], sw.B[1]);
    gl.uniform2f(p.u('uSeat'), sw.half, 0.014);
    gl.uniform1f(p.u('uVw'), sw.vw); gl.uniform1f(p.u('uTx'), G.tx);
    const nb = Math.min(6, birds.length);
    for (let i = 0; i < nb; i++) { birdBuf[i * 3] = birds[i].x; birdBuf[i * 3 + 1] = birds[i].y; birdBuf[i * 3 + 2] = birds[i].ph; }
    gl.uniform3fv(p.u('uBirds'), birdBuf); gl.uniform1i(p.u('uBirdN'), nb);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  },
};
