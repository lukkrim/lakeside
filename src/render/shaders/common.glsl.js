// Shared uniforms, globals and noise/hash helpers for the scene pass.
export default /* glsl */ `
precision highp float; precision highp int;
out vec4 o;
uniform vec2 uGrid; uniform float uT;
uniform float uPS; // grid scale: rows / 170. Multiply cell-sized things by it to keep their on-screen size.
uniform highp sampler2D uCell, uCell2, uCol;
uniform vec3 uSkyTop,uSkyHz,uSun,uTint,uLeafD,uLeafM,uLeafL,uAccent,uGrassD,uGrassL,uWater,uForestD,uForestL,uForestAcc,uBark;
uniform float uAmb,uNight,uSunVis,uClouds,uGloom,uRain,uSnow,uFog,uWind,uStorm,uFlash;
uniform float uBeat; // 1 on the music's beat, fading before the next (0 without music)
uniform float uFoliage,uStrand,uStrandLen,uAccentAmt,uForestAccAmt,uBareForest,uFlowers,uLitter,uRays,uPetals,uLeaves,uMtnSnow,uSnowCover,uFireflies,uLights,uSparkle;
uniform vec2 uSunPos, uMoonPos;
uniform vec2 uSunDir;     // screen direction toward the sun (y down)
uniform float uSunEl;     // sun elevation in degrees (negative = below horizon)
uniform float uMoonPhase; // 0 new, .25 first quarter, .5 full, .75 last quarter
uniform float uMoonUp;    // 0 when the moon is below the horizon
uniform vec4 uSw, uAt; uniform vec2 uSeat; uniform float uVw, uTx;
uniform vec3 uBirds[6]; uniform int uBirdN;
uniform vec2 uBolt[10]; uniform float uBoltA;

const float HZ = 0.52;
float W, H, R, PX; vec3 gTop, gHz; float gRay;
vec2 gSunDir;   // normalised uSunDir
float gSunStr;  // how strong direct sunlight is right now (0 at night / overcast, 1 clear day)

float h11(float p){ p=fract(p*.1031); p*=p+33.33; p*=p+p; return fract(p); }
float h21(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
vec2 h22(vec2 p){ vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); p3+=dot(p3,p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),u.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.03+vec2(17.1,9.3); a*=.5; } return s/.96875; }
float fbm3(vec2 p){ float s=0., a=.5; for(int i=0;i<3;i++){ s+=a*vn(p); p=p*2.03+vec2(17.1,9.3); a*=.5; } return s/.875; }
float n1(float x){ float i=floor(x), f=fract(x); return mix(h11(i), h11(i+1.), f*f*(3.-2.*f)); }
float luma(vec3 c){ return dot(c, vec3(.3,.59,.11)); }
vec3 worley(vec2 p){ vec2 n=floor(p), f=fract(p); float md=9.; vec2 mr=vec2(0.); float id=0.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec2 r=g+h22(n+g)-f; float d=dot(r,r);
    if(d<md){ md=d; mr=r; id=h21(n+g+3.1); } }
  return vec3(sqrt(md), mr.y, id); }
float sdSeg(vec2 p, vec2 a, vec2 b, out float t){ vec2 pa=p-a, ba=b-a; t=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*t); }
`;
