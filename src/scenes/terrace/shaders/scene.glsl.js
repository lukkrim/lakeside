// The terrace room as a 3D model, shared by all three passes (see ../index.js).
//
// Everything is a signed distance field: map(p) says how far point p (metres) is from the
// nearest surface and which material it is. Rays are "marched" through it to find what each
// cell sees, whether the sun reaches a point, and where bounced light comes from.
//
// The room: floor y=0, side walls x=+-3, back wall z=3..3.4 with an arched doorway, two blue
// doors swung open inward. Outside, a terrace to a parapet at z~6.8, then the sea far below.
export default /* glsl */ `
// ---------------------------------------------------------------- the layout
const float WALL_Z0=3.0, WALL_Z1=3.4;          // back wall, inside and outside faces
const float ARCH_W=.98, ARCH_SPRING=2.0;        // doorway half-width; where the arch starts
const float DOOR_A=2.618;                       // how far the doors are swung in (150 degrees)
const vec3 TREE=vec3(1.2,0.,5.7);               // the lemon tree's pot, on the terrace
const vec3 LAN=vec3(.3,0.,5.15);                // the lantern standing on the terrace

uniform vec3 uCam, uLook;   // camera
uniform float uFov;
uniform float uGust;        // a gust of wind through the door (0..1), from a tap
uniform float uLampOn;      // the pendant lamp, 0..1 (only shows at night)

// materials
const float M_NONE=0., M_FLOOR=1., M_WALL=2., M_BACK=3., M_PARAPET=4., M_DOOR=5., M_BENCH=6., M_CUSHION=7.,
  M_PILLOW=8., M_WOOD=9., M_JUG=10., M_BOWL=11., M_LEMON=12., M_CHAIR=13., M_RUSH=14., M_POT=15., M_TRUNK=16.,
  M_LEAF=17., M_BOUG=18., M_GULL=19., M_PLATE=20., M_SHELF=21., M_JAR=22., M_HAT=23., M_RUG=24., M_RATTAN=25.,
  M_CORD=26., M_GERANIUM=27., M_OLIVE=28., M_LGLASS=29., M_LMETAL=30., M_CUP=31.;

float sst(float a, float b, float x){ float t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }  // smoothstep that allows a>b
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }

// ---------------------------------------------------------------- distance primitives
float sdBox3(vec3 p, vec3 c, vec3 b, float r){ vec3 q=abs(p-c)-(b-r); return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
float sdCylY(vec3 p, vec3 c, float r, float h, float rr){
  vec2 d=vec2(length(p.xz-c.xz)-(r-rr), abs(p.y-c.y)-(h-rr));
  return min(max(d.x,d.y),0.)+length(max(d,0.))-rr;
}
float sdCylY(vec3 p, vec3 c, float r, float h){ return sdCylY(p,c,r,h,0.); }
float sdCylZ(vec3 p, vec3 c, float r, float h){
  vec2 d=vec2(length(p.xy-c.xy)-r, abs(p.z-c.z)-h);
  return min(max(d.x,d.y),0.)+length(max(d,0.));
}
float sdSph(vec3 p, vec3 c, float r){ return length(p-c)-r; }
float sdEll(vec3 p, vec3 c, vec3 r){ vec3 q=p-c; float k0=length(q/r), k1=length(q/(r*r)); return k0*(k0-1.)/max(k1,1e-6); }
float wob(vec3 p, float f, float a){ return a*sin(p.x*f+1.3)*sin(p.y*f*1.1+2.1)*sin(p.z*f*.9+.7); }

// a door leaf's own coordinates: x along the leaf from the hinge, y up, z through it
vec3 doorLocal(vec3 p, float side){
  vec3 d=vec3(-side*cos(DOOR_A),0.,-sin(DOOR_A)), n=vec3(-d.z,0.,d.x);
  vec3 q=p-vec3(side*ARCH_W,0.,WALL_Z0-.02);
  return vec3(dot(q,d), q.y, dot(q,n));
}

vec2 U(vec2 a, float d, float m){ return d<a.x ? vec2(d,m) : a; }

// how leafy the lemon tree / bougainvillea are, how many flowers: set from the season in main
float gBloom=1.;

// ---------------------------------------------------------------- the scene
vec2 map(vec3 p){
  vec2 r=vec2(1e9,M_NONE);
  // shell: floor (stops at the parapet, the sea is far below), ceiling, side walls, back wall with the arch
  r=U(r, sdBox3(p, vec3(0.,-.25,1.8), vec3(9.,.25,5.05), 0.), M_FLOOR);
  r=U(r, min(min(sdBox3(p, vec3(0.,3.35,0.), vec3(3.5,.25,3.4), 0.), sdBox3(p, vec3(-3.25,1.6,0.), vec3(.25,1.8,3.4), 0.)),
             sdBox3(p, vec3(3.25,1.6,0.), vec3(.25,1.8,3.4), 0.)), M_WALL);
  float back=sdBox3(p, vec3(0.,1.6,(WALL_Z0+WALL_Z1)*.5), vec3(6.,1.8,(WALL_Z1-WALL_Z0)*.5), 0.);
  float opening=min(sdBox3(p, vec3(0.,ARCH_SPRING*.5,3.2), vec3(ARCH_W,ARCH_SPRING*.5,.6), 0.), sdCylZ(p, vec3(0.,ARCH_SPRING,3.2), ARCH_W, .6));
  r=U(r, max(back,-opening), M_BACK);
  // terrace: parapet with a rounded top, a low wall on the left
  r=U(r, min(sdBox3(p, vec3(0.,.4,6.75), vec3(6.,.4,.15), .07), sdBox3(p, vec3(-2.6,.6,5.1), vec3(.15,.6,1.6), .07)), M_PARAPET);
  // the doors
  for(int k=0;k<2;k++){
    float side= k==0 ? -1. : 1.;
    vec3 q=doorLocal(p, side);
    r=U(r, sdBox3(q, vec3(ARCH_W*.5,ARCH_SPRING*.5+.01,0.), vec3(ARCH_W*.5-.01,ARCH_SPRING*.5,.035), 0.), M_DOOR);
  }
  // left side of the room: bench with cushion and pillows, olive tree in a pot, hat, lamp
  if(p.x<-1.) {
    r=U(r, sdBox3(p, vec3(-2.72,.21,1.25), vec3(.28,.21,1.25), .04), M_BENCH);
    r=U(r, sdBox3(p, vec3(-2.7,.49,1.25), vec3(.25,.07,1.17), .06), M_CUSHION);
    r=U(r, min(sdBox3(p, vec3(-2.86,.72,.7), vec3(.08,.2,.26), .07), sdBox3(p, vec3(-2.86,.72,1.75), vec3(.08,.2,.26), .07)), M_PILLOW);
    r=U(r, sdCylY(p, vec3(-1.55,.32,2.45), .24+.05*clamp(p.y/.64,0.,1.), .32, .03), M_POT);
    r=U(r, min(min(sdCylY(p, vec3(-1.55,.95,2.45), .03, .35), sdCylY(p, vec3(-1.62,1.35,2.45), .02, .15)), sdCylY(p, vec3(-1.45,1.3,2.45), .018, .12)), M_TRUNK);
    if(sdBox3(p, vec3(-1.55,1.65,2.45), vec3(.55,.55,.45), 0.)<r.x){
      float ol=min(min(sdEll(p, vec3(-1.67,1.7,2.45), vec3(.24,.18,.24)), sdEll(p, vec3(-1.39,1.6,2.4), vec3(.22,.165,.22))),
              min(min(sdEll(p, vec3(-1.55,1.4,2.5), vec3(.2,.15,.2)), sdEll(p, vec3(-1.75,1.35,2.4), vec3(.16,.12,.16))),
                  min(sdEll(p, vec3(-1.37,1.82,2.5), vec3(.15,.11,.15)), sdEll(p, vec3(-1.57,1.88,2.4), vec3(.14,.105,.14)))));
      r=U(r, ol+wob(p,30.,.04)+wob(p,61.,.02), M_OLIVE);
    }
    r=U(r, min(sdCylZ(p, vec3(-2.35,1.75,2.97), .24, .012), sdEll(p, vec3(-2.35,1.75,2.9), vec3(.12,.12,.08))), M_HAT);
    r=U(r, sdEll(p, vec3(-2.,2.25,2.25), vec3(.22,.19,.22)), M_RATTAN);
    r=U(r, sdCylY(p, vec3(-2.,2.75,2.25), .008, .38, 0.), M_CORD);
  }
  // the rug, the table with jug, bowl and lemons, the chair
  r=U(r, sdBox3(p, vec3(.35,.006,2.05), vec3(1.1,.006,.6), 0.), M_RUG);
  if(sdBox3(p, vec3(1.2,.6,1.5), vec3(.85,.62,.65), 0.)<r.x){
    r=U(r, min(min(sdCylY(p, vec3(.9,.75,1.7), .44, .025, .01), sdCylY(p, vec3(.9,.37,1.7), .045, .37, 0.)), sdCylY(p, vec3(.9,.02,1.7), .22, .02, .01)), M_WOOD);
    r=U(r, min(sdEll(p, vec3(1.12,.9,1.62), vec3(.1,.13,.1)), sdCylY(p, vec3(1.12,1.04,1.62), .045, .05, 0.)), M_JUG);
    r=U(r, max(max(sdSph(p, vec3(.83,.87,1.76), .15), -sdSph(p, vec3(.83,.9,1.76), .135)), p.y-.87), M_BOWL);
    float le=1e9;
    for(int k=0;k<5;k++){ float a=float(k)*2.3; le=min(le, sdEll(p, vec3(.86+.07*cos(a), .86+.03*mod(float(k),2.), 1.72+.07*sin(a)), vec3(.05,.042,.042))); }
    r=U(r, le, M_LEMON);
    // a cup of tea (it steams in the cold months)
    r=U(r, min(max(sdCylY(p, vec3(.6,.82,1.5), .045, .045, .008), -sdCylY(p, vec3(.6,.87,1.5), .037, .02, 0.)),
               length(vec2(length(p.xy-vec2(.655,.82))-.022, p.z-1.5))-.006), M_CUP);
    float legs=1e9;
    for(int k=0;k<4;k++){ vec2 o=vec2(k<2?-.2:.2, mod(float(k),2.)<.5?-.2:.2); legs=min(legs, sdCylY(p, vec3(1.55+o.x,.23,1.15+o.y), .025, .23, 0.)); }
    float bk=min(sdCylY(p, vec3(1.35,.7,1.35), .025, .32, 0.), sdCylY(p, vec3(1.75,.7,1.35), .025, .32, 0.));
    for(int k=0;k<3;k++) bk=min(bk, sdBox3(p, vec3(1.55,.62+float(k)*.16,1.35), vec3(.2,.025,.015), .01));
    r=U(r, min(legs,bk), M_CHAIR);
    r=U(r, sdBox3(p, vec3(1.55,.47,1.15), vec3(.22,.025,.22), .015), M_RUSH);
  }
  // right wall: plates, a shelf with jars and a little plant
  if(p.x>1.5 && p.z>2.6 && p.z<3.05){
    float pl=1e9;
    pl=min(pl, sdCylZ(p, vec3(2.3,2.28,WALL_Z0-.015), .17, .012));
    pl=min(pl, sdCylZ(p, vec3(1.88,2.5,WALL_Z0-.015), .12, .012));
    pl=min(pl, sdCylZ(p, vec3(2.72,2.52,WALL_Z0-.015), .12, .012));
    pl=min(pl, sdCylZ(p, vec3(2.05,2.0,WALL_Z0-.015), .09, .012));
    pl=min(pl, sdCylZ(p, vec3(2.55,2.02,WALL_Z0-.015), .08, .012));
    r=U(r, pl, M_PLATE);
    r=U(r, sdBox3(p, vec3(2.35,1.72,2.88), vec3(.55,.025,.12), .01), M_SHELF);
    float jr=min(min(sdCylY(p, vec3(1.95,1.845,2.88), .07, .1, .02), sdCylY(p, vec3(2.15,1.815,2.88), .055, .07, .02)),
                 min(sdCylY(p, vec3(2.35,1.885,2.88), .08, .14, .02), sdCylY(p, vec3(2.55,1.805,2.88), .05, .06, .02)));
    r=U(r, jr, M_JAR);
    r=U(r, sdEll(p, vec3(2.75,1.95,2.88), vec3(.13,.17,.1))+wob(p,40.,.03), M_LEAF);
  }
  // outside: the lemon tree, a geranium, bougainvillea over the arch and along the parapet, a gull
  if(p.z>3.2){
    r=U(r, min(sdCylY(p, TREE+vec3(0.,.32,0.), .3+.06*clamp(p.y/.64,0.,1.), .32, .03), sdCylY(p, vec3(-.55,.2,6.25), .2+.04*clamp(p.y/.4,0.,1.), .2, .02)), M_POT);
    r=U(r, sdCylY(p, TREE+vec3(0.,.85,0.), .035, .3, 0.), M_TRUNK);
    if(sdBox3(p, TREE+vec3(0.,1.5,0.), vec3(.75,.65,.75), 0.)<r.x){
      r=U(r, sdEll(p, TREE+vec3(0.,1.5,0.), vec3(.62,.5,.62))+wob(p,14.,.06)+wob(p,31.,.025), M_LEAF);
      float le=1e9;
      for(int k=0;k<7;k++){ float a=float(k)*.9+.3, s=.8+.2*sin(float(k)*2.1);
        le=min(le, sdSph(p, TREE+vec3(.6*cos(a)*s, 1.5+.42*sin(a*1.7)*s, -.58*abs(sin(a+.8))*s-.05), .07)); }
      r=U(r, le, M_LEMON);
    }
    r=U(r, sdEll(p, vec3(-.55,.55,6.25), vec3(.32,.22,.3))+wob(p,26.,.05)+wob(p,53.,.02), M_GERANIUM);
    float ar=length(p.xy-vec2(0.,ARCH_SPRING));
    float ov=abs(ar-(ARCH_W+.3))-.22-.1*sin(atan(p.y-ARCH_SPRING,p.x)*9.);
    ov=max(ov, abs(p.z-3.55)-.16);
    ov=max(ov, -(p.y-ARCH_SPRING+.1+.9*sst(-.2,-1.2,p.x)));
    float bg=min(ov+wob(p,22.,.07)+wob(p,47.,.03), sdBox3(p, vec3(-1.6,.9,6.62), vec3(.7,.18,.2), .15)+wob(p,20.,.08)+wob(p,44.,.03));
    r=U(r, bg, M_BOUG);
    r=U(r, min(sdEll(p, vec3(.45,.9,6.7), vec3(.16,.08,.07)), sdSph(p, vec3(.3,.97,6.7), .05)), M_GULL);
    // the lantern: glass panes between an iron base and a stepped roof, corner posts, a ring on top
    if(sdBox3(p, LAN+vec3(0.,.26,0.), vec3(.16,.28,.16), 0.)<r.x){
      vec3 q=p-LAN, c=vec3(abs(q.x), q.y, abs(q.z));
      float fr=min(sdBox3(q, vec3(0.,.035,0.), vec3(.11,.035,.11), .01), sdBox3(q, vec3(0.,.345,0.), vec3(.115,.02,.115), .005));
      fr=min(fr, sdBox3(q, vec3(0.,.39,0.), vec3(.07,.03,.07), .005));
      fr=min(fr, sdBox3(c, vec3(.088,.2,.088), vec3(.012,.14,.012), 0.));
      fr=min(fr, length(vec2(length(q.xy-vec2(0.,.465))-.04, q.z))-.008);
      r=U(r, sdBox3(q, vec3(0.,.2,0.), vec3(.085,.13,.085), .005), M_LGLASS);
      r=U(r, fr, M_LMETAL);
    }
  }
  return r;
}

vec3 calcNormal(vec3 p){
  const vec2 e=vec2(1.,-1.)*.0012;
  return normalize(e.xyy*map(p+e.xyy).x + e.yyx*map(p+e.yyx).x + e.yxy*map(p+e.yxy).x + e.xxx*map(p+e.xxx).x);
}

// march a ray; returns (distance, material), material M_NONE when it escapes
vec2 march(vec3 o, vec3 d, float tmax, int steps){
  float t=0.;
  for(int i=0;i<160;i++){
    if(i>=steps) break;
    vec2 h=map(o+d*t);
    if(h.x<.001*(1.+t)) return vec2(t,h.y);
    t+=h.x*.92;
    if(t>tmax) break;
  }
  return vec2(t,M_NONE);
}

// how much of the light reaches p along l (soft edges from k)
float shadowRay(vec3 p, vec3 l, float k, int steps){
  float res=1., t=.02;
  for(int i=0;i<64;i++){
    if(i>=steps) break;
    float h=map(p+l*t).x;
    res=min(res, k*max(h,0.)/t);
    t+=clamp(h,.015,.4);
    if(res<.01 || t>12.) break;
  }
  return clamp(res,0.,1.);
}

// the camera ray through a cell
vec3 camRay(vec2 cell, vec2 grid){
  vec3 f=normalize(uLook-uCam), rt=normalize(cross(vec3(0.,1.,0.),f)), up=cross(f,rt);
  vec2 uv=((cell+.5)/grid*2.-1.);
  uv.y=-uv.y;
  float aspect=grid.x/grid.y;
  // fits any screen: wide screens see more of the side walls; tall ones widen the view so the
  // doorway always fits across (index.js project() uses the same rule for taps)
  float vf=max(uFov*.5*min(1., 2./aspect), .36/aspect);
  return normalize(f+rt*uv.x*vf*aspect+up*uv.y*vf);
}

// ---------------------------------------------------------------- base colours (simple, for bounced light)
vec3 baseColour(float m, vec3 p){
  if(m==M_FLOOR) return p.z<WALL_Z1 ? vec3(.7,.37,.23) : vec3(.8,.77,.72);
  if(m==M_WALL||m==M_BACK||m==M_BENCH||m==M_PARAPET) return vec3(.95,.91,.84);
  if(m==M_DOOR) return vec3(.08,.3,.58);
  if(m==M_CUSHION) return vec3(.5,.62,.78);
  if(m==M_PILLOW) return vec3(.95,.85,.6);
  if(m==M_WOOD||m==M_CHAIR||m==M_SHELF) return vec3(.5,.34,.2);
  if(m==M_RUSH||m==M_HAT||m==M_RATTAN) return vec3(.8,.64,.4);
  if(m==M_JUG||m==M_BOWL||m==M_PLATE) return vec3(.92,.92,.9);
  if(m==M_LEMON) return vec3(1.,.84,.18);
  if(m==M_POT||m==M_JAR) return vec3(.76,.42,.28);
  if(m==M_LEAF||m==M_OLIVE) return vec3(.26,.42,.2);
  if(m==M_BOUG) return vec3(.8,.22,.5);
  if(m==M_GERANIUM) return vec3(.7,.2,.15);
  if(m==M_RUG) return vec3(.8,.55,.4);
  if(m==M_GULL) return vec3(.9,.9,.9);
  if(m==M_LGLASS) return vec3(.9,.8,.6);
  if(m==M_CUP) return vec3(.92,.92,.9);
  if(m==M_LMETAL) return vec3(.15,.14,.13);
  return vec3(.5);
}

// ---------------------------------------------------------------- light
uniform vec3 uKeyDir, uKeyCol;   // the light that casts shadows: the sun, or the moon at night
uniform vec3 uMoonDir;
uniform vec3 uSkyLo, uSkyHi;     // sky colours near the horizon and overhead (weather included)
const vec3 LAMP_P=vec3(-2.,2.18,2.25);
vec3 lampLight(vec3 p, vec3 n){
  if(uLampOn<.01) return vec3(0.);
  vec3 l=LAMP_P-p; float d2=dot(l,l); l*=inversesqrt(d2);
  return vec3(1.,.66,.36)*uLampOn*max(dot(n,l)*.8+.2,0.)*.85/(d2+.5);
}
// the lantern's candle: on with the lights (dusk and night), flickering a little
const vec3 LAN_L=LAN+vec3(0.,.19,0.);
float lanternFlicker(){ return .9+.06*sin(uT*7.3)+.04*sin(uT*13.1+1.7); }
vec3 lanternLight(vec3 p, vec3 n){
  vec3 l=LAN_L-p; float d2=dot(l,l); l*=inversesqrt(d2);
  return vec3(1.,.6,.28)*uLights*lanternFlicker()*max(dot(n,l)*.85+.15,0.)*1.6/(d2+.5);
}
// light from the sky (and sea) in direction d, without the details: for bounced light
vec3 skyLight(vec3 d){
  vec3 c= d.y>0. ? mix(uSkyLo, uSkyHi, sqrt(clamp(d.y,0.,1.))) : mix(uSkyLo*.55, uSkyLo*.25, clamp(-d.y*3.,0.,1.));
  return c;
}
`;
