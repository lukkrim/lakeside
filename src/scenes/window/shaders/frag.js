// The rainy window's scene pass: the shared uniforms, noise, sky and falling particles from
// render/shaders, then the window, glass and room (main.glsl.js).
import common from '../../../render/shaders/common.glsl.js';
import sky from '../../../render/shaders/sky.glsl.js';
import effects from '../../../render/shaders/effects.glsl.js';
import main from './main.glsl.js';

export default '#version 300 es\n' + [common, sky, effects, main].join('\n');
