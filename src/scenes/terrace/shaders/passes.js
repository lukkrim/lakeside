// The terrace's two helper passes, each one fragment shader drawn over the whole grid:
//
//   GBUF   once per grid size (the camera never moves): what each cell sees. Pass 0 writes the
//          point it hits and its material, pass 1 the surface direction and distance.
//   LIGHT  every frame: one more sample of the sun's shadow (from a slightly different point of
//          the sun's disc each frame, so edges come out soft) and one ray of bounced light,
//          blended into a running average. After a second or two it settles into what a slow
//          photograph would show; when the sun moves, the average follows.
import common from '../../../render/shaders/common.glsl.js';
import scene from './scene.glsl.js';

const head = '#version 300 es\n' + common + scene;

export const GBUF = head + /* glsl */ `
uniform int uWhich;
void main(){
  W=uGrid.x; H=uGrid.y;
  vec2 cell=vec2(floor(gl_FragCoord.x), H-1.-floor(gl_FragCoord.y));
  vec3 d=camRay(cell, uGrid);
  vec2 h=march(uCam, d, 40., 160);
  if(h.y==M_NONE){ o= uWhich==0 ? vec4(0.) : vec4(0.,0.,0.,-1.); return; }
  vec3 p=uCam+d*h.x;
  o= uWhich==0 ? vec4(p, h.y) : vec4(calcNormal(p), h.x);
}
`;

export const LIGHT = head + /* glsl */ `
uniform highp sampler2D uGA, uGB, uPrev;
uniform float uFrame, uWI, uWS;   // frame count; blend weights for bounce light and shadow
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy);
  vec4 A=texelFetch(uGA,px,0), B=texelFetch(uGB,px,0);
  if(A.w<.5){ o=vec4(0.); return; }
  vec3 p=A.xyz, n=B.xyz;
  vec2 rnd=fract(h22(vec2(px)*1.37+3.1)+vec2(uFrame*.6180339, uFrame*.7548777));
  // the key light's shadow, from a random point on its disc
  vec3 kd=uKeyDir;
  vec3 ta=normalize(cross(kd, abs(kd.y)<.9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.))), tb=cross(kd,ta);
  float ang=rnd.x*6.2832, rr=sqrt(rnd.y)*.03;
  vec3 l=normalize(kd+ta*cos(ang)*rr+tb*sin(ang)*rr);
  float sh= dot(n,l)>0. ? shadowRay(p+n*.003, l, 40., 56) : 0.;
  // one ray of bounced light in a random direction over the surface (cosine-weighted)
  vec2 r2=fract(rnd*vec2(1.9,2.3)+.31);
  vec3 a=abs(n.x)>.9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.);
  vec3 tx=normalize(cross(n,a)), ty=cross(n,tx);
  float rad=sqrt(r2.x), ph=6.2832*r2.y;
  vec3 dir=tx*rad*cos(ph)+ty*rad*sin(ph)+n*sqrt(1.-r2.x);
  vec3 o2=p+n*.01;
  vec2 h=march(o2, dir, 18., 80);
  vec3 L;
  if(h.y==M_NONE) L=min(skyLight(dir), vec3(1.25));
  else {
    vec3 q=o2+dir*h.x, nq=calcNormal(q), al=baseColour(h.y,q);
    float s2= dot(nq,uKeyDir)>0. ? shadowRay(q+nq*.003, uKeyDir, 16., 28) : 0.;
    // what that surface sends back: its own sunlight, the lamp, and a little for further bounces
    L=al*(uKeyCol*max(dot(nq,uKeyDir),0.)*s2 + lampLight(q,nq) + (uSkyLo+uSkyHi)*.16);
  }
  vec4 prev=texelFetch(uPrev,px,0);
  o=vec4(mix(prev.rgb, L, uWI), mix(prev.a, sh, uWS));
}
`;
