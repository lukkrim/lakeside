// The rainy window: a cosy desk in front of a big window over a city.
//   room.js     layout (fits any screen) and the lamp, the cat and drops you tap onto the glass
//   sounds.js   rain on the glass, drips, the city's hum, the lamp's click
//   music.js    its theme music: rainy day, late night, café (felt piano, brushes)
//   shaders/    the scene pass (frag.js joins the shared sky and particles with main.glsl.js)
import { gl, program } from '../../render/gl.js';
import { begin, shared } from '../../render/pass.js';
import { P } from '../../state/params.js';
import FS from './shaders/frag.js';
import { room, layoutRoom, stepRoom, tapRoom, hitRoom, toggleLamp } from './room.js';
import './sounds.js';
import { THEMES } from './music.js';

let prog = null;

export default {
  id: 'window', name: 'rainy window', blurb: 'a cosy desk by a city window',
  thumb: new URL('./thumb.jpg', import.meta.url).href,
  look: { season: 'auto', weather: 'rain', time: 'auto', vibe: 'rainy', lights: true },
  stats: ['flakes'],
  themes: THEMES,                    // its theme music (music.js)
  init() { prog = program(FS); },
  resize() { layoutRoom(); },
  step(dt, t) { stepRoom(dt, t); },
  tap(x, y, t) { return !!tapRoom(x, y, t); },
  hover(x, y) { return !!hitRoom(x, y); },  // shows a hand over the lamp, the cat and the glass
  tip: 'click the lamp, the cat or the window',
  space() { toggleLamp(); },
  draw(t) {
    const p = prog;
    begin(p);
    shared(p, t);
    gl.uniform4f(p.u('uWin'), ...room.win);
    gl.uniform1f(p.u('uMull'), room.mull); gl.uniform1f(p.u('uDesk'), room.desk);
    gl.uniform1f(p.u('uLamp'), room.lampLvl); gl.uniform1f(p.u('uLook'), room.look);
    gl.uniform1f(p.u('uWinter'), P.winter); gl.uniform1f(p.u('uS'), room.scale);
    gl.uniform2f(p.u('uPlantP'), ...room.plant); gl.uniform2f(p.u('uCatP'), ...room.cat);
    gl.uniform2f(p.u('uMugP'), ...room.mug); gl.uniform2f(p.u('uLampP'), ...room.lamp);
    gl.uniform3fv(p.u('uTaps'), room.taps);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  },
};
