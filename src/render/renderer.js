// Owns the GPU side: the render targets and the passes drawn every frame:
//   scene   the showing scene draws one pixel per character cell (scenes/*/index.js draw())
//   bloom   two blur passes for the glow
//   display each cell as a dot or an ASCII glyph
import { gl, canvas, program, tex, fbo, initQuad } from './gl.js';
import { GLYPHS, buildAtlas, getAtlas, getCoverage } from './atlas.js';
import FS_BLUR from './shaders/bloom.frag.js';
import FS_SHOW from './shaders/display.frag.js';
import { target } from './pass.js';
import { CELL_CSS } from '../config/presets.js';
import { ui } from '../state/settings.js';
import { G } from '../state/grid.js';
import { scene, current, ALL, BUILTIN } from '../scenes/index.js';

const T = {}; // textures + framebuffers
let progBlur, progShow;

export function initRenderer() {
  progBlur = program(FS_BLUR); progShow = program(FS_SHOW);
  for (const s of ALL) s.init();
  initQuad();
  buildAtlas();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(buildAtlas);
}

// Size the canvas and character grid to the window, then rebuild targets and scene data.
export function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const vw = window.innerWidth, vh = window.innerHeight;
  canvas.width = Math.round(vw * dpr); canvas.height = Math.round(vh * dpr);
  const cellPx = CELL_CSS[ui.detail] * (vw < 620 ? 0.9 : 1) * dpr;
  G.cellPx = cellPx;
  G.W = Math.ceil(canvas.width / cellPx); G.H = Math.ceil(canvas.height / cellPx); G.R = G.W / G.H;
  G.ps = G.H / 170;
  for (const k of ['scene', 'bA', 'bB']) if (T[k]) gl.deleteTexture(T[k]);
  for (const k of ['fScene', 'fA', 'fB']) if (T[k]) gl.deleteFramebuffer(T[k]);
  T.scene = tex(G.W, G.H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST); T.fScene = fbo(T.scene); target.fbo = T.fScene;
  T.bA = tex(G.W, G.H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR); T.fA = fbo(T.bA);
  T.bB = tex(G.W, G.H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR); T.fB = fbo(T.bB);
  for (const s of ALL) s.resize?.();
}

export function draw(t) {
  // a photo that's still loading draws nothing; the picture is faded out meanwhile
  if (current().draw(t) === false) BUILTIN[0].draw(t);
  post(t);
}

function post(t) {
  const { W, H } = G;
  // ---- bloom (two separable passes at cell resolution)
  gl.useProgram(progBlur);
  gl.activeTexture(gl.TEXTURE0); gl.uniform1i(progBlur.u('uSrc'), 0);
  gl.uniform1f(progBlur.u('uStep'), Math.max(1, Math.round(G.ps)));
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.fA); gl.bindTexture(gl.TEXTURE_2D, T.scene);
  gl.uniform2f(progBlur.u('uDir'), 1, 0); gl.uniform1i(progBlur.u('uExtract'), 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.fB); gl.bindTexture(gl.TEXTURE_2D, T.bA);
  gl.uniform2f(progBlur.u('uDir'), 0, 1); gl.uniform1i(progBlur.u('uExtract'), 0); gl.drawArrays(gl.TRIANGLES, 0, 3);

  // ---- display pass
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height);
  gl.useProgram(progShow);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.scene); gl.uniform1i(progShow.u('uScene'), 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T.bB); gl.uniform1i(progShow.u('uBloom'), 1);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, getAtlas()); gl.uniform1i(progShow.u('uAtlas'), 2);
  gl.uniform2f(progShow.u('uCanvas'), canvas.width, canvas.height);
  gl.uniform2f(progShow.u('uGrid'), W, H);
  gl.uniform1f(progShow.u('uCellPx'), G.cellPx);
  gl.uniform1f(progShow.u('uGlyphs'), GLYPHS);
  gl.uniform1fv(progShow.u('uCov'), getCoverage());
  gl.uniform1f(progShow.u('uT'), t);
  gl.uniform1i(progShow.u('uMode'), ui.mode === 'dots' ? 1 : 0);
  gl.uniform1f(progShow.u('uFade'), scene.fade * scene.fade * (3 - 2 * scene.fade));
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
