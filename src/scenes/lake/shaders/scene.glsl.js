// The lakeside as a 3D model, shared by its passes (see ../index.js and ../world.js).
//
// Everything is a signed distance field: map(p) says how far point p (metres) is from the
// nearest surface and which material it is. The lake surface is y=0 (it isn't in map(): the
// passes meet it with a plane test). The camera stands at the water's edge looking along +z.
//
//   the tree   from a float texture (uTree): groups of segments (trunk, limbs, branches,
//              twigs), leaf clumps and vines, each group with a bounding sphere
//   the bank   a height field, rocks, bushes, lupines; reeds, cattails and lily pads in the
//              shallows; a rowboat tied to a post; fairy lights along the swing's limb
//   volume     map() baked into a 3D texture (uVol) over the tree and bank, for the rays that
//              only need a rough answer: shadows, bounced light, sun rays, reflections
// The far shore, the mountains and the sky are painted (main.glsl.js); the swing and the ducks
// move, so they're traced on their own in the scene pass.
export default /* glsl */ `
uniform vec3 uCam, uAim;
uniform float uFov, uFit;
uniform highp sampler2D uTree;          // the tree (world.js pack())
uniform ivec4 uTreeOff;                 // where segments, groups, clumps and vines start in it
uniform int uNGroups;
uniform float uLeafAmt, uVineAmt, uVineLen;   // how leafy (as baked), how many vines, how long
uniform vec4 uBush[25], uReed[34], uLily[12], uLupine[9];
uniform vec3 uBulb[21];
uniform vec3 uPost;

const float M_NONE=0., M_BANK=1., M_WOOD=2., M_LEAF=3., M_VINE=4., M_ROCK=5., M_BUSH=6., M_REED=7.,
  M_CATTAIL=8., M_LILY=9., M_LILYF=10., M_LUPINE=11., M_BOAT=12., M_POST=13., M_ROPE=14., M_BULB=15.,
  M_WATER=16., M_SEAT=17., M_DUCK=18.;
const vec3 BOAT=vec3(1.05,0.,8.7); const float BOAT_YAW=-.35;
const vec3 TRUNK_C=vec3(4.2,0.,7.55);

float sst(float a, float b, float x){ float t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); }
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float vn3(vec3 p){
  vec3 i=floor(p), f=fract(p), u=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),u.x), mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),u.x),u.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),u.x), mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),u.x),u.y),u.z);
}
float fbm3d(vec3 p){ return .57*vn3(p)+.29*vn3(p*2.03+17.3)+.14*vn3(p*4.1+31.7); }
float smin(float a, float b, float k){ float h=clamp(.5+.5*(b-a)/k,0.,1.); return mix(b,a,h)-k*h*(1.-h); }
float sdBox3(vec3 p, vec3 c, vec3 b){ vec3 q=abs(p-c)-b; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.); }
float sdTaper(vec3 p, vec3 a, vec3 b, float r0, float r1){
  vec3 pa=p-a, ba=b-a; float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.); return length(pa-ba*h)-mix(r0,r1,h);
}
vec2 U(vec2 a, float d, float m){ return d<a.x ? vec2(d,m) : a; }
vec4 tx(int i){ return texelFetch(uTree, ivec2(i%512, i/512), 0); }

// the bank's height (world.js bankH); under 0 is under water
float bankH(vec2 xz){
  vec2 d1=xz-vec2(4.6,7.6), d2=xz-vec2(3.6,2.8);
  float m=.55*exp(-(d1.x*d1.x/10.+d1.y*d1.y/14.))+.42*exp(-(d2.x*d2.x/3.2+d2.y*d2.y/10.));
  return m-.26+.03*(vn(xz*.8)-.5)-.5*sst(9.,20.,xz.y);
}
vec3 boatLocal(vec3 p){ vec3 q=p-BOAT; float c=cos(BOAT_YAW), s=sin(BOAT_YAW); return vec3(q.x*c-q.z*s, q.y, q.x*s+q.z*c); }

// ---------------------------------------------------------------- the scene
// (Groups of small things are only worked out when the ray is nearer to their bounds than to
// anything found so far; the bound's own distance is a safe step otherwise.)
vec2 map(vec3 p){
  vec2 r=vec2(1e9,M_NONE);
  r=U(r, (p.y-bankH(p.xz))*.6, M_BANK);
  // rocks at the water's edge
  if(sdBox3(p, vec3(2.6,0.,4.1), vec3(.9,.4,2.9))<r.x){
    float rk=min(min(length((p-vec3(2.25,.02,3.1))/vec3(1.,.6,1.))*.6-.19, length((p-vec3(2.7,-.02,4.9))/vec3(1.,.6,1.))*.6-.24),
                 min(length((p-vec3(3.05,0.,1.7))/vec3(1.,.6,1.))*.6-.156, length((p-vec3(2.15,-.05,6.5))/vec3(1.,.6,1.))*.6-.18));
    r=U(r, rk+.03*(vn3(p*7.)-.5), M_ROCK);
  }
  // bushes
  if(sdBox3(p, vec3(4.8,.7,6.6), vec3(2.6,.9,4.1))<r.x){
    float b=1e9;
    for(int i=0;i<25;i++){ vec4 B=uBush[i]; b=smin(b, length(p-B.xyz)-B.w, .18); }
    if(b<.4) b=(b+mix(.35,.22,uLeafAmt)*(fbm3d(p*4.2)-.5)+.07*(vn3(p*11.)-.5))*.7;
    r=U(r, b, M_BUSH);
  }
  // reeds and cattails in the shallows
  if(sdBox3(p, vec3(-2.6,.5,3.), vec3(1.7,.85,1.5))<r.x || sdBox3(p, vec3(1.85,.4,4.3), vec3(.6,.7,.6))<r.x){
    float rd=1e9, ct=1e9;
    for(int i=0;i<34;i++){
      vec4 R=uReed[i]; vec2 lean=(vec2(h11(float(i)*3.7),h11(float(i)*5.3))-.5)*.16;
      vec3 a=vec3(R.x,-.3,R.y), b=vec3(R.x+lean.x,R.z,R.y+lean.y);
      rd=min(rd, sdTaper(p,a,b,.012,.004));
      if(R.w>.5) ct=min(ct, sdTaper(p, mix(a,b,.78), mix(a,b,.92), .022, .02));
    }
    r=U(r, rd, M_REED); r=U(r, ct, M_CATTAIL);
  }
  // lily pads (not in winter), some with a flower
  if(uLeafAmt>.25 && abs(p.y)<.1 && (sdBox3(p, vec3(-1.4,0.,3.8), vec3(1.4,.1,1.2))<r.x || sdBox3(p, vec3(1.55,0.,4.6), vec3(1.,.1,1.))<r.x)){
    float lp=1e9, lf=1e9;
    for(int i=0;i<12;i++){
      vec4 L=uLily[i];
      lp=min(lp, max(length(p.xz-L.xy)-L.z, abs(p.y-.006)-.006));
      if(L.w>.5) lf=min(lf, length((p-vec3(L.x,.035,L.y))/vec3(1.,.7,1.))*.7-.03);
    }
    r=U(r, lp, M_LILY); r=U(r, lf, M_LILYF);
  }
  // lupines by the roots
  if(sdBox3(p, vec3(3.5,.5,7.), vec3(1.2,.7,1.4))<r.x){
    float lu=1e9;
    for(int i=0;i<9;i++){ vec4 L=uLupine[i]; lu=min(lu, sdTaper(p, L.xyz, L.xyz+vec3(0.,L.w,0.), .035, .008)); }
    r=U(r, lu+.008*(vn3(p*40.)-.5), M_LUPINE);
  }
  // the rowboat, its post and mooring rope
  if(sdBox3(p, vec3(1.6,.4,8.8), vec3(1.6,.6,.9))<r.x){
    vec3 q=boatLocal(p);
    float outer=length((q-vec3(0.,.14,0.))/vec3(1.15,.3,.42))*.3-.3;
    float inner=length((q-vec3(0.,.2,0.))/vec3(1.07,.27,.36))*.27-.27;
    float hull=max(max(outer,-inner), q.y-.3);
    vec3 sq=abs(q-vec3(0.,.2,0.))-vec3(.1,.018,.36);
    r=U(r, min(hull, length(max(sq,0.))+min(max(sq.x,max(sq.y,sq.z)),0.)), M_BOAT);
    r=U(r, sdTaper(p, uPost-vec3(0.,.2,0.), uPost+vec3(0.,.62,0.), .06, .05), M_POST);
    vec3 bow=BOAT+vec3(cos(BOAT_YAW)*1.08, .3, -sin(BOAT_YAW)*1.08);
    r=U(r, sdTaper(p, uPost+vec3(0.,.5,0.), bow, .012, .012), M_ROPE);
  }
  // fairy lights along the swing's limb
  if(sdBox3(p, vec3(.9,4.9,7.), vec3(2.9,.5,.4))<r.x){
    float bd=1e9; for(int i=0;i<21;i++) bd=min(bd, length(p-uBulb[i])-.05);
    r=U(r, bd, M_BULB);
  }
  // the tree
  if(sdBox3(p, vec3(3.,3.9,7.4), vec3(7.,4.9,5.8))<r.x){
    float wood=1e9, leaf=1e9, vine=1e9;
    float ls=sst(.05,.9,uLeafAmt);
    for(int g=0;g<64;g++){
      if(g>=uNGroups) break;
      int gi=uTreeOff.y+g*3;
      vec4 G0=tx(gi);
      if(length(p-G0.xyz)-G0.w > min(r.x, min(wood, min(leaf, vine)))) continue;
      vec4 G1=tx(gi+1), G2=tx(gi+2);
      int s0=int(G1.x), ns=int(G1.y), c0=int(G1.z), nc=int(G1.w), v0=int(G2.x), nv=int(G2.y);
      for(int k=0;k<40;k++){
        if(k>=ns) break;
        vec4 A=tx((s0+k)*2), B=tx((s0+k)*2+1);
        wood=min(wood, sdTaper(p, A.xyz, B.xyz, A.w, B.w));
      }
      if(ls>.01) for(int k=0;k<16;k++){
        if(k>=nc) break;
        vec4 C=tx(uTreeOff.z+c0+k);
        leaf=smin(leaf, length(p-C.xyz)-C.w*ls, .18);
      }
      for(int k=0;k<10;k++){
        if(k>=nv) break;
        int vi=v0+k; vec4 Vn=tx(uTreeOff.w+vi);
        if(h11(float(vi)*7.31)>uVineAmt) continue;
        float L=Vn.w*uVineLen, yy=clamp(Vn.y-p.y,0.,L);
        vec2 c=Vn.xz+vec2(.12*sin(yy*1.3+Vn.z), .08*sin(yy*1.1+Vn.x));
        float th=mix(.016, .04+.035*(vn3(p*vec3(10.,7.,10.))-.4), ls)*(1.-.5*sst(L*.6,L,yy));
        vine=min(vine, max(length(p.xz-c)-th, max(p.y-Vn.y, Vn.y-L-p.y)));
      }
    }
    if(wood<.15) wood-=.02*(fbm3d(p*vec3(6.,1.5,6.))-.5);           // bark ridges
    if(leaf<.6) leaf=(leaf+.38*(fbm3d(p*2.6)-.5)+.12*(vn3(p*8.)-.5))*.7;   // leafy, with gaps
    r=U(r, wood, M_WOOD); r=U(r, leaf, M_LEAF); r=U(r, vine*.8, M_VINE);
  }
  return r;
}

vec3 calcNormal(vec3 p){
  const vec2 e=vec2(1.,-1.)*.002;
  return normalize(e.xyy*map(p+e.xyy).x + e.yyx*map(p+e.yyx).x + e.yxy*map(p+e.yxy).x + e.xxx*map(p+e.xxx).x);
}

// march a camera ray: stops at the lake surface (returns M_WATER) or the sky (M_NONE). Inside
// the volume its rough distances let the ray stride through open air; the exact model is only
// worked out near a surface.
float volRough(vec3 p);
vec2 marchView(vec3 o, vec3 d, int steps){
  float tw= d.y<-1e-4 ? -o.y/d.y : 1e9, tmax=min(tw, 60.), t=0.;
  for(int i=0;i<260;i++){
    if(i>=steps) break;
    float rough=volRough(o+d*t);
    if(rough>.3){ t+=rough-.18; if(t>tmax) break; continue; }
    vec2 h=map(o+d*t);
    if(h.x<.0012*(1.+t)) return vec2(t,h.y);
    t+=h.x*.85;
    if(t>tmax) break;
  }
  return tw<1e8 ? vec2(tw, M_WATER) : vec2(60., M_NONE);
}

// the camera ray through a cell (wide screens see more to the sides, tall ones widen the view so
// the tree and the swing fit across; index.js project() uses the same rule)
vec3 camRay(vec2 cell, vec2 grid){
  vec3 f=normalize(uAim-uCam), rt=normalize(cross(vec3(0.,1.,0.),f)), up=cross(f,rt);
  vec2 uv=((cell+.5)/grid*2.-1.); uv.y=-uv.y;
  float aspect=grid.x/grid.y, vf=max(uFov*.5, uFit/aspect);
  return normalize(f+rt*uv.x*vf*aspect+up*uv.y*vf);
}

// ---------------------------------------------------------------- the volume (rough distances)
const vec3 VMIN=vec3(-4.5,-.6,.5), VMAX=vec3(9.5,9.,12.5);
uniform highp sampler3D uVol;
uniform float uVolReady;            // 1 once the volume is baked (the camera rays may use it)
float volD(vec3 p){
#ifdef NOGB
  return 1.;                       // (no volume without float targets: rough rays see nothing)
#endif
  vec3 u=(p-VMIN)/(VMAX-VMIN);
  if(any(lessThan(u,vec3(0.))) || any(greaterThan(u,vec3(1.)))) return max(sdBox3(p,(VMIN+VMAX)*.5,(VMAX-VMIN)*.5), 0.)+.08;
  return texture(uVol,u).r;
}
float volMat(vec3 p){
  vec3 u=clamp((p-VMIN)/(VMAX-VMIN),0.,.9999);
  return texelFetch(uVol, ivec3(u*vec3(textureSize(uVol,0))), 0).g;
}
float volRough(vec3 p){             // the volume's distance, or -1 outside it (or without it)
#ifdef NOGB
  return -1.;
#endif
  vec3 u=(p-VMIN)/(VMAX-VMIN);
  if(any(lessThan(u,vec3(.01))) || any(greaterThan(u,vec3(.99)))) return -1.;
  return uVolReady>.5 ? texture(uVol,u).r : -1.;
}
vec3 volNormal(vec3 p){
  const vec2 e=vec2(1.,-1.)*.06;
  return normalize(e.xyy*volD(p+e.xyy) + e.yyx*volD(p+e.yyx) + e.yxy*volD(p+e.yxy) + e.xxx*volD(p+e.xxx));
}
// how much light reaches p along l, through the volume (soft edges from k)
float volShadow(vec3 p, vec3 l, float k, int steps){
  float res=1., t=.06;
  for(int i=0;i<64;i++){
    if(i>=steps) break;
    vec3 q=p+l*t;
    if(q.y>VMAX.y) break;
    float h=volD(q);
    res=min(res, k*max(h,0.)/t);
    if(res<.02) break;
    t+=clamp(h,.06,.7);
    if(t>16.) break;
  }
  return clamp(res,0.,1.);
}
// a rough ray through the volume: (distance, material), M_NONE if it leaves
vec2 volMarch(vec3 o, vec3 d, float tmax, int steps){
  float t=.05;
  for(int i=0;i<64;i++){
    if(i>=steps) break;
    vec3 q=o+d*t;
    float h=volD(q);
    if(h<.03) return vec2(t, volMat(q));
    t+=max(h*.9,.04);
    if(t>tmax) break;
  }
  return vec2(t, M_NONE);
}

// ---------------------------------------------------------------- base colours (for bounced light)
vec3 baseColour(float m){
  if(m==M_BANK) return mix(uGrassL*.55, vec3(.9,.92,.95), uSnowCover);
  if(m==M_WOOD) return uBark*.9;
  if(m==M_LEAF||m==M_VINE||m==M_BUSH) return uLeafM*.8;
  if(m==M_ROCK) return vec3(.48,.47,.45);
  if(m==M_REED||m==M_LUPINE||m==M_LILY) return vec3(.3,.45,.2);
  if(m==M_BOAT) return vec3(.3,.5,.5);
  return vec3(.4);
}

// ---------------------------------------------------------------- light
uniform vec3 uKeyDir, uKeyCol;   // the sun (or the moon at night) and its light
uniform float uKeyStr;
vec3 skyLight(vec3 d){
  return d.y>0. ? mix(gHz, gTop, sqrt(clamp(d.y,0.,1.)))*(.35+.65*uAmb) : mix(gHz*.35, uWater*.6, clamp(-d.y*3.,0.,1.));
}
`;
