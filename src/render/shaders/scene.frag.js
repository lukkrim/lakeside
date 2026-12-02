// Scene pass: renders one pixel per character cell into an offscreen texture.
// The pieces are plain GLSL strings joined in dependency order.
import common from './common.glsl.js';
import scenery from './scenery.glsl.js';
import shadows from './shadows.glsl.js';
import shore from './shore.glsl.js';
import swing from './swing.glsl.js';
import water from './water.glsl.js';
import tree from './tree.glsl.js';
import effects from './effects.glsl.js';
import main from './scene-main.glsl.js';

export default '#version 300 es\n' + [common, scenery, shadows, shore, swing, water, tree, effects, main].join('\n');
