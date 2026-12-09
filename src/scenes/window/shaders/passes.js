// The rainy window's two helper passes (the buffers live in ../../../render/accum.js):
//
//   GBUF   what each cell sees. Pass 0 writes the point it hits and its material, pass 1 the
//          surface direction and distance. The whole grid when it changes size; every frame
//          just the cat's box, since its tail and head move.
//   LIGHT  every frame, into the running average:
//            alpha  one more sample of the lamp's soft shadow (from a random point on the bulb)
//            rgb    the light from the window (a random point on the glass, so the frame and
//                   the cat cast soft shadows; on clear days every other frame is the sun
//                   instead), plus one ray of light bounced off the room
import common from '../../../render/shaders/common.glsl.js';
import scene from './scene.glsl.js';

const head = '#version 300 es\n' + common + scene;

export const GBUF = head + /* glsl */ `
uniform int uWhich;
void main(){
  W=uGrid.x; H=uGrid.y;
  vec2 cell=vec2(floor(gl_FragCoord.x), H-1.-floor(gl_FragCoord.y));
  vec3 d=camRay(cell, uGrid);
  vec2 h=traceView(uCam, d);
  if(h.y==M_NONE){ o= uWhich==0 ? vec4(0.) : vec4(0.,0.,0.,-1.); return; }
  vec3 p=uCam+d*h.x;
  o= uWhich==0 ? vec4(p, h.y) : vec4(viewNormal(p, h.y), h.x);
}
`;

export const LIGHT = head + /* glsl */ `
uniform highp sampler2D uGA, uGB, uPrev;
uniform float uFrame, uWI, uWS;   // frame count; blend weights for the light and the lamp's shadow
uniform vec4 uCatBox;             // the cat on screen (cells, y down) ...
uniform float uCatFast;           // ... and whether it's moving: there the light catches up quickly
void main(){
  ivec2 px=ivec2(gl_FragCoord.xy);
  vec4 ga=texelFetch(uGA,px,0), gb=texelFetch(uGB,px,0);
  if(ga.w<.5){ o=vec4(0.); return; }
  vec3 p=ga.xyz, n=gb.xyz;
  gCat= ga.w!=M_CAT;      // (the cat's own light rays leave its stand-in out: it isn't its exact shape)
  vec2 rnd=fract(h22(vec2(px)*1.37+3.1)+vec2(uFrame*.6180339, uFrame*.7548777));

  // the lamp's shadow, from a random point on the bulb
  vec3 lp=LAMP_P+(vec3(rnd, fract(rnd.x+rnd.y*1.7))-.5)*.06;
  vec3 ll=lp-p; float ld=length(ll); ll/=ld;
  float sh= dot(n,ll)>0. ? shadowTo(p+n*.002, ll, ld-.04, 30., 40) : 0.;

  // the candle's light, with its shadow (from a random point on the flame)
  vec3 L=vec3(0.);
  if(uLights>.01){
    vec3 fp=FLAME_P+(vec3(rnd.y, fract(rnd.x*1.3+.2), fract(rnd.y*1.7+.5))-.5)*vec3(.012,.02,.012);
    vec3 cl=fp-p; float cd=length(cl); cl/=cd;
    vec3 cL=candleLight(p,n);
    // (its shadow only where its light still counts: it fades fast with distance)
    L+= dot(cL,vec3(1.))>.03 ? cL*shadowTo(p+n*.002, cl, cd-.025, 24., 22) : cL;
  }

  // the window's light: a random point on the glass (or, every other frame on a clear day, the sun)
  vec2 r2=fract(rnd*vec2(1.9,2.3)+.31);
  bool sunny=dot(uSunC,vec3(1.))>.01;
  if(sunny && mod(uFrame,2.)>.5){
    vec3 sd=normalize(uSunL+(vec3(r2, fract(r2.x*3.1+r2.y))-.5)*.02);
    float tg=(GZ-p.z)/max(sd.z,1e-3);
    vec3 gp=p+sd*tg;
    if(dot(n,sd)>0. && sd.z>.02 && abs(gp.x)<WX && gp.y>WY0 && gp.y<WY1)
      L+=uSunC*dot(n,sd)*shadowTo(p+n*.002, sd, tg, 40., 36)*2.;
  } else {
    vec3 wp=vec3(mix(-WX,WX,r2.x), mix(WY0,WY1,r2.y), GZ);
    vec3 wl=wp-p; float wd=length(wl); wl/=wd;
    float cs=dot(n,wl), cw=wl.z;
    if(cs>0. && cw>0.){
      float area=2.*WX*(WY1-WY0);
      L+=windowRad(wl)*cs*cw*area/(3.1416*wd*wd)*shadowTo(p+n*.002, wl, wd-.02, 40., 36)*(sunny ? 2. : 1.);
    }
  }

  // one ray of light bounced off the room (cosine-weighted). Rays that leave through the window
  // add nothing here: the window's light is sampled above.
  vec3 ta=abs(n.x)>.9 ? vec3(0.,1.,0.) : vec3(1.,0.,0.);
  vec3 tx=normalize(cross(n,ta)), ty=cross(n,tx);
  vec2 r3=fract(rnd*vec2(2.7,1.3)+.77);
  float rad=sqrt(r3.x), ph=6.2832*r3.y;
  vec3 dir=tx*rad*cos(ph)+ty*rad*sin(ph)+n*sqrt(1.-r3.x);
  vec3 o2=p+n*.006;
  vec2 h=march(o2, dir, 8., 56);
  if(h.y!=M_NONE){
    vec3 q=o2+dir*h.x;
    // (rays that hit the bulb or a fairy light add nothing: their light is counted directly,
    // and a few very bright hits would only sparkle)
    if(h.y!=M_GLOW && h.y!=M_BULB && h.y!=M_FLAME){
      vec3 nq=calcNormal(q);
      vec3 lq=LAMP_P-q; float dq=length(lq); lq/=dq;
      float s2= dot(nq,lq)>0. ? shadowTo(q+nq*.002, lq, dq-.04, 16., 18) : 0.;
      // the window's light on that surface, roughly: more when it faces the window and is near it
      vec3 tw=vec3(0.,(WY0+WY1)*.5,GZ)-q; float dw=length(tw); tw/=dw;
      vec3 wq=windowRad(tw)*max(dot(nq,tw),0.)*max(tw.z,0.)*2.*WX*(WY1-WY0)/(3.1416*dw*dw+.6);
      vec3 Lq=baseColour(h.y)*(lampLight(q,nq)*s2 + candleLight(q,nq)*.8 + wq + vec3(.012,.012,.016)+vec3(.02,.014,.008)*uLights);
      if(h.y==M_SHADE) Lq+=vec3(1.1,.8,.45)*uLamp*.6;      // the lit shade glows
      L+=min(Lq, vec3(.55));     // (a cap: the odd ray that finds the lamp-lit desk would show as a blotch)
    }
  }
  vec4 prev=texelFetch(uPrev,px,0);
  float wi=uWI, wsh=uWS;
  vec2 cc=vec2(gl_FragCoord.x, uGrid.y-gl_FragCoord.y);
  if(uCatFast>0. && cc.x>uCatBox.x && cc.x<uCatBox.z && cc.y>uCatBox.y && cc.y<uCatBox.w){ wi=max(wi,.3*uCatFast); wsh=max(wsh,.5*uCatFast); }
  o=vec4(mix(prev.rgb, L, wi), mix(prev.a, sh, wsh));
}
`;
