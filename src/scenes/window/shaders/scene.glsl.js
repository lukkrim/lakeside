// The rainy window's room as a 3D model, shared by its three passes (see ../index.js).
//
// Everything is a signed distance field: map(p) says how far point p (metres) is from the
// nearest surface and which material it is. Rays are "marched" through it to find what each
// cell sees, whether the lamp or the window light reaches a point, and where bounced light
// comes from.
//
// The room: floor y=0, desk top y=.76, ceiling y=2.7, side walls x=+-2.3, the back wall z=2..2.3
// with a deep window opening (the glass at z=2.2, a sill below), a wall behind the camera. The
// city outside is not part of the model: rays that leave through the window see the painted
// view in main.glsl.js.
export default /* glsl */ `
// ---------------------------------------------------------------- the layout
const float WZ0=2.0, WZ1=2.3;                  // the back wall's inside and outside faces
const float WX=1.2, WY0=.98, WY1=2.42;         // window opening: half-width, bottom, top
const float GZ=2.2, TRY=1.82;                  // the glass; the bar across the window
const float DESK_Y=.76;
const vec3 LAMP_P=vec3(1.,1.25,1.62);        // the bulb, inside the shade
const float CAT_S=1.12;                        // (a big cat: about 36cm to the ear tips)
const vec3 MUG_P=vec3(.42,.76,1.32), POT_P=vec3(-1.18,.76,1.58);
const vec3 CANDLE_P=vec3(-.82,.76,1.42);       // a pillar candle on a little brass dish, left of the desk
const vec3 FLAME_P=CANDLE_P+vec3(0.,.112,0.);

uniform vec3 uCam, uAim;    // camera and the point it looks at
uniform float uFov, uFit;   // vertical field of view; how much has to fit across (narrow screens)
uniform float uLamp;        // the desk lamp, 0..1

const float M_NONE=0., M_WALL=1., M_FLOOR=2., M_SILL=3., M_FRAME=4., M_DESK=5., M_CURTAIN=6., M_ROD=7.,
  M_WIRE=8., M_BULB=9., M_BRASS=10., M_SHADE=11., M_GLOW=12., M_CAT=13., M_MUG=14., M_TEA=15.,
  M_BOOK0=16., M_BOOK1=17., M_BOOK2=18., M_PAPER=19., M_PENCIL=20., M_POT=21., M_LEAF=22.,
  M_WAX=23., M_FLAME=24.;

float sst(float a, float b, float x){ float t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }  // smoothstep that allows a>b
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }

// ---------------------------------------------------------------- distance primitives
float sdBox3(vec3 p, vec3 c, vec3 b, float r){ vec3 q=abs(p-c)-(b-r); return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.)-r; }
float sdCylY(vec3 p, vec3 c, float r, float h, float rr){
  vec2 d=vec2(length(p.xz-c.xz)-(r-rr), abs(p.y-c.y)-(h-rr));
  return min(max(d.x,d.y),0.)+length(max(d,0.))-rr;
}
float sdCylX(vec3 p, vec3 c, float r, float h){
  vec2 d=vec2(length(p.yz-c.yz)-r, abs(p.x-c.x)-h);
  return min(max(d.x,d.y),0.)+length(max(d,0.));
}
float sdSph(vec3 p, vec3 c, float r){ return length(p-c)-r; }
float sdEll(vec3 p, vec3 c, vec3 r){ vec3 q=p-c; float k0=length(q/r), k1=length(q/(r*r)); return k0*(k0-1.)/max(k1,1e-6); }
float sdCap(vec3 p, vec3 a, vec3 b, float r){ vec3 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h)-r; }
// a cone along y with its middle at the origin: half height h, radius r1 at the bottom, r2 at the top
float sdCone(vec3 p, float h, float r1, float r2){
  vec2 q=vec2(length(p.xz), p.y), k1=vec2(r2,h), k2=vec2(r2-r1,2.*h);
  vec2 ca=vec2(q.x-min(q.x, q.y<0. ? r1 : r2), abs(q.y)-h);
  vec2 cb=q-k1+k2*clamp(dot(k1-q,k2)/dot(k2,k2),0.,1.);
  float s=(cb.x<0. && ca.y<0.) ? -1. : 1.;
  return s*sqrt(min(dot(ca,ca),dot(cb,cb)));
}
float smin(float a, float b, float k){ float h=clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h)-k*h*(1.-h); }
float wob(vec3 p, float f, float a){ return a*sin(p.x*f+1.3)*sin(p.y*f*1.1+2.1)*sin(p.z*f*.9+.7); }
vec2 rot(vec2 v, float a){ float c=cos(a), s=sin(a); return vec2(v.x*c-v.y*s, v.x*s+v.y*c); }

vec2 U(vec2 a, float d, float m){ return d<a.x ? vec2(d,m) : a; }
bool gCat=true;          // false: leave the cat's stand-in out (for light rays leaving the cat itself)

// ---------------------------------------------------------------- the cat
// A skeleton with round flesh on it (the pose comes from ../cat.js every frame):
//   body   a spine of four points (rump, waist, ribcage, chest) with tapered, rounded flesh
//          between them, deepest at the ribcage; taller than wide (squashed sideways)
//   head   on a neck, with full cheeks, a muzzle and big ears that can twitch
//   legs   jointed: shoulder, elbow, wrist, paw at the front; hip, knee, hock, paw at the back,
//          with thick thighs and upper arms tapering to slim lower legs and small oval paws
//   tail   five points, tapering to the tip
// In the cat's own space: metres before CAT_S, on the ground under its body, facing +z.
uniform vec3 uCatU[30];      // the skeleton, joint by joint (cat.js J)
uniform vec3 uCatPos;        // where it is (the ground under it)
uniform float uCatYaw;       // which way it faces (0: toward the window)
vec3 catLocal(vec3 p){
  vec3 q=p-uCatPos; float c=cos(uCatYaw), s=sin(uCatYaw);
  return vec3(q.x*c-q.z*s, q.y, q.x*s+q.z*c)/CAT_S;
}
// a point in the head's own frame (turned and nodded about the head's centre)
vec3 catHead(vec3 q){
  vec3 h=q-uCatU[5]; vec2 a=uCatU[6].xy;
  h.xz=vec2(h.x*cos(a.x)-h.z*sin(a.x), h.x*sin(a.x)+h.z*cos(a.x));
  h.yz=vec2(h.y*cos(a.y)+h.z*sin(a.y), -h.y*sin(a.y)+h.z*cos(a.y));   // (positive pitch: nose down)
  return h;
}
// a cone with rounded ends, radius r1 at a and r2 at b
float sdRCone(vec3 p, vec3 a, vec3 b, float r1, float r2){
  vec3 ba=b-a; float l2=dot(ba,ba), rr=r1-r2, a2=l2-rr*rr, il2=1./l2;
  vec3 pa=p-a; float y=dot(pa,ba), z=y-l2;
  vec3 xv=pa*l2-ba*y; float x2=dot(xv,xv), y2=y*y*l2, z2=z*z*l2;
  float k=sign(rr)*rr*rr*x2;
  if(sign(z)*a2*z2>k) return sqrt(x2+z2)*il2-r2;
  if(sign(y)*a2*y2<k) return sqrt(x2+y2)*il2-r1;
  return (sqrt(x2*a2*il2)+y*rr)*il2-r1;
}
float catEar(vec3 h, float side, float tw){
  vec3 e=h-vec3(side*.036,.05,-.004);
  e.xy=rot(e.xy, side*.3);
  e.xz=rot(e.xz, side*tw);                     // a twitch swivels it back
  return sdCone(e,.026,.025,.003);
}
// a leg below its upper joint: the lower leg, the foot, the paw
float catLower(vec3 q, int i, float r1, float r2){
  vec3 b=uCatU[i+1], c=uCatU[i+2], d=uCatU[i+3];
  float l=sdRCone(q, b, c, r1, r2*.95);
  l=smin(l, sdRCone(q, c, d, r2*.95, .012), .006);
  return smin(l, sdEll(q, d+vec3(0.,.004,.008), vec3(.016,.011,.021)), .008);   // the paw
}
float catSDF(vec3 p){
  vec3 q=catLocal(p);
  // the body, squashed sideways (x) so it's deeper than wide, or wider at the haunches when it
  // sits: one squash for the rear, one for the front (distances scaled back to stay safe)
  float sr=uCatU[7].z, sf=uCatU[7].x, sm=(sr+sf)*.5, br=uCatU[7].y;
  vec3 s1=vec3(sr,1.,1.), s2=vec3(sm,1.,1.), s3=vec3(sf,1.,1.);
  float c=sdRCone(q*s1, uCatU[0]*s1, uCatU[1]*s1, .05, .043)/max(sr,1.);
  c=smin(c, sdRCone(q*s2, uCatU[1]*s2, uCatU[2]*s2, .043, .058*br)/max(sm,1.), .03);
  c=smin(c, sdRCone(q*s3, uCatU[2]*s3, uCatU[3]*s3, .058*br, .046)/max(sf,1.), .03);
  // shoulder blades, a neck
  c=smin(c, min(sdSph(q, uCatU[3]+vec3(-.02,.042,-.012), .022), sdSph(q, uCatU[3]+vec3(.02,.042,-.012), .022)), .02);
  c=smin(c, sdRCone(q, uCatU[4], uCatU[5]+vec3(0.,-.01,-.01), .037, .032), .02);
  // the head: round, widest at the cheeks, a muzzle, the ears
  vec3 h=catHead(q);
  float head=min(sdSph(h, vec3(0.), .046), sdEll(h, vec3(0.,-.017,.006), vec3(.057,.036,.043)));
  head=smin(head, sdEll(h, vec3(0.,-.016,.043), vec3(.022,.017,.02)), .012);
  head=min(head, min(catEar(h,-1.,uCatU[29].x), catEar(h,1.,uCatU[29].y)));
  c=smin(c, head, .012);
  // the legs. Front: upper arms from the shoulders. Back: the thighs are big muscles that fill
  // the space under the hips and blend into the haunches (so what shows below the body is the
  // short lower leg and foot), then the lower legs
  float arms=min(sdRCone(q, uCatU[8], uCatU[9], .026, .017), sdRCone(q, uCatU[12], uCatU[13], .026, .017));
  float thighs=min(sdRCone(q, uCatU[16], uCatU[17], .046, .027), sdRCone(q, uCatU[20], uCatU[21], .046, .027));
  c=smin(c, thighs, .035);
  float legs=min(min(catLower(q, 8, .017, .013), catLower(q, 12, .017, .013)), arms);
  legs=min(legs, min(catLower(q, 16, .02, .012), catLower(q, 20, .02, .012)));
  c=smin(c, legs, .02);
  // the tail
  float t=sdRCone(q, uCatU[24], uCatU[25], .015, .013);
  t=min(t, sdRCone(q, uCatU[25], uCatU[26], .013, .011));
  t=min(t, sdRCone(q, uCatU[26], uCatU[27], .011, .009));
  t=min(t, sdRCone(q, uCatU[27], uCatU[28], .009, .007));
  c=smin(c, t, .02);
  return c*CAT_S;
}

float catProxy(vec3 p){
  vec3 q=catLocal(p);
  return smin(sdRCone(q, uCatU[0], uCatU[3], .045, .05), sdSph(q, uCatU[5], .045), .03)*CAT_S;
}

// ---------------------------------------------------------------- the scene
// (Each group of small things is only worked out when the ray is nearer to its bounding box
// than to anything else; otherwise the box's own distance is a safe step. Testing a region
// with a plain if() instead lets a ray jump into a thin shape from outside the region.)
vec2 map(vec3 p){
  vec2 r=vec2(1e9,M_NONE);
  // shell: walls, ceiling, floor; the back wall has the window opening cut through it
  float back=sdBox3(p, vec3(0.,1.4,(WZ0+WZ1)*.5), vec3(3.,1.5,(WZ1-WZ0)*.5), 0.);
  float hole=sdBox3(p, vec3(0.,(WY0+WY1)*.5,(WZ0+WZ1)*.5), vec3(WX,(WY1-WY0)*.5,.4), 0.);
  float shell=min(max(back,-hole), min(min(sdBox3(p, vec3(-2.45,1.4,0.), vec3(.15,1.5,3.3), 0.), sdBox3(p, vec3(2.45,1.4,0.), vec3(.15,1.5,3.3), 0.)),
                  min(sdBox3(p, vec3(0.,2.85,0.), vec3(3.,.15,3.3), 0.), sdBox3(p, vec3(0.,1.4,-3.15), vec3(3.,1.5,.15), 0.))));
  r=U(r, shell, M_WALL);
  r=U(r, p.y, M_FLOOR);
  // the window: a painted sill, the frame with a post down the middle and a bar across
  if(sdBox3(p, vec3(0.,(WY0+WY1)*.5,2.12), vec3(WX+.1,(WY1-WY0)*.5+.07,.22), 0.)<r.x){
    r=U(r, sdBox3(p, vec3(0.,WY0-.02,2.12), vec3(WX+.08,.025,.2), .006), M_SILL);
    float fr=sdBox3(p, vec3(0.,(WY0+WY1)*.5,GZ), vec3(WX,(WY1-WY0)*.5,.035), 0.);
    vec3 a=vec3(abs(p.x), p.y, p.z);
    float px0=.045, px1=WX-.07;
    float panes=min(sdBox3(a, vec3((px0+px1)*.5, (TRY+.035+WY1-.07)*.5, GZ), vec3((px1-px0)*.5, (WY1-.07-TRY-.035)*.5, .1), 0.),
                    sdBox3(a, vec3((px0+px1)*.5, (WY0+.07+TRY-.035)*.5, GZ), vec3((px1-px0)*.5, (TRY-.035-WY0-.07)*.5, .1), 0.));
    r=U(r, max(fr,-panes), M_FRAME);
  }
  // the desk: a thick oak top along the wall, an apron below it, legs
  if(sdBox3(p, vec3(0.,DESK_Y*.5,1.5), vec3(1.77,DESK_Y*.5+.01,.47), 0.)<r.x){
    float dk=sdBox3(p, vec3(0.,DESK_Y-.025,1.5), vec3(1.75,.025,.45), .01);
    dk=min(dk, sdBox3(p, vec3(0.,DESK_Y-.11,1.1), vec3(1.68,.06,.015), .005));
    vec3 lg=vec3(abs(p.x), p.y, p.z);
    dk=min(dk, min(sdBox3(lg, vec3(1.64,(DESK_Y-.05)*.5,1.12), vec3(.03,(DESK_Y-.05)*.5,.03), .005),
                   sdBox3(lg, vec3(1.64,(DESK_Y-.05)*.5,1.88), vec3(.03,(DESK_Y-.05)*.5,.03), .005)));
    r=U(r, dk, M_DESK);
  }
  // curtains, gathered at each side, hanging in soft folds from a rod
  if(sdBox3(vec3(abs(p.x),p.y,p.z), vec3(1.52,(2.56+DESK_Y)*.5,1.95), vec3(.31,(2.56-DESK_Y)*.5,.05), 0.)<r.x){
    // (folds gentle enough that the distance stays honest: steep ones march into swirls)
    float fold=.026*sin(p.x*15.+sign(p.x))+.008*sin(p.x*37.+2.);
    float c=max(max((abs(p.z-(1.95+fold))-.016)*.7, abs(abs(p.x)-1.52)-.3), max(p.y-2.56, DESK_Y+.02-p.y))-.004;
    r=U(r, c, M_CURTAIN);
  }
  r=U(r, sdCylX(p, vec3(0.,2.6,1.95), .014, 1.95), M_ROD);
  // fairy lights strung across the top of the window recess
  if(sdBox3(p, vec3(0.,WY1+.02,1.98), vec3(WX+.12,.06,.03), 0.)<r.x){
    float sag=.05*(1.-(p.x/WX)*(p.x/WX));
    r=U(r, max(length(vec2(p.y-(WY1+.05-sag), p.z-1.98))-.003, abs(p.x)-WX-.1), M_WIRE);
    float bx=clamp(floor(p.x/.16+.5),-7.,7.)*.16;
    r=U(r, sdSph(p, vec3(bx, WY1+.03-.05*(1.-(bx/WX)*(bx/WX)), 1.98), .016), M_BULB);
  }
  // the lamp: a brass foot and stem, a linen shade open at the top and bottom, the bulb
  if(sdBox3(p, vec3(LAMP_P.x,1.05,LAMP_P.z), vec3(.18,.32,.18), 0.)<r.x){
    vec3 lb=vec3(LAMP_P.x, DESK_Y, LAMP_P.z);
    r=U(r, min(sdCylY(p, lb+vec3(0.,.012,0.), .085, .012, .006), sdCap(p, lb, vec3(LAMP_P.x,1.2,LAMP_P.z), .008)), M_BRASS);
    float sh=abs(sdCone(p-vec3(LAMP_P.x,1.27,LAMP_P.z), .085, .15, .085))-.004;
    r=U(r, max(sh, max(1.198-p.y, p.y-1.342)), M_SHADE);
    r=U(r, sdSph(p, LAMP_P, .028), M_GLOW);
  }
  // the cat (on the sill by day, asleep on the desk at night, or on its way)
  // the cat, as a simple stand-in (its body, haunches and head) so it casts a soft shadow and
  // blocks light; the detailed cat is only traced for what you see (traceView), since carrying
  // its many parts through every light ray would cost more than the rest of the room together
  if(gCat && sdBox3(p, uCatPos+vec3(0.,.15,0.), vec3(.42,.42,.42), 0.)<r.x) r=U(r, catProxy(p), M_CAT);
  // things on the desk: a mug of tea, three books, a notebook and a pencil, a plant
  if(sdBox3(p, vec3(-.3,DESK_Y+.2,1.5), vec3(1.2,.21,.46), 0.)<r.x){
    if(sdBox3(p, MUG_P+vec3(.02,.05,0.), vec3(.09,.07,.07), 0.)<r.x){
      float mug=max(sdCylY(p, MUG_P+vec3(0.,.05,0.), .042, .05, .006), -sdCylY(p, MUG_P+vec3(0.,.09,0.), .035, .04, 0.));
      float hd=max(length(vec2(length(p.xy-(MUG_P.xy+vec2(.045,.05)))-.024, p.z-MUG_P.z))-.007, MUG_P.x+.035-p.x);
      r=U(r, min(mug,hd), M_MUG);
      r=U(r, sdCylY(p, MUG_P+vec3(0.,.082,0.), .035, .002, 0.), M_TEA);
    }
    if(sdBox3(p, vec3(.68,DESK_Y+.05,1.72), vec3(.25,.07,.2), 0.)<r.x){
      float hy=DESK_Y;
      for(int k=0;k<3;k++){
        float th= k==0 ? .03 : (k==1 ? .025 : .035), bw= k==0 ? .17 : (k==1 ? .15 : .16), bd= k==0 ? .12 : (k==1 ? .11 : .12);
        float ang= k==0 ? .05 : (k==1 ? -.08 : .12);
        vec3 q=p-vec3(.68, hy+th*.5, 1.72); q.xz=rot(q.xz, ang);
        r=U(r, sdBox3(q, vec3(0.), vec3(bw, th*.5, bd), .004), M_BOOK0+float(k));
        hy+=th;
      }
    }
    if(sdBox3(p, CANDLE_P+vec3(0.,.07,0.), vec3(.08,.08,.08), 0.)<r.x){
      r=U(r, sdCylY(p, CANDLE_P+vec3(0.,.006,0.), .065, .006, .003), M_BRASS);
      r=U(r, sdCylY(p, CANDLE_P+vec3(0.,.052,0.), .036, .046, .006), M_WAX);
      r=U(r, sdEll(p, FLAME_P, vec3(.008,.017,.008)), M_FLAME);
    }
    r=U(r, sdBox3(p, vec3(-.02,DESK_Y+.004,1.28), vec3(.2,.004,.14), .002), M_PAPER);
    r=U(r, sdCap(p, vec3(.16,DESK_Y+.008,1.2), vec3(.26,DESK_Y+.008,1.31), .005), M_PENCIL);
    if(sdBox3(p, POT_P+vec3(0.,.15,0.), vec3(.25,.18,.2), 0.)<r.x){
      float pot=max(sdCylY(p, POT_P+vec3(0.,.07,0.), .085+.02*clamp((p.y-DESK_Y)/.14,0.,1.), .07, .008), -sdCylY(p, POT_P+vec3(0.,.14,0.), .08, .02, 0.));
      r=U(r, pot, M_POT);
      float lv=1e9;
      for(int k=0;k<14;k++){
        float fk=float(k), a=fk*2.4, rr=.03+.07*h11(fk*1.7+.5), hg=.16+.12*h11(fk*2.3+3.1)-(k>9 ? .1 : 0.);
        lv=min(lv, sdEll(p, POT_P+vec3(cos(a)*rr*1.6, hg, sin(a)*rr*1.2), vec3(.045,.02,.035)));
      }
      lv=min(lv, smin(sdEll(p, POT_P+vec3(.1,.1,-.04), vec3(.04,.02,.03)), sdEll(p, POT_P+vec3(.14,.03,-.06), vec3(.035,.018,.03)), .02));
      r=U(r, lv+wob(p,60.,.004), M_LEAF);
    }
  }
  return r;
}

vec3 calcNormal(vec3 p){
  const vec2 e=vec2(1.,-1.)*.0008;
  return normalize(e.xyy*map(p+e.xyy).x + e.yyx*map(p+e.yyx).x + e.yxy*map(p+e.yxy).x + e.xxx*map(p+e.xxx).x);
}

// march a ray; returns (distance, material), material M_NONE when it leaves through the window
vec2 march(vec3 o, vec3 d, float tmax, int steps){
  float t=0.;
  for(int i=0;i<200;i++){
    if(i>=steps) break;
    vec2 h=map(o+d*t);
    if(h.x<.0006*(1.+t)) return vec2(t,h.y);
    t+=h.x*.92;
    if(t>tmax) break;
  }
  return vec2(t,M_NONE);
}

// what a camera ray sees: the room (with the cat's stand-in left out), then the detailed cat,
// marched only inside its box. Returns (distance, material).
vec2 traceView(vec3 o, vec3 d){
  gCat=false;
  vec2 h=march(o, d, 12., 200);
  gCat=true;
  // the cat's box (turned with it): where does the ray enter and leave it?
  float c=cos(uCatYaw), s=sin(uCatYaw);
  vec3 lo=o-uCatPos-vec3(0.,.15*CAT_S,0.), ld=d;
  lo=vec3(lo.x*c-lo.z*s, lo.y, lo.x*s+lo.z*c); ld=vec3(ld.x*c-ld.z*s, ld.y, ld.x*s+ld.z*c);
  vec3 bh=vec3(.3,.4,.42)*CAT_S, inv=1./ld, t0=(-bh-lo)*inv, t1=(bh-lo)*inv;
  vec3 tn=min(t0,t1), tf=max(t0,t1);
  float te=max(max(tn.x,tn.y),max(tn.z,0.)), tx=min(min(tf.x,tf.y),tf.z);
  if(te<tx && te<h.x){
    float t=te, tEnd=min(tx, h.x);
    for(int i=0;i<64;i++){
      float dc=catSDF(o+d*t);
      if(dc<.0006*(1.+t)) return vec2(t, M_CAT);
      t+=dc*.9;
      if(t>tEnd) break;
    }
  }
  return h;
}
vec3 catNormal(vec3 p){
  const vec2 e=vec2(1.,-1.)*.0008;
  return normalize(e.xyy*catSDF(p+e.xyy) + e.yyx*catSDF(p+e.yyx) + e.yxy*catSDF(p+e.yxy) + e.xxx*catSDF(p+e.xxx));
}
vec3 viewNormal(vec3 p, float m){ return m==M_CAT ? catNormal(p) : calcNormal(p); }

// how much light reaches p from a point at distance dist along l (soft edges from k)
float shadowTo(vec3 p, vec3 l, float dist, float k, int steps){
  float res=1., t=.01;
  for(int i=0;i<64;i++){
    if(i>=steps || t>dist) break;
    float h=map(p+l*t).x;
    res=min(res, k*max(h,0.)/t);
    if(res<.01) break;
    t+=clamp(h,.006,.25);
  }
  return clamp(res,0.,1.);
}

// the camera ray through a cell. Fits any screen: wide screens see more of the side walls;
// tall ones widen the view so the window always fits across (room.js project() uses the same)
vec3 camRay(vec2 cell, vec2 grid){
  vec3 f=normalize(uAim-uCam), rt=normalize(cross(vec3(0.,1.,0.),f)), up=cross(f,rt);
  vec2 uv=((cell+.5)/grid*2.-1.);
  uv.y=-uv.y;
  float aspect=grid.x/grid.y;
  float vf=max(uFov*.5, uFit/aspect);
  return normalize(f+rt*uv.x*vf*aspect+up*uv.y*vf);
}

// ---------------------------------------------------------------- base colours (simple, for bounced light)
vec3 baseColour(float m){
  if(m==M_WALL) return vec3(.78,.72,.64);
  if(m==M_FLOOR) return vec3(.4,.28,.18);
  if(m==M_SILL||m==M_PAPER) return vec3(.86,.84,.8);
  if(m==M_FRAME) return vec3(.38,.25,.16);
  if(m==M_DESK) return vec3(.56,.38,.22);
  if(m==M_CURTAIN) return vec3(.52,.13,.1);
  if(m==M_CAT) return vec3(.6,.38,.2);
  if(m==M_MUG) return vec3(.9,.88,.83);
  if(m==M_BOOK0) return vec3(.2,.32,.5);
  if(m==M_BOOK1) return vec3(.62,.5,.3);
  if(m==M_BOOK2) return vec3(.55,.18,.14);
  if(m==M_POT) return vec3(.72,.4,.26);
  if(m==M_LEAF) return vec3(.2,.42,.18);
  if(m==M_BRASS) return vec3(.62,.48,.24);
  if(m==M_SHADE||m==M_WAX) return vec3(.95,.88,.72);
  return vec3(.3);
}

// ---------------------------------------------------------------- light
uniform vec3 uWinLo, uWinHi;   // what the window lets in: the light near its bottom and top
uniform vec3 uSunL, uSunC;     // toward the sun; its light (0 when it's down or behind cloud)
const vec3 LAMP_C=vec3(1.,.68,.38)*1.5;
// the desk lamp, without its shadow (that comes from the light average, or a ray)
vec3 lampLight(vec3 p, vec3 n){
  vec3 l=LAMP_P-p; float d2=dot(l,l); l*=inversesqrt(d2);
  return LAMP_C*uLamp*max(dot(n,l),0.)/(d2+.05);
}
// the candle, lit with the other lights (dusk and night), without its shadow
vec3 candleLight(vec3 p, vec3 n){
  vec3 l=FLAME_P-p; float d2=dot(l,l); l*=inversesqrt(d2);
  return vec3(1.,.6,.28)*uLights*max(dot(n,l)*.85+.15,0.)*.3/(d2+.02);
}
// the fairy lights: a row of small warm lights, no shadows
vec3 fairyLight(vec3 p, vec3 n){
  if(uLights<.01) return vec3(0.);
  vec3 s=vec3(0.);
  for(int k=-7;k<=7;k++){
    float bx=float(k)*.16;
    vec3 l=vec3(bx, WY1+.03-.05*(1.-(bx/WX)*(bx/WX)), 1.95)-p; float d2=dot(l,l)+.02; l*=inversesqrt(d2);
    s+=clamp(dot(n,l)*.7+.3,0.,1.)/d2;
  }
  return vec3(1.,.72,.4)*s*.006*uLights;
}
// the light coming in through the window from direction d (into the room's average)
vec3 windowRad(vec3 d){ return mix(uWinLo, uWinHi, sst(-.1,.45,d.y/max(d.z,.05))); }
`;
