// Separable blur used for the glow (bloom). uExtract=1 on the first pass picks out bright/emissive cells.
export default `#version 300 es
precision highp float;
out vec4 o; uniform sampler2D uSrc; uniform vec2 uDir; uniform int uExtract; uniform float uStep;
void main(){
  ivec2 c=ivec2(gl_FragCoord.xy); ivec2 sz=textureSize(uSrc,0);
  vec3 s=vec3(0.); float ws=0.;
  for(int k=-7;k<=7;k++){
    float w=exp(-float(k*k)/20.);
    vec4 t=texelFetch(uSrc, clamp(c+ivec2(uDir*float(k)*uStep), ivec2(0), sz-1), 0);
    vec3 v= uExtract==1 ? t.rgb*(t.a*1.7+smoothstep(.86,1.,dot(t.rgb,vec3(.3,.59,.11)))*.3) : t.rgb;
    s+=v*w; ws+=w;
  }
  o=vec4(s/ws,1.);
}`;
