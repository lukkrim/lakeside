// One big triangle that covers the screen.
export default `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;
