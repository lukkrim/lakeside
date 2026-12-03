// Owns the GPU side: render targets, scene data textures and the three passes
// (scene -> bloom -> display) drawn every frame.
import { gl, canvas, program, tex, fbo, initQuad } from './gl.js';
import { GLYPHS, buildAtlas, getAtlas, getCoverage } from './atlas.js';
import FS_SCENE from './shaders/scene.frag.js';
import FS_BLUR from './shaders/bloom.frag.js';
import FS_SHOW from './shaders/display.frag.js';
import FS_PHOTO from './shaders/photo.frag.js';
import { CELL_CSS } from '../config/presets.js';
import { ui } from '../state/settings.js';
import { P } from '../state/params.js';
import { G } from '../state/grid.js';
import { bakeScene } from '../world/bake.js';
import { swingS, birds, bolt } from '../world/dynamics.js';
import { scene, view, isPhoto } from '../photo/scene.js';

const T = {}; // textures + framebuffers
let progScene, progBlur, progShow, progPhoto;

export function initRenderer() {
  progScene = program(FS_SCENE); progBlur = program(FS_BLUR); progShow = program(FS_SHOW); progPhoto = program(FS_PHOTO);
  initQuad();
  buildAtlas();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(buildAtlas);
}

// Upload the baked tree/vines/lights data as float textures.
function uploadScene({ cell, cell2, col }) {
  const { W, H } = G;
  for (const k of ['cell', 'cell2', 'col']) if (T[k]) gl.deleteTexture(T[k]);
  T.cell = tex(W, H, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST, cell);
  T.cell2 = tex(W, H, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST, cell2);
  T.col = tex(W, 2, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST, col);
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
  T.scene = tex(G.W, G.H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.NEAREST); T.fScene = fbo(T.scene);
  T.bA = tex(G.W, G.H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR); T.fA = fbo(T.bA);
  T.bB = tex(G.W, G.H, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, gl.LINEAR); T.fB = fbo(T.bB);
  uploadScene(bakeScene());
}

// The current photo as a mipmapped texture (re-uploaded only when the scene changes).
let photoVer = -1;
function photoTex() {
  if (scene.version === photoVer) return T.photo;
  photoVer = scene.version;
  if (T.photo) { gl.deleteTexture(T.photo); T.photo = null; }
  if (!scene.img) return null;
  const t = T.photo = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scene.img);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

function drawPhoto(ptex) {
  const { W, H } = G, p = progPhoto, v = view();
  gl.useProgram(p);
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.fScene); gl.viewport(0, 0, W, H);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, ptex); gl.uniform1i(p.u('uImg'), 0);
  gl.uniform2f(p.u('uGrid'), W, H);
  gl.uniform2f(p.u('uSpan'), v.span[0], v.span[1]); gl.uniform2f(p.u('uCenter'), v.c[0], v.c[1]);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}

const birdBuf = new Float32Array(18);
const U3 = (p, n, v) => gl.uniform3f(p.u(n), v[0], v[1], v[2]);
export function draw(t) {
  const ptex = isPhoto() ? photoTex() : null;
  if (ptex) drawPhoto(ptex);
  else drawLake(t);
  post(t);
}

function drawLake(t) {
  const { W, H, R } = G, sw = G.swing;
  // ---- scene pass
  gl.useProgram(progScene);
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.fScene); gl.viewport(0, 0, W, H);
  const p = progScene;
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T.cell); gl.uniform1i(p.u('uCell'), 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, T.cell2); gl.uniform1i(p.u('uCell2'), 1);
  gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, T.col); gl.uniform1i(p.u('uCol'), 2);
  gl.uniform2f(p.u('uGrid'), W, H); gl.uniform1f(p.u('uT'), t); gl.uniform1f(p.u('uPS'), G.ps);
  for (const k of ['skyTop', 'skyHz', 'sun', 'tint', 'leafD', 'leafM', 'leafL', 'accent', 'grassD', 'grassL', 'water', 'forestD', 'forestL', 'forestAcc', 'bark'])
    U3(p, 'u' + k[0].toUpperCase() + k.slice(1), P[k]);
  for (const k of ['amb', 'night', 'sunVis', 'clouds', 'gloom', 'rain', 'snow', 'fog', 'wind', 'storm', 'foliage', 'strand', 'strandLen', 'accentAmt', 'forestAccAmt', 'bareForest', 'flowers', 'litter', 'rays', 'petals', 'leaves', 'mtnSnow', 'snowCover', 'fireflies', 'lights', 'sparkle'])
    gl.uniform1f(p.u('u' + k[0].toUpperCase() + k.slice(1)), P[k]);
  gl.uniform1f(p.u('uFlash'), bolt.flash * 0.6);
  gl.uniform2f(p.u('uSunPos'), P.sunP * R, P.sunV);
  gl.uniform2f(p.u('uMoonPos'), P.moonP * R, P.moonV);
  gl.uniform2f(p.u('uSunDir'), P.sunDirX, P.sunDirY);
  gl.uniform1f(p.u('uSunEl'), P.sunEl);
  gl.uniform1f(p.u('uMoonPhase'), P.moonPhase);
  gl.uniform1f(p.u('uMoonUp'), P.moonUp);
  gl.uniform4f(p.u('uSw'), sw.pivot[0], sw.pivot[1], sw.L, swingS.th);
  gl.uniform4f(p.u('uAt'), sw.A[0], sw.A[1], sw.B[0], sw.B[1]);
  gl.uniform2f(p.u('uSeat'), sw.half, 0.014);
  gl.uniform1f(p.u('uVw'), sw.vw); gl.uniform1f(p.u('uTx'), G.tx);
  const nb = Math.min(6, birds.length);
  for (let i = 0; i < nb; i++) { birdBuf[i * 3] = birds[i].x; birdBuf[i * 3 + 1] = birds[i].y; birdBuf[i * 3 + 2] = birds[i].ph; }
  gl.uniform3fv(p.u('uBirds'), birdBuf); gl.uniform1i(p.u('uBirdN'), nb);
  gl.uniform2fv(p.u('uBolt'), bolt.pts); gl.uniform1f(p.u('uBoltA'), bolt.a);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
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
