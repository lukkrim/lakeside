// The visitor's own photo, drawn as it is (no season, weather or time laid over it).
//   store.js     photos kept in this browser (IndexedDB); import shrinks and thumbnails them
//   framing.js   fill / fit, pan and zoom, saved per photo
//   gestures.js  drag, scroll / pinch and double-click on the scene to frame it
//   thumbs.js    dot / ASCII gallery thumbnails
import { gl, program } from '../../render/gl.js';
import { begin } from '../../render/pass.js';
import { G } from '../../state/grid.js';
import FS from './shaders/frag.js';
import { scene } from '../state.js';
import { view } from './framing.js';
import { THEMES } from '../lake/music.js';

let prog = null, tex = null, texVer = -1;

// The current photo as a mipmapped texture (uploaded again only when the photo changes).
function photoTex() {
  if (scene.version === texVer) return tex;
  texVer = scene.version;
  if (tex) { gl.deleteTexture(tex); tex = null; }
  if (!scene.img) return null;
  tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, scene.img);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return tex;
}

export default {
  id: 'photo',
  // photos share one set of settings (only the vibe applies to them)
  look: { season: 'auto', weather: 'auto', time: 'auto', vibe: 'cozy', lights: true },
  stats: [],
  themes: THEMES,   // photos play the lakeside's themes
  init() { prog = program(FS); },
  draw() {
    const t = photoTex(); if (!t) return false;   // still loading: nothing to draw yet
    const p = prog, v = view();
    begin(p);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(p.u('uImg'), 0);
    gl.uniform2f(p.u('uGrid'), G.W, G.H);
    gl.uniform2f(p.u('uSpan'), v.span[0], v.span[1]); gl.uniform2f(p.u('uCenter'), v.c[0], v.c[1]);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return true;
  },
};
