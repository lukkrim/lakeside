// Photo scene pass: the visitor's photo, one pixel per character cell, shown as it is.
// A real photo already has its own light and weather, so none of the lake's season, weather
// or time of day is laid over it. It writes the same thing the lake scene does (colour +
// glow), so bloom and the dot/ASCII display pass work unchanged.
export default /* glsl */ `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D uImg;
uniform vec2 uGrid;
uniform vec2 uSpan, uCenter; // the part of the photo on screen, in the photo's 0..1 coordinates

void main(){
  ivec2 c=ivec2(int(gl_FragCoord.x), int(uGrid.y)-1-int(gl_FragCoord.y));
  vec2 s=(vec2(c)+.5)/uGrid;
  float R=uGrid.x/uGrid.y;

  // the photo (mipmapped, so each cell gets the average of the pixels it covers)
  vec2 uv=uCenter+(s-.5)*uSpan, cuv=clamp(uv,0.,1.);
  float off=length((uv-cuv)*vec2(R,1.));
  vec3 pic=texture(uImg, cuv).rgb;
  // "fit" margins: the photo's edge, blurred out and dimmed, instead of black bars
  vec3 edge=textureLod(uImg, cuv, 5.+off*8.).rgb*(.4-.2*smoothstep(0.,.6,off));
  vec3 col=off>0. ? edge : pic;

  // dots and glyphs only light part of each cell, so lift the photo to read at its real
  // brightness, rolling the highlights off gently instead of clipping them
  col*=1.16; vec3 kn=step(vec3(.82),col); col=mix(col, .82+(col-.82)/(1.+(col-.82)*2.5), kn);
  o=vec4(clamp(col,0.,1.), 0.);
}`;
