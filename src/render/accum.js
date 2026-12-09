// The buffers behind the 3D scenes (terrace, rainy window). Their cameras never move, so:
//   G-buffer   what each cell sees: the point it hits and its material (gA), the surface
//              direction and distance (gB). Float textures, written when the grid changes, or
//              only inside a small box for something that moves (the cat).
//   light      a running average of light that's expensive to work out (soft shadows, bounced
//              light). Each frame the scene's LIGHT pass adds one more sample; two half-float
//              textures, ping-ponged. After a second or so it settles like a long-exposure photo.
// Needs EXT_color_buffer_float; without it ok is false and the scene falls back to simpler light.
import { gl, tex, fbo } from './gl.js';
import { G } from '../state/grid.js';

export function makeAccum() {
  const T = {};
  let cur = 0, frame = 0;
  const into = f => { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, G.W, G.H); };
  const bindTex = (p, name, unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(p.u(name), unit); };

  const A = {
    ok: false,
    dirty: true,
    init() { A.ok = !!gl.getExtension('EXT_color_buffer_float'); return A.ok; },
    resize() {
      if (!A.ok) return;
      for (const k of ['gA', 'gB', 'a0', 'a1']) if (T[k]) gl.deleteTexture(T[k]);
      for (const k of ['fA', 'fB', 'f0', 'f1']) if (T[k]) gl.deleteFramebuffer(T[k]);
      T.gA = tex(G.W, G.H, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST); T.fA = fbo(T.gA);
      T.gB = tex(G.W, G.H, gl.RGBA32F, gl.RGBA, gl.FLOAT, gl.NEAREST); T.fB = fbo(T.gB);
      T.a0 = tex(G.W, G.H, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.NEAREST); T.f0 = fbo(T.a0);
      T.a1 = tex(G.W, G.H, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, gl.NEAREST); T.f1 = fbo(T.a1);
      gl.clearColor(0, 0, 0, 0);
      for (const f of [T.f0, T.f1]) { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.clear(gl.COLOR_BUFFER_BIT); }
      A.dirty = true; frame = 0;
    },
    // Write the G-buffer with progG (its uWhich picks the half: 0 = point + material,
    // 1 = normal + distance). Whole grid when dirty; otherwise only inside box (cells: x0, y0
    // top-left, x1, y1 bottom-right, y down), if given. set(p) sets the scene's own uniforms.
    gbuffer(progG, set, box) {
      if (!A.dirty && !box) return;
      gl.useProgram(progG); set(progG);
      if (!A.dirty) {
        const x0 = Math.max(0, Math.floor(box[0])), x1 = Math.min(G.W, Math.ceil(box[2]));
        const y0 = Math.max(0, Math.floor(box[1])), y1 = Math.min(G.H, Math.ceil(box[3]));
        if (x1 <= x0 || y1 <= y0) return;
        gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, G.H - y1, x1 - x0, y1 - y0);
      }
      into(T.fA); gl.uniform1i(progG.u('uWhich'), 0); gl.drawArrays(gl.TRIANGLES, 0, 3);
      into(T.fB); gl.uniform1i(progG.u('uWhich'), 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.disable(gl.SCISSOR_TEST);
      if (A.dirty) frame = 0;
      A.dirty = false;
    },
    // One more sample of light into the running average. wI / wS: the floor of the blend
    // weights for the colour (bounced light) and alpha (a shadow) channels: lower = smoother,
    // slower to follow change.
    light(progL, set, wI = .025, wS = .12) {
      const prev = cur, next = 1 - cur;
      gl.useProgram(progL); set(progL);
      into(next ? T.f1 : T.f0);
      bindTex(progL, 'uGA', 0, T.gA); bindTex(progL, 'uGB', 1, T.gB); bindTex(progL, 'uPrev', 2, prev ? T.a1 : T.a0);
      gl.uniform1f(progL.u('uFrame'), frame % 4096);
      gl.uniform1f(progL.u('uWI'), Math.max(1 / (frame + 1), wI));
      gl.uniform1f(progL.u('uWS'), Math.max(1 / (frame + 1), wS));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      cur = next; frame++;
    },
    // Hand the G-buffer and the light average to the scene pass (call after begin()).
    bind(prog) {
      bindTex(prog, 'uGA', 0, T.gA); bindTex(prog, 'uGB', 1, T.gB); bindTex(prog, 'uAcc', 2, cur ? T.a1 : T.a0);
    },
  };
  return A;
}
