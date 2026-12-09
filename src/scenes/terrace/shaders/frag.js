// The terrace's scene pass: shared uniforms and particles, the 3D room (scene.glsl.js), then
// colouring and the things that move (main.glsl.js). NOGB: the browser can't render to float
// textures, so this pass works out what each cell sees by itself, every frame, with a simple
// sky light instead of bounced light.
import common from '../../../render/shaders/common.glsl.js';
import effects from '../../../render/shaders/effects.glsl.js';
import scene from './scene.glsl.js';
import main from './main.glsl.js';

const body = [common, effects, scene, main].join('\n');
export default '#version 300 es\n' + body;
export const FALLBACK = '#version 300 es\n#define NOGB\n' + body;
