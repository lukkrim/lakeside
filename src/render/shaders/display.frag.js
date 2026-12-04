// Final pass: draws each cell as a dot or an ASCII glyph, adds bloom, vignette and grain.
export default `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D uScene, uBloom, uAtlas;
uniform vec2 uCanvas, uGrid; uniform float uCellPx, uGlyphs, uT, uFade; uniform int uMode;
uniform float uCov[16]; // ink coverage of each glyph, sorted ascending (see atlas.js)
float h21(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
void main(){
  vec2 fc=vec2(gl_FragCoord.x, uCanvas.y-gl_FragCoord.y);
  vec2 g=fc/uCellPx; vec2 cell=floor(g); vec2 uv=g-cell;
  vec4 s=texelFetch(uScene, ivec2(int(cell.x), int(uGrid.y-1.-cell.y)), 0);
  float lum=dot(s.rgb, vec3(.3,.59,.11));
  vec3 c;
  if(uMode==1){
    float d=length(uv-.5); float r=.36+.12*sqrt(lum); float aa=1.3/uCellPx;
    c=s.rgb*smoothstep(r+aa,r-aa,d)*1.15+s.rgb*.1;
  } else {
    // Pick the glyph whose ink coverage best suits the cell's brightness (never blank), then
    // brighten it by exactly what its thin strokes need so the cell averages what a dot would.
    // A dot grows with brightness, so a dark cell gives back less of its colour than a bright
    // one: TARGET follows the same curve (the dot's area as drawn above, plus its faint halo).
    // A flat target made shadows brighter in ASCII than in dots and flattened the picture.
    const float FILL=.2;            // minimum tinted backdrop behind every glyph
    float dr=.36+.12*sqrt(lum);
    float TARGET=1.15*3.14159*dr*dr+.1;   // .57 in the darkest cells up to .93 in the brightest
    float want=clamp(lum*1.15, uCov[1], uCov[15]);
    int idx=15;
    for(int i=1;i<16;i++){ if(uCov[i]>=want){ idx=i; break; } }
    float cov=max(uCov[idx], .02);
    float gain=clamp((TARGET-FILL*(1.-cov))/cov, 1., 5.);
    vec3 ink=s.rgb*gain; ink/=max(1., max(ink.r, max(ink.g, ink.b)));   // keep the hue when boosting
    vec2 auv=vec2((float(idx)+uv.x)/uGlyphs, uv.y);
    vec2 dx=dFdx(g)*vec2(1./uGlyphs,1.), dy=dFdy(g)*vec2(1./uGlyphs,1.);
    float gl=textureGrad(uAtlas, auv, dx, dy).r;
    // Bright cells need more light than even the densest glyph can give, so the backdrop
    // lifts just enough to make up the rest (the glyph stays brighter than its backdrop).
    float inkL=dot(ink, vec3(.3,.59,.11));
    float fill=clamp((TARGET*lum-inkL*cov)/max(lum*(1.-cov),1e-3), FILL, .85);
    c=mix(s.rgb*fill, ink, gl);
  }
  vec2 buv=vec2(g.x/uGrid.x, 1.-g.y/uGrid.y);
  c+=texture(uBloom, buv).rgb*.75;
  vec2 vu=fc/uCanvas-.5; c*=1.-.42*dot(vu*vec2(1.05,1.35), vu*vec2(1.05,1.35));
  c*=uFade; // fades through dark when switching scenes
  c+=(h21(fc+fract(uT)*100.)-.5)*.02;
  o=vec4(c,1.);
}`;
