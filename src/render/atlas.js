// Renders the ASCII ramp into a texture the display shader samples per cell.
//
// Each character's "ink coverage" (how much of its cell is lit) is measured from the rendered
// pixels, and the ramp is stored sorted by it. The display shader uses those numbers to pick a
// glyph for each cell's brightness and to boost thin glyphs, so ASCII mode is as bright as dots.
import { gl } from './gl.js';

// Candidate characters (any order; they get sorted by measured coverage).
const CHARS = " .,:;-~=+*ox%#&@";
export const GLYPHS = CHARS.length;

let atlasTex = null;
const coverage = new Float32Array(GLYPHS); // sorted ascending, matches atlas order

export function buildAtlas() {
  const S = 64, font = `700 ${Math.round(S * 0.92)}px "JetBrains Mono", ui-monospace, Menlo, monospace`;
  const draw = (ctx, ch, i) => ctx.fillText(ch, i * S + S / 2, S * 0.53);
  const setup = ctx => { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, ctx.canvas.width, S); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = font; };

  // 1. measure
  const m = document.createElement('canvas'); m.width = S * GLYPHS; m.height = S;
  const mc = m.getContext('2d', { willReadFrequently: true }); setup(mc);
  [...CHARS].forEach((ch, i) => draw(mc, ch, i));
  const px = mc.getImageData(0, 0, m.width, S).data;
  const measured = [...CHARS].map((ch, i) => {
    let sum = 0;
    for (let y = 0; y < S; y++) for (let x = i * S; x < (i + 1) * S; x++) sum += px[(y * m.width + x) * 4];
    return { ch, cov: sum / (255 * S * S) };
  }).sort((a, b) => a.cov - b.cov);
  measured.forEach((g, i) => { coverage[i] = g.cov; });

  // 2. draw the sorted atlas
  const cv = document.createElement('canvas'); cv.width = S * GLYPHS; cv.height = S;
  const x = cv.getContext('2d'); setup(x);
  measured.forEach((g, i) => draw(x, g.ch, i));
  if (!atlasTex) atlasTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, atlasTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
}
export const getAtlas = () => atlasTex;
export const getCoverage = () => coverage;
