// The lakeside's scene pass: renders one pixel per character cell into an offscreen texture.
// Plain GLSL strings joined in dependency order: the shared pieces from render/shaders, then
// the lake's own.
import common from '../../../render/shaders/common.glsl.js';
import sky from '../../../render/shaders/sky.glsl.js';
import effects from '../../../render/shaders/effects.glsl.js';
import far from './far.glsl.js';
import shadows from './shadows.glsl.js';
import shore from './shore.glsl.js';
import swing from './swing.glsl.js';
import water from './water.glsl.js';
import tree from './tree.glsl.js';
import main from './main.glsl.js';

export default '#version 300 es\n' + [common, sky, far, shadows, shore, swing, water, tree, effects, main].join('\n');
