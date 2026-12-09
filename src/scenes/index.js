// The scenes, and switching between them.
//
// Each scene lives in its own folder (lake/, window/, terrace/, photo/) and exports the same shape:
//   id, name, blurb, thumb     for the gallery (built-in scenes)
//   look                       its starting season / weather / time / vibe / fairy lights
//   stats                      which numbers the corner HUD shows
//   themes                     its theme music (music.js), shown by the vibe picker
//   init()                     compile its shaders (once)
//   resize()                   after the grid changes
//   step(dt, t)                per frame while it's showing
//   draw(t)                    render the scene pass
//   tap(x, y, t), space()      a click / tap on the scene (scene units) and the space key
//   hover(x, y)                optional: is there something to tap here? (shows a hand)
//   tip                        optional: a one-time hint about what to tap, the first visit
//
// Switching fades the picture out, swaps while it's dark (bringing back that scene's own
// settings), and fades in. The choice is remembered, so a returning visitor reopens what they
// were looking at (or the lake, if that photo is gone).
import { store } from '../core/storage.js';
import { ui, loadLook, saveLook } from '../state/settings.js';
import { OPTIONS } from '../config/presets.js';
import { scene, changed } from './state.js';
import { getPhoto } from './photo/store.js';
import lake from './lake/index.js';
import window_ from './window/index.js';
import terrace from './terrace/index.js';
import photo from './photo/index.js';

export { scene, onScene } from './state.js';

// The hand-built scenes, in gallery order; visitors' photos come after them.
export const BUILTIN = [lake, window_, terrace];
export const ALL = [...BUILTIN, photo];
export const LAKE = 'lake';
export const isBuiltin = id => BUILTIN.some(s => s.id === id);
export const builtinName = id => BUILTIN.find(s => s.id === id)?.name;
export const isPhoto = () => !isBuiltin(ui.scene);
// 'lake', 'window', ... or 'photo'
export const sceneKind = () => (isBuiltin(ui.scene) ? ui.scene : 'photo');
export const current = () => BUILTIN.find(s => s.id === ui.scene) || photo;

// Each built-in scene keeps its own settings; photos share one set.
const lookKey = id => (isBuiltin(id) ? id : 'photo');
const lookOf = id => BUILTIN.find(s => s.id === id)?.look || photo.look;
const sceneOf = id => BUILTIN.find(s => s.id === id) || photo;
// The vibe picker lists the scene's own themes: [id, name, tooltip]
const themeOptions = s => s.themes.map(t => [t.id, t.name, `${t.prog.map(c => c.n).join(' · ')} — ${t.desc}, ${t.bpm} bpm`]);
export const useLook = id => { OPTIONS.vibe = themeOptions(sceneOf(id)); loadLook(lookKey(id), lookOf(id)); };
export const keepLook = () => saveLook(lookKey(ui.scene));

async function decodeBlob(blob) {
  try { return await createImageBitmap(blob); } catch (e) {
    const url = URL.createObjectURL(blob);
    try { const img = new Image(); img.src = url; await img.decode(); return img; } finally { URL.revokeObjectURL(url); }
  }
}

const OUT = 0.2, IN = 0.45; // seconds
let seq = 0;
const waitDark = () => new Promise(res => { const t = () => (scene.fade <= 0.001 ? res() : requestAnimationFrame(t)); t(); });

// Show a built-in scene or a photo by id. Resolves to false if the photo couldn't be loaded.
export async function showScene(id, { instant } = {}) {
  const my = ++seq;
  scene.fadeTo = 0;
  if (instant) scene.fade = 0;
  let rec = null, img = null;
  const builtin = isBuiltin(id);
  if (!builtin) {
    try { rec = await getPhoto(id); img = rec && await decodeBlob(rec.blob); } catch (e) { img = null; }
  }
  if (my !== seq) return false; // a newer choice won
  await waitDark();
  if (my !== seq) return false;
  const ok = builtin || !!img;
  if (scene.img && scene.img.close && scene.img !== img) scene.img.close();
  scene.img = ok && !builtin ? img : null;
  scene.rec = ok && !builtin ? rec : null;
  scene.version++;
  const was = lookKey(ui.scene);
  ui.scene = ok ? id : LAKE;
  ui.frame = scene.rec?.frame.fit ? 'fit' : 'fill';
  if (lookKey(ui.scene) !== was) useLook(ui.scene);
  store.set('scene', ui.scene);
  scene.fadeTo = 1;
  changed('scene');
  return ok;
}

export function stepFade(dt) {
  const d = scene.fadeTo - scene.fade;
  if (!d) return;
  const r = dt / (d < 0 ? OUT : IN);
  scene.fade = Math.abs(d) <= r ? scene.fadeTo : scene.fade + Math.sign(d) * r;
}
