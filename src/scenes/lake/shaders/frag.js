// The lakeside's scene pass: shared uniforms, noise and falling particles from render/shaders,
// the 3D model (scene.glsl.js), then colouring, the far view, the water and the moving things
// (main.glsl.js). NOGB: the browser can't render to float textures, so this pass works out
// what each cell sees by itself, every frame, with simpler light.
import common from '../../../render/shaders/common.glsl.js';
import effects from '../../../render/shaders/effects.glsl.js';
import scene from './scene.glsl.js';
import main from './main.glsl.js';

const body = [common, effects, scene, main].join('\n');
export default '#version 300 es\n' + body;
export const FALLBACK = '#version 300 es\n#define NOGB\n' + body;
