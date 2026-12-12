// The lakeside's helper passes (the G-buffer and light buffers live in render/accum.js; the
// volume is made in ../index.js):
//
//   VOL    the scene's distance (and material) baked into a 3D texture, one slice per draw:
//          after a resize, and when the season changes how leafy the tree is
//   GBUF   what each cell sees (the exact model): the point and material; the surface
//          direction and distance. The lake's surface counts as a material (M_WATER).
//   LIGHT  every frame, through the volume, into the running average:
//            alpha  one more sample of the sun's (or moon's) soft shadow, from a random point
//                   of its disc
//            rgb    one ray of light from the sky or bounced off the tree and the bank
import common from '../../../render/shaders/common.glsl.js';
import scene from './scene.glsl.js';

const head = '#version 300 es\n' + common + scene;
const skySetup = /* glsl */ `
  float cm=uClouds*.7, grey=mix(.62,.07,uNight);
  gTop=mix(uSkyTop, vec3(grey*.82,grey*.86,grey*.92), cm);
  gHz=mix(uSkyHz, vec3(grey,grey*1.02,grey*1.05), cm*.85);
`;

export const VOL = head + /* glsl */ `
uniform vec3 uVolRes;
uniform float uSlice;
void main(){
  vec3 u=(vec3(floor(gl_FragCoord.xy), uSlice)+.5)/uVolRes;
  vec2 h=map(mix(VMIN, VMAX, u));
  o=vec4(clamp(h.x,-1.,1.), h.y, 0., 0.);
}
`;

export const GBUF = head + /* glsl */ `
uniform int uWhich;
void main(){
  W=uGrid.x; H=uGrid.y;
  vec2 cell=vec2(floor(gl_FragCoord.x), H-1.-floor(gl_FragCoord.y));
  vec3 d=camRay(cell, uGrid);
  vec2 h=marchView(uCam, d, 240);
  if(h.y==M_NONE){ o= uWhich==0 ? vec4(0.) : vec4(0.,0.,0.,-1.); return; }
  vec3 p=uCam+d*h.x;
  vec3 n= h.y==M_WATER ? vec3(0.,1.,0.) : calcNormal(p);
  o= uWhich==0 ? vec4(p, h.y) : vec4(n, h.x);
}
`;

export const LIGHT = head + /* glsl */ `
uniform highp sampler2D uGA, uGB, uPrev;
uniform float uFrame, uWI, uWS;
void main(){
  ${skySetup}
  ivec2 px=ivec2(gl_FragCoord.xy);
  vec4 ga=texelFetch(uGA,px,0), gb=texelFetch(uGB,px,0);
  if(ga.w<.5){ o=vec4(0.); return; }
  vec3 p=ga.xyz, n=gb.xyz; float mat=ga.w;
  vec2 rnd=fract(h22(vec2(px)*1.37+3.1)+vec2(uFrame*.6180339, uFrame*.7548777));
  // the key light's shadow, from a random point of its disc
  vec3 kd=uKeyDir;
  vec3 ta=normalize(cross(kd, abs(kd.y)<.9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.))), tb=cross(kd,ta);
  float ang=rnd.x*6.2832, rr=sqrt(rnd.y)*.035;
  vec3 l=normalize(kd+ta*cos(ang)*rr+tb*sin(ang)*rr);
  float sh= (dot(n,l)>-.2 || mat==M_LEAF) ? volShadow(p+n*.08+l*.05, l, 10., 48) : 0.;
  // one ray of light from around: the sky, or bounced off the tree and the bank
  vec3 L;
  if(mat==M_WATER) L=skyLight(vec3(0.,1.,0.));
  else {
    vec2 r2=fract(rnd*vec2(1.9,2.3)+.31);
    vec3 a=abs(n.x)>.9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.);
    vec3 tx_=normalize(cross(n,a)), ty=cross(n,tx_);
    float rad=sqrt(r2.x), ph=6.2832*r2.y;
    vec3 dir=tx_*rad*cos(ph)+ty*rad*sin(ph)+n*sqrt(1.-r2.x);
    vec3 o2=p+n*.08;
    vec2 h=volMarch(o2, dir, 9., 40);
    if(h.y==M_NONE) L=min(skyLight(dir), vec3(1.3));
    else {
      vec3 q=o2+dir*h.x, nq=volNormal(q);
      float s2= dot(nq,uKeyDir)>0. ? volShadow(q+nq*.08, uKeyDir, 8., 16) : 0.;
      L=baseColour(h.y)*(uKeyCol*max(dot(nq,uKeyDir),0.)*s2 + skyLight(vec3(0.,1.,0.))*.4);
    }
  }
  vec4 prev=texelFetch(uPrev,px,0);
  o=vec4(mix(prev.rgb, L, uWI), mix(prev.a, sh, uWS));
}
`;
