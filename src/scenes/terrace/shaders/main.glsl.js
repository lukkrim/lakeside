// The terrace's scene pass: colour every cell from what it sees (the G-buffer), the light
// gathered over frames (sun shadow + bounced light), and its material; then the moving things:
// the view outside (the sun or moon, sea glitter, clouds, two ships), the curtain in the doorway, the sunbeam and
// floating dust, the lantern, fairy lights round the arch, the lamp at night, rain and snow.
export default /* glsl */ `
uniform highp sampler2D uGA, uGB, uAcc;
uniform vec3 uSunD;        // toward the sun (even when it's down)
uniform float uSunGlow;    // how bright the sun's disc / glow is in the sky
uniform float uKeyStr;     // 0..1: how strong the key light is (sun by day, moon at night)
uniform float uSway;       // the curtain's wave, advanced in index.js (faster in a gust, never jumping)

// ---------------------------------------------------------------- the view
uniform vec2 uSunUV, uMoonUV;  // where the sun and moon show through the doorway (view u, v)

// a white ferry, in its own units: x -1 stern .. 1 bow, y up from the waterline. 0 = not the ship
float ferryPart(vec2 q){
  if(q.x<-1.||q.x>1.4||q.y<-.05||q.y>.62) return 0.;
  if(q.y<.14 && q.x>-.96 && q.x<.9+.7*(q.y+.05)) return q.y<.03 ? 1. : 2.;     // hull: dark stripe, white
  if(q.y<.27 && q.x>-.8 && q.x<.62-(q.y-.14)*.9) return abs(q.y-.205)<.03 && fract(q.x*15.)<.55 ? 4. : 3.; // deck, windows
  if(q.y<.39 && q.x>-.62 && q.x<.36-(q.y-.27)*.9) return q.x>.12 && abs(q.y-.33)<.025 ? 5. : 3.;        // upper deck, bridge
  if(q.y<.56 && q.x>-.48 && q.x<-.28+(q.y-.39)*.3) return q.y>.5 ? 7. : 6.;   // funnel
  if(q.y<.6 && abs(q.x-.05)<.018) return 8.;                                // mast
  return 0.;
}
// a small sailing boat: hull, mast, mainsail and jib. x -1..1 along, y up
float sailPart(vec2 q){
  if(q.y<.0 && q.y>-.1 && abs(q.x)<.9-.8*q.y*q.y*40.) return 1.;
  if(abs(q.x+.05)<.03 && q.y>=0. && q.y<1.5) return 2.;
  if(q.y>.08 && q.x<-.05 && q.x>-.8*(1.42-q.y)/1.34) return 3.;            // main
  if(q.y>.08 && q.x>-.02 && q.x<.8*(1.3-q.y)/1.22) return 4.;               // jib
  return 0.;
}

vec3 view(vec3 d, out float vglow){
  vglow=0.;
  float u=d.x/max(d.z,.05), v=d.y/max(d.z,.05);
  const float hz=-.03;
  float nt=uNight;
  vec3 c=mix(uSkyLo, uSkyHi, sst(hz,.45,v));
  // the sun, low and large in the doorway: a warm glow, then the disc
  vec2 sp=vec2(u,v)-uSunUV; float sr=length(sp);
  float low=sst(.12,-.02,uSunUV.y);                       // near the horizon: deeper orange
  vec3 sc=mix(vec3(1.,.87,.5), vec3(1.,.48,.2), low);
  float sa=sst(0.,.25,uSunGlow);
  c+=sc*sa*(exp(-sr*14.)*(.18+.25*low)+exp(-sr*40.)*.35);
  c=mix(c, sc*(1.05+.12*sst(.05,0.,sr)), smoothstep(.05,.045,sr)*sa);
  // the moon, with its phase and a few darker seas
  if(nt>.05 && uMoonUp>.01){
    vec2 mp=(vec2(u,v)-uMoonUV)/.036; float mr=length(mp);
    float k=cos(6.2832*uMoonPhase), edge=k*sqrt(max(1.-mp.y*mp.y,0.));
    float lit=smoothstep(-.06,.06, (uMoonPhase<.5 ? mp.x : -mp.x)-edge+.08);
    float seas=.82+.18*sst(.55,.35,fbm3(mp*2.2+4.));
    vec3 mc=mix(uSkyHi*.9+vec3(.03), vec3(2.,1.96,1.82)*seas, lit);
    float a=smoothstep(1.06,.94,mr)*nt*uMoonUp*(1.-uClouds*.8);
    c=mix(c, mc, a);
    c+=vec3(.7,.78,.95)*exp(-mr*.9)*.12*nt*uMoonUp*(1.-uClouds*.6);
    vglow+=a*lit*.5;
  }
  if(nt>.05 && v>hz){
    vec2 sg=floor(vec2(u,v)*140.); float h=h21(sg+7.);
    if(h>.993 && length(vec2(u,v)-uMoonUV)>.07) c+=vec3(1.,1.,1.1)*nt*(1.-uClouds)*(h-.993)*150.*(.6+.4*sin(uT*2.+h*900.));
  }
  if(uClouds>.02 && v>hz){
    float cn=fbm(vec2(u*2.2-uT*.005*(.4+uWind*2.), v*8.));
    float lo=.66-uClouds*.48; float cov=smoothstep(lo,lo+.2,cn)*sst(hz,hz+.05,v);
    vec3 cc=mix(mix(uSkyLo,vec3(1.),.5)*(1.-uGloom*.45), uSkyLo*1.2, nt);
    c=mix(c, cc*(.85+.3*(cn-lo)), cov*.92);
  } else if(v>hz){
    float cl=sst(.58,.75,fbm(vec2(u*2.5-uT*.003, v*9.)))*sst(.05,.15,v);
    c=mix(c, mix(vec3(1.),uSkyLo,.3), cl*.55*(1.-nt*.6));
  }
  // a far island on the right, hazy blue
  float isl=hz+.03*sst(.02,.1,u)*sst(.32,.18,u)*(.7+.5*fbm3(vec2(u*5.,1.)));
  if(v<isl && v>hz-.003) c=mix(vec3(.58,.65,.78), uSkyLo*.5, nt*.8);
  // the ships, crossing slowly: a ferry heading left nearer in, a sailing boat drifting right far
  // out. Each goes off behind the door frame and comes back a few minutes later
  float fL=.085, fu=.42-mod(uT*.0042+.55,1.7), fv=hz-.036+.0008*sin(uT*.9);
  float sL=.024, su=-.5+mod(uT*.0017+.62,1.25), sv=hz-.009+.0012*sin(uT*1.3);
  if(v<hz){
    // the sea: lighter far off, a path of glitter under the sun (or the moon)
    float t=sst(hz,hz-.4,v);
    vec3 far=mix(uSkyLo*vec3(.62,.8,.95), uSkyLo*.3, nt), near=mix(vec3(.06,.26,.5), vec3(.02,.04,.09), nt);
    near=mix(near, near*.6+vec3(.05), uClouds*.6);
    c=mix(far, near, t);
    bool sunUp=uSunGlow>.05;
    float lu= sunUp ? uSunUV.x : uMoonUV.x;
    float lh= sunUp ? 1.-sst(.02,.3,uSunUV.y-hz)*.5 : 1.;   // a low sun lays a longer, brighter path
    float path=exp(-abs(u-lu)*(2.5+14.*t)/lh)*max(uSunGlow*lh, nt*uMoonUp*.5)*(1.-uClouds*.7);
    float gl=step(h21(floor(vec2(u*90., v*300.+uT*1.6))), .08+.6*path)*(.25+path);
    c+=mix(uSun, vec3(.8,.85,1.), nt)*gl*.7*(1.-uClouds*.6);
    vglow+=gl*path*.6;
    // the ships' wakes and their wobbly reflections
    if(v<fv && v>fv-.007 && u>fu+fL && u<fu+fL*3.2 && h21(vec2(floor(u*220.),floor(v*400.)+uT))<.55-(u-fu-fL)*4.)
      c=mix(c, vec3(.88,.94,.98)*mix(1.,.35,nt), .75);
    float wob=.004*sin(v*900.+uT*3.);
    float rf=ferryPart(vec2((fu-u+wob)/fL, (fv-v)/fL*1.3));
    if(rf>0.) c=mix(c, (rf==1.||rf==6. ? vec3(.12,.18,.32) : vec3(.9))*mix(1.,.3,nt), .22);
    float rs=sailPart(vec2((u-su+wob)/sL, (sv-v)/sL*1.3));
    if(rs>2.) c=mix(c, vec3(.9)*mix(1.,.3,nt), .2);
  }
  // the ferry: white with a blue stripe and funnel, its windows lit warm at night
  float fp=ferryPart(vec2((fu-u)/fL, (v-fv)/fL));
  if(fp>0.){
    float dim=mix(1.,.28,nt), shade= v-fv>.27*fL ? 1. : .92;
    vec3 sc= fp==1. ? vec3(.12,.2,.38) : fp==4.||fp==5. ? vec3(.2,.27,.4) : fp==6. ? vec3(.13,.33,.65) : fp==7. ? vec3(.1,.1,.12) : fp==8. ? vec3(.5) : vec3(.97,.96,.93)*shade;
    c=sc*dim;
    if(fp==4.||fp==5.){ float on=sst(.2,.6,nt)*step(.3,h21(vec2(floor(u*600.),9.))); c=mix(c, vec3(1.,.8,.48)*1.4, on); vglow+=on*.7; }
  }
  // its mast light at night
  vec2 ml=vec2((fu-u)/fL-.05, (v-fv)/fL-.62);
  if(nt>.2 && length(ml)<.05){ c=vec3(1.,.96,.85)*1.5; vglow+=nt; }
  // the sailing boat
  float bp=sailPart(vec2((u-su)/sL, (v-sv)/sL));
  if(bp>0.){
    float dim=mix(1.,.25,nt);
    c=(bp==1. ? vec3(.15,.2,.32) : bp==2. ? vec3(.35,.3,.25) : bp==3. ? vec3(.98,.97,.94) : vec3(.86,.88,.9))*dim;
  }
  if(nt>.2 && length(vec2((u-su)/sL+.05, (v-sv)/sL-1.5))<.12){ c=vec3(1.,.95,.85)*1.3; vglow+=nt*.6; }
  // haze and fog toward the horizon
  c=mix(c, uSkyLo, uFog*.6*sst(.3,-.05,abs(v-hz)));
  return c;
}

// ---------------------------------------------------------------- seasons
// From the shared season values: gWin 1 in winter, gAut 1 in autumn, gSpr 1 in spring (they ease
// into each other as the season changes). Summer is when all three are low.
float gWin=0., gAut=0., gSpr=0.;

// ---------------------------------------------------------------- materials
vec3 albedo(float m, vec3 p, vec3 n){
  float x=p.x, y=p.y, z=p.z;
  if(m==M_WALL||m==M_BACK||m==M_BENCH||m==M_PARAPET){
    vec3 c=vec3(.95,.91,.84)*(.93+.08*fbm3(vec2(x*4.+z*4., y*4.)));
    if(m==M_BACK && z<WALL_Z0+.01){
      float ar=length(vec2(x, max(y-ARCH_SPRING,0.)));
      if(abs(ar-ARCH_W-.08)<.06 && (y>ARCH_SPRING || abs(abs(x)-ARCH_W-.08)<.06)) c=vec3(.09,.33,.64);
    }
    return c;
  }
  if(m==M_FLOOR){
    if(z<WALL_Z1){
      vec2 t=floor(vec2(x,z)/.32), f=fract(vec2(x,z)/.32);
      if(f.x<.06||f.y<.06) return vec3(.86,.8,.7);
      return mix(vec3(.74,.4,.25), vec3(.66,.33,.2), step(.5,h21(t+2.)))*(.86+.2*h21(t+5.)+.08*fbm3(vec2(x,z)*9.));
    }
    float row=floor(z/.45); vec2 g=vec2(x/.55+row*.5, z/.45); vec2 f=fract(g);
    vec3 c= (f.x<.04||f.y<.05) ? vec3(.64,.62,.58) : vec3(.8,.77,.72)*(.9+.12*h21(floor(g)+7.));
    // fallen bougainvillea petals in spring, dry leaves in autumn, gathered toward the plants
    vec2 lid=floor(vec2(x,z)*16.); float lh=h21(lid+31.);
    float near=.4+sst(4.5,6.6,z)+.8*exp(-length(vec2(x,z)-TREE.xz)*1.5);
    if(lh<(.05*gSpr+.09*gAut+.01)*near){
      float k=h21(lid+77.);
      vec3 leaf= k<.4 ? vec3(.82,.55,.2) : k<.7 ? vec3(.58,.34,.14) : vec3(.84,.24,.46);
      c=mix(leaf, vec3(.86,.2,.52)*(.85+.3*k), gSpr*(1.-gAut));
    }
    return c;
  }
  if(m==M_DOOR){
    vec3 c=vec3(.08,.3,.58)*(.9+.15*fbm3(vec2(x*3.,y*20.)));
    for(int k=0;k<2;k++){
      vec3 q=doorLocal(p, k==0?-1.:1.);
      if(q.x<-.02||q.x>ARCH_W+.02||abs(q.z)>.08) continue;
      float u=q.x/ARCH_W, v=q.y/ARCH_SPRING;
      if(abs(u-.5)<.02||abs(v-.48)<.012||abs(v-.06)<.01||abs(v-.94)<.01||abs(u-.08)<.02||abs(u-.92)<.02) c=vec3(.05,.18,.38);
      if(v>.55&&v<.9&&u>.14&&u<.86&&abs(u-.5)>.04&&abs(fract((v-.55)/.35*3.)-.5)<.42) c=vec3(.55,.7,.82);
      if(length(vec2(u-.9,v-.5))<.025) c=vec3(.85,.7,.35);
    }
    return c;
  }
  if(m==M_CUSHION){
    vec3 c=mod(floor(z*14.),2.)<.5 ? vec3(.12,.34,.62) : vec3(.95,.94,.9);
    // in winter a red wool blanket is thrown over it
    vec2 ch=floor(vec2(z*7.,y*7.+x*7.)); vec3 wool=mod(ch.x+ch.y,2.)<.5 ? vec3(.62,.14,.12) : vec3(.9,.84,.72);
    return mix(c, wool*(.9+.15*h21(floor(vec2(z,x)*90.))), gWin*step(.35,y)*step(z,2.1));
  }
  if(m==M_PILLOW) return mod(floor(y*18.),2.)<.5 ? vec3(.95,.78,.3) : vec3(.96,.94,.9);
  if(m==M_WOOD||m==M_CHAIR) return vec3(.5,.34,.2)*(.8+.4*fbm3(vec2(x*25., z*25.+y*4.)));
  if(m==M_SHELF) return vec3(.55,.37,.22);
  if(m==M_RUSH) return vec3(.78,.62,.36)*(.75+.4*step(.5,fract((x+z)*60.)));
  if(m==M_JUG) return abs(y-.9)<.025 ? vec3(.09,.33,.64) : vec3(.95,.94,.9);
  if(m==M_BOWL) return vec3(.92,.9,.84);
  if(m==M_LEMON){
    float sp=.9+.15*h21(floor(vec2(x,y)*400.));
    if(z>WALL_Z1) return mix(vec3(.42,.58,.2), vec3(1.,.84,.18), clamp(.3+gWin*.7+gAut*.35,0.,1.))*sp;
    // the bowl: lemons, pomegranates in autumn, oranges in winter
    return mix(mix(vec3(1.,.84,.18), vec3(.68,.1,.12), gAut), vec3(1.,.52,.1), gWin)*sp;
  }
  if(m==M_POT) return vec3(.76,.42,.28)*(.85+.2*fbm3(vec2(x,y)*20.));
  if(m==M_JAR){ float k=floor((x-1.85)/.2); return mod(k,2.)<.5 ? vec3(.76,.42,.28) : (y>1.82 ? vec3(.95,.94,.9) : vec3(.09,.33,.64)); }
  if(m==M_TRUNK) return vec3(.4,.3,.2);
  if(m==M_LEAF){
    vec3 c=mix(vec3(.22,.42,.18), vec3(.3,.52,.2), gSpr*.7);
    c=mix(c, vec3(.18,.32,.17), gWin*.6)*(.7+.6*h31(floor(p*40.)));
    if(z>WALL_Z1 && h31(floor(p*45.)+5.)<.1*gSpr+.02) c=vec3(.98,.96,.92);   // lemon blossom
    return c;
  }
  if(m==M_OLIVE){
    if(h31(floor(p*60.)+9.)<.07*gAut) return vec3(.18,.1,.18);                // ripe olives in autumn
    return h31(floor(p*45.))<.5 ? vec3(.42,.5,.34) : vec3(.3,.38,.26);
  }
  if(m==M_BOUG){
    float fl=step(h31(floor(p*30.)), .7*gBloom);
    vec3 lf=mix(vec3(.22,.42,.18), vec3(.4,.36,.22)*(.8+.4*h31(floor(p*50.))), gWin*.55);   // thin, browner leaves in winter
    return mix(lf, vec3(.86,.18,.52)*(.8+.4*h31(floor(p*60.)+3.)), fl);
  }
  if(m==M_GERANIUM){ float fl=step(h31(floor(p*28.)), .45*gBloom); return mix(vec3(.24,.46,.2), vec3(.9,.16,.14)*(.8+.4*h31(floor(p*70.)+1.)), fl); }
  if(m==M_GULL) return (y<1.04 && x>.5) ? vec3(.5,.52,.56) : vec3(.97);
  if(m==M_PLATE){
    vec3 cs[5]; float rs[5];
    cs[0]=vec3(2.3,2.28,.17); cs[1]=vec3(1.88,2.5,.12); cs[2]=vec3(2.72,2.52,.12); cs[3]=vec3(2.05,2.0,.09); cs[4]=vec3(2.55,2.02,.08);
    float b=9.; vec2 rel=vec2(0.);
    for(int k=0;k<5;k++){ float dd=length(vec2(x,y)-cs[k].xy)/cs[k].z; if(dd<b){ b=dd; rel=vec2(x,y)-cs[k].xy; } }
    bool ring=abs(b-.82)<.08||abs(b-.45)<.05||(b<.3&&fract(atan(rel.y,rel.x)*1.27)<.5);
    return ring ? vec3(.09,.33,.64) : vec3(.95,.94,.9);
  }
  if(m==M_HAT){ float r_=length(vec2(x+2.35,y-1.75)); vec3 c=vec3(.86,.72,.45)*(.85+.2*step(.5,fract(r_*60.))); if(abs(r_-.13)<.02) c=vec3(.2,.3,.55); return c; }
  if(m==M_RUG){
    float rz=(z-1.45)/1.2; float band=clamp(floor(rz*9.),0.,8.);
    vec3 c=mod(band,2.)>.5 ? vec3(.95,.9,.8) : (band==0.||band==8. ? vec3(.75,.3,.22) : (band==2.||band==6. ? vec3(.2,.35,.6) : vec3(.85,.62,.3)));
    float fz=abs(fract(rz*9.)-.5);
    if(mod(band,2.)>.5 && abs(fract(x*5.)-.5)<fz*.9+.05 && fz<.3) c=vec3(.75,.3,.22);
    if(abs(x-.35)>1.03) c=vec3(.9,.86,.76);
    return c*(.9+.1*h21(floor(vec2(x,z)*60.)));
  }
  if(m==M_RATTAN) return vec3(.78,.6,.36)*(.7+.4*float((fract((x+z)*40.)<.5)!=(fract(y*40.)<.5)));
  if(m==M_CORD) return vec3(.2,.18,.16);
  if(m==M_LMETAL) return vec3(.14,.13,.12);
  if(m==M_CUP) return abs(y-.83)<.008 ? vec3(.09,.33,.64) : (y>.86 && length(vec2(x-.6,z-1.5))<.038 ? vec3(.45,.25,.1) : vec3(.95,.94,.9));
  if(m==M_LGLASS) return vec3(.75,.72,.62);
  return vec3(.5);
}

// how much of the lantern's light reaches p (stops short of the lantern's own glass)
float lanShadow(vec3 p, vec3 l, float dist){
  float res=1., t=.03;
  for(int i=0;i<28;i++){
    if(t>dist-.17) break;
    float h=map(p+l*t).x;
    res=min(res, 8.*max(h,0.)/t);
    if(res<.02) break;
    t+=clamp(h,.02,.3);
  }
  return clamp(res,0.,1.);
}

// ---------------------------------------------------------------- main
void main(){
  W=uGrid.x; H=uGrid.y; R=W/H; PX=1./H;
  ivec2 px=ivec2(gl_FragCoord.xy);
  vec2 cf=vec2(floor(gl_FragCoord.x), H-1.-floor(gl_FragCoord.y));
  gWin=sst(.45,.05,uFoliage); gAut=sst(.3,.8,uLitter); gSpr=clamp(uPetals,0.,1.);
  gBloom=clamp(.12+.86*uFoliage-.4*gAut, .1, 1.);
  vec3 d=camRay(cf, uGrid);
  float glow=0.;
  vec3 p, n; float mat, depth, sh; vec3 ind;
#ifdef NOGB
  vec2 h=march(uCam, d, 40., 120);
  mat=h.y; depth=h.x; p=uCam+d*h.x;
  n= mat==M_NONE ? vec3(0.) : calcNormal(p);
  sh= (mat!=M_NONE && dot(n,uKeyDir)>0.) ? shadowRay(p+n*.003, uKeyDir, 12., 40) : 0.;
  // no bounced light here: the sky, a bit of warm floor glow, darker in corners
  ind=skyLight(n)*.55 + vec3(.25,.17,.1)*uKeyStr*step(p.z,WALL_Z0);
#else
  vec4 A=texelFetch(uGA,px,0), B=texelFetch(uGB,px,0), acc=texelFetch(uAcc,px,0);
  mat= A.w<.5 ? M_NONE : A.w; p=A.xyz; n=B.xyz; depth= mat==M_NONE ? 40. : B.w;
  sh=acc.a;
  // bounced light, smoothed over neighbouring cells on the same surface (same facing, similar
  // distance), so the few rays per frame don't show as speckle or shimmer
  ind=vec3(0.); float ws=0.;
  for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){
    ivec2 q=clamp(px+ivec2(i,j), ivec2(0), ivec2(int(uGrid.x)-1, int(uGrid.y)-1));
    vec4 Bq=texelFetch(uGB,q,0);
    if(Bq.w<0.) continue;
    float w=pow(max(dot(Bq.xyz,n),0.),12.)*exp(-abs(Bq.w-B.w)/(.04*B.w+.02))*exp(-float(i*i+j*j)*.18);
    ind+=texelFetch(uAcc,q,0).rgb*w; ws+=w;
  }
  ind= ws>0. ? ind/ws : acc.rgb;
#endif
  vec3 col; float vg;
  bool inside=p.z<WALL_Z0 && mat!=M_NONE;
  if(mat==M_NONE){ col=view(d, vg); glow+=vg; depth=40.; }
  else {
    vec3 al=albedo(mat,p,n);
    // snow settles on the terrace and anything facing up outside
    if(!inside && uSnowCover>.01) al=mix(al, vec3(.94,.96,1.), uSnowCover*sst(.4,.8,n.y)*.9);
    // rain darkens the terrace
    if(!inside) al*=1.-uRain*.3*sst(.4,.8,n.y);
    float ndl=max(dot(n,uKeyDir),0.);
    float sunk= inside ? 1. : .55;              // the eye adjusts: indoors brighter, the sunny terrace toned down
    float gain= inside ? 3. : .95;
    vec3 L=uKeyCol*ndl*sh*sunk + ind*gain + lampLight(p,n)*(inside ? 1. : .3);
    // the lantern on the terrace, with real shadows from the pot, tree and parapet
    if(uLights>.01 && !inside && mat!=M_LGLASS){
      vec3 ll=LAN_L-p; float ld=length(ll);
      if(ld<5.) L+=lanternLight(p,n)*lanShadow(p+n*.01, ll/ld, ld);
    }
    col=al*L;
    // a reflection of the bright doorway in the glazed tiles near it
    if(mat==M_FLOOR && inside) col+=uSkyLo*.05*sst(1.5,3.,p.z)*(1.-uNight*.8);
    // the lamp itself glows when it's on
    if(mat==M_RATTAN && uLampOn>.01){ col=mix(col, vec3(1.,.72,.4)*1.3, uLampOn*.8); glow+=uLampOn*.7; }
    if(mat==M_CORD) col*=.6;
    // the lantern's glass: the candle inside, brightest in the middle, iron bars across the panes
    if(mat==M_LGLASS){
      vec3 q=p-LAN; float s_=abs(q.x)>abs(q.z) ? q.z : q.x;
      float bar=max(step(abs(s_),.01), step(abs(q.y-.2),.008));
      float core=1.-.55*sst(0.,.12,abs(q.y-.17));
      vec3 lit=vec3(1.,.7,.36)*1.5*core*lanternFlicker();
      col=mix(col, lit, uLights*(1.-bar*.85)); glow+=uLights*core*(1.-bar);
    }
    // fairy lights strung round the arch, inside
    if(uLights>.01 && mat==M_BACK && p.z<WALL_Z0+.01){
      float ar=length(vec2(p.x, max(p.y-ARCH_SPRING,0.)));
      float along= p.y>ARCH_SPRING ? atan(p.y-ARCH_SPRING, p.x)*ARCH_W : 0.;
      float off= p.y>ARCH_SPRING ? ar-ARCH_W-.2 : abs(p.x)-ARCH_W-.2;
      float s= p.y>ARCH_SPRING ? along : p.y+sign(p.x)*7.;
      float bi=floor(s/.16); float bp=(bi+.5)*.16;
      float dd=length(vec2(s-bp, off+.02*sin(bi*1.7)));
      if(p.y>.6 && dd<.05){
        float bl=(.65+.35*sin(uT*1.3+bi*1.9))*(1.+.4*uBeat);
        int k=int(mod(bi,4.));
        vec3 bc= k==0?vec3(1.,.78,.45): k==1?vec3(1.,.62,.36): k==2?vec3(1.,.9,.72):vec3(1.,.62,.56);
        float bm=smoothstep(.05,.02,dd);
        col=mix(col, bc*1.3, uLights*bl*bm); glow+=uLights*bl*bm;
      }
      // their warm wash on the wall
      col+=vec3(1.,.72,.42)*uLights*.06*sst(.5,0.,abs(off+.1))*step(.6,p.y);
    }
  }
  // the sheer curtain in the left of the doorway, moving with the breeze (more after a tap)
  float zc=WALL_Z0-.06;
  float tc=(zc-uCam.z)/d.z;
  if(tc>0. && tc<depth){
    vec3 q=uCam+d*tc;
    float sway=(.05+uWind*.08+uGust*.22)*sin(q.y*2.2+uSway)*sst(.2,2.6,q.y);
    float xw=q.x+.05*sin(q.y*5.+1.+uT*.6)+sway;
    float top=ARCH_SPRING+sqrt(max(ARCH_W*ARCH_W-q.x*q.x,0.));
    if(xw>-ARCH_W && xw<-.62+.08*sin(q.y*2.+uT*.5)+uGust*.25 && q.y>0. && q.y<top){
      float fold=.8+.2*sin(xw*55.+sin(q.y*3.+uT*.7)*2.);
      vec3 lin=vec3(.97,.96,.93)*fold*(.12+.6*uKeyStr+.3*(1.-uNight))+vec3(1.,.66,.36)*uLampOn*.12;
      col=col*.55+lin*.42; glow+=.08*uKeyStr;
    }
  }
  // the sunbeam through the doorway
  if(uKeyStr>.05 && uKeyDir.z>.05){
    float beam=0.;
    for(int s=0;s<9;s++){
      float tt=min(depth, (WALL_Z0-uCam.z)/max(d.z,.001))*(.15+.1*float(s));
      vec3 qq=uCam+d*tt;
      vec3 w=qq+uKeyDir*((WALL_Z0-qq.z)/uKeyDir.z);
      float topw=ARCH_SPRING+sqrt(max(ARCH_W*ARCH_W-w.x*w.x,0.));
      beam+=step(abs(w.x),ARCH_W)*step(0.,w.y)*step(w.y,topw)*step(qq.z,WALL_Z0);
    }
    beam/=9.;
    col+=uKeyCol*beam*.045;
  }
  // dust: real motes, each drifting on its own slow current. By day they float in the sunbeam
  // (each lives somewhere along the beam, between the doorway and the floor); at night they hang
  // round the lamp when it's on. They fade in and out at the edges, and pass behind things
  bool sunDust=uKeyStr>.05 && uKeyDir.z>.05 && uKeyDir.y>.03;
  float lampDust=uLampOn*uNight;
  if(sunDust || lampDust>.05){
    float vf=max(uFov*.5*min(1., 2./R), .36/R), cellW=2.*vf/H;  // size of a cell, per metre away
    float dm=0.;
    for(int i=0;i<80;i++){
      float fi=float(i);
      vec3 hs=vec3(h21(vec2(fi,1.)), h21(vec2(fi,2.)), h21(vec2(fi,3.)));
      vec3 vel=(vec3(h21(vec2(fi,4.)), h21(vec2(fi,5.)), h21(vec2(fi,6.)))-.5)*vec3(.014,.01,.008)+vec3(0.,.0015,0.);
      vec3 fr=fract(hs+vel*uT+.015*sin(uT*vec3(.21,.17,.13)*(1.+hs.zxy)+hs.yzx*40.));
      vec3 X; float b;
      if(sunDust){
        // a point in the doorway, then back along the light toward the floor
        float wx=(fr.x*2.-1.)*ARCH_W, wy=fr.y*(ARCH_SPRING+ARCH_W);
        float topw=ARCH_SPRING+sqrt(max(ARCH_W*ARCH_W-wx*wx,0.));
        X=vec3(wx,wy,WALL_Z0)-uKeyDir*(fr.z*min(wy/uKeyDir.y, 5.));
        b=sst(topw,topw-.12,wy)*sst(ARCH_W,ARCH_W-.12,abs(wx))*uKeyStr*sst(0.,.08,fr.z)*sst(1.,.9,fr.z);
      } else {
        X=vec3(-2.,2.25,2.25)+(fr-.5)*vec3(1.6,1.3,1.6);
        vec3 lr=X-vec3(-2.,2.25,2.25);
        b=lampDust*.7*exp(-dot(lr,lr)*2.5)*sst(1.,.9,fr.z)*sst(0.,.1,fr.z);
      }
      b*=sst(0.,.06,fr.x)*sst(1.,.94,fr.x)*sst(0.,.06,fr.y)*sst(1.,.94,fr.y);
      if(b<.01) continue;
      vec3 rel=X-uCam; float al=dot(rel,d);
      if(al<.3 || al>depth) continue;                         // behind the camera or behind something
      float dc=length(rel-d*al)/(al*cellW);                   // how many cells from this one
      float rc=max(.75, .008/(al*cellW));
      b*=(.55+.45*sin(uT*(.6+1.4*hs.x)+hs.y*50.))*smoothstep(1.6,.4,dc/rc)*min(1.,.75/rc);
      dm=max(dm,b);
    }
    col=mix(col, vec3(1.,.96,.86), clamp(dm,0.,1.)*.8); glow+=dm*.25;
  }
  // steam curling up from the tea when it's cold out
  float cold=max(gWin, gAut*.6);
  if(cold>.02){
    float tc_=(1.5-uCam.z)/d.z; vec3 q=uCam+d*tc_;
    float hgt=q.y-.87;
    if(tc_>0. && tc_<depth+.05 && hgt>0. && hgt<.32){
      float sx=q.x-.6-.025*sin(hgt*14.-uT*1.7)*hgt*5.-.01*sin(uT*.7);
      float w=.012+hgt*.06;
      float wisp=sst(w,0.,abs(sx))*sst(.32,.05,hgt)*(.55+.45*sin(hgt*30.-uT*3.+sx*80.));
      col=mix(col, vec3(.97,.96,.94), clamp(wisp,0.,1.)*.45*cold);
    }
  }
  // rain and snow, out on the terrace (and seen past it)
  bool outside= mat==M_NONE || p.z>WALL_Z0+.05;
  if(outside){
    vec2 pc=cf/uPS; float hid;
    if(uRain>.01){
      float r1=rLayer(pc,6.,vec2(4.+uWind*30.,90.),uRain*.45,7.,4.);
      float r2=rLayer(pc,9.,vec2(5.+uWind*40.,130.),uRain*.4,8.,6.);
      col=mix(col, mix(vec3(.74,.8,.9), vec3(.3,.34,.42), uNight), clamp(r1*.3+r2*.45,0.,.6));
    }
    // spring petals and autumn leaves drifting down past the doorway
    if(gSpr+gAut>.02){
      float h1, h2;
      float a1=pLayer(pc,14.,vec2(3.+uWind*14.,2.4),.1*(gSpr+gAut),11.,.5,h1);
      float a2=pLayer(pc,22.,vec2(5.+uWind*20.,3.4),.08*(gSpr+gAut),12.,.7,h2);
      vec3 lc1=mix(h1<.04 ? vec3(.85,.55,.2) : vec3(.7,.4,.16), vec3(.9,.3,.6), gSpr*(1.-gAut));
      vec3 lc2=mix(h2<.04 ? vec3(.8,.32,.14) : vec3(.88,.62,.24), vec3(.95,.45,.7), gSpr*(1.-gAut));
      float dim=mix(1.,.3,uNight);
      col=mix(col, lc1*dim, a1*.85); col=mix(col, lc2*dim, a2*.9);
    }
    if(uSnow>.01){
      float s1=pLayer(pc,10.,vec2(1.+uWind*6.,5.),uSnow*.5,1.,.45,hid);
      float s2=pLayer(pc,16.,vec2(uWind*9.,9.),uSnow*.4,2.,.75,hid);
      col=mix(col, vec3(.95,.97,1.), clamp(s1*.6+s2*.8,0.,1.));
    }
  }
  // lightning lights the doorway and everything facing it
  col+=vec3(.55,.6,.75)*uFlash*(outside ? .9 : .35);
  // the far view goes a little soft (a lens focused on the room) and hazy in fog
  if(depth>6.) col=mix(col, uSkyLo, uFog*.35*sst(6.,20.,depth));
  col*=mix(vec3(1.), uTint, .5);
  col=col/(1.+max(col-.7,0.)*1.6);
  col*=1.06; vec3 kn=step(vec3(.82),col); col=mix(col, .82+(col-.82)/(1.+(col-.82)*2.5), kn);
  o=vec4(clamp(col,0.,1.), clamp(glow,0.,1.));
}
`;
