// The lakeside's scene pass: colour every cell from what it sees (the G-buffer), the light
// gathered over frames (the sun's soft shadow, light from the sky and bounced off the tree and
// the bank) and its material; then the far view, the water and the moving things.
//
//   far view   painted, by direction: sky, sun, moon, stars, clouds; two mountain ranges
//              (ridgelines with a sunny and a shaded side); the far shore as two rows of tree
//              crowns; mist on the water
//   water      ripples (wind, rain, a fish now and then, the ducks' wakes), a mirror of the
//              sky, the far view, the tree and the swing, lighter where it's shallow, glitter
//   moving     the swing (from the swing's motion), two ducks, sun rays with dust through the
//              leaves, falling snow / leaves / petals / rain, birds, fireflies, lightning
export default /* glsl */ `
uniform highp sampler2D uGA, uGB, uAcc;
uniform vec3 uSunD, uMoonD;       // toward the sun and the moon (even when they're down)
uniform float uSunGlow;
uniform vec3 uRopeA, uRopeB, uSeatC, uSeatX, uSeatY;   // the swing: rope tops, the seat and its axes
uniform vec4 uDuck[2];            // x, z, facing, shown
uniform vec4 uFish;               // a fish ring: x, z, when it started

// ---------------------------------------------------------------- the far view
float ridged(float x, float s){
  float t=0., a=.5, f=1., n=0.;
  for(int k=0;k<5;k++){ float r=1.-abs(2.*vn(vec2(x*f, s+float(k)*3.1))-1.); t+=a*r*r; n+=a; f*=2.13; a*=.5; }
  return t/n;
}
float farP(float a){ return .06+.2*ridged(a*2.6, 3.); }
float nearP(float a){ return .03+.09*ridged(a*5.2, 11.); }
vec3 background(vec3 d, out float glow){
  glow=0.;
  float az=atan(d.x,d.z), el=d.y/max(length(d.xz),1e-4);
  float nt=uNight;
  vec3 col=mix(gHz, gTop, pow(sst(0.,.35,el),.8));
  // the sun, its glow; the moon; stars
  float sd=max(dot(d,uSunD),0.);
  col+=uSun*uSunGlow*(pow(sd,120.)*.5+pow(sd,12.)*.12*(1.+uFog));
  col=mix(col, uSun*1.3, smoothstep(.9993,.9996,sd)*uSunGlow);
  if(nt>.05 && el>0.){
    float md=dot(d,uMoonD);
    if(uMoonUp>.01){
      float disc=smoothstep(.99965,.9998,md);
      col=mix(col, vec3(1.9,1.85,1.7)*mix(.15,1.,clamp(.5-.5*cos(6.2832*uMoonPhase),0.,1.)), disc*nt*uMoonUp*(1.-uClouds*.8));
      col+=vec3(.6,.68,.9)*pow(max(md,0.),300.)*.3*nt*uMoonUp;
    }
    vec2 sg=floor(vec2(az,el)*160.); float h=h21(sg+7.);
    if(h>.992) col+=vec3(1.,1.,1.1)*nt*(1.-uClouds)*(h-.992)*120.*(.6+.4*sin(uT*2.+h*900.));
  }
  // clouds
  if(el>0.){
    vec2 cp=d.xz/max(d.y,.05);
    float cn=fbm(cp*.35+vec2(3.-uT*.004*(1.+uWind*3.),0.));
    float lo=.6-uClouds*.4;
    float cov=sst(lo,lo+.22,cn)*sst(.04,.14,el);
    vec3 cc=mix(mix(gHz,vec3(1.),.55)*(1.-uGloom*.45), gHz*1.25, nt);
    col=mix(col, cc*(.85+.3*(cn-lo)), cov*.8);
  }
  float sunAz=atan(uSunD.x,uSunD.z), sx=sign(sunAz-az);
  vec3 haze=gHz;
  float dayL=(.35+.65*uAmb)*(1.-nt*.75);
  // the far range: ridges with snow on the peaks
  float fp=farP(az);
  if(el<fp){
    float e=.006, sl0=farP(az+e)-farP(az-e);
    float a2=az+(fp-el)*1.3*sign(sl0);
    float fl=.5+.5*tanh(-(farP(a2+e)-farP(a2-e))/(2.*e)*sx*3.);
    float gully=fbm3(vec2(az*30.+el*50., el*35.-az*10.));
    vec3 rock=vec3(.33,.38,.48)*(.7+.5*fl)*(.85+.25*gully);
    float snowline=.17+.025*fbm3(vec2(az*12.,0.))-.09*uMtnSnow;
    vec3 sn=vec3(.95,.96,1.)*(.75+.3*fl);
    vec3 fc= (el>snowline && gully>.4) || el>snowline+.02 ? sn : rock;
    col=mix(fc*dayL, haze, .38+uFog*.3);
  }
  // the nearer range: lower, forested
  float np=nearP(az);
  if(el<np){
    float e=.004, sl0=nearP(az+e)-nearP(az-e);
    float a2=az+(np-el)*1.3*sign(sl0);
    float nl=.5+.5*tanh(-(nearP(a2+e)-nearP(a2-e))/(2.*e)*sx*3.);
    vec3 sl=mix(uForestD*.9+vec3(.03,.06,.05), vec3(.78,.8,.85), uSnowCover*.8+uMtnSnow*.2)*(.65+.55*nl);
    sl*=.8+.35*vn(vec2(az*260.,el*260.));
    col=mix(sl*dayL, haze, .3+uFog*.35);
  }
  // the far shore: two rows of tree crowns, firs and rounded trees, lit on the sun's side
  for(int row=0; row<2; row++){
    float dens= row==0 ? 85. : 60., hlo= row==0 ? .016 : .012, hhi= row==0 ? .04 : .032;
    float base= row==0 ? .004 : .002, seed= row==0 ? 1. : 9., hz= row==0 ? .4 : .2;
    float k=floor(az*dens), top=-1., rel=0., fir=0.;
    for(int o=-1;o<=1;o++){
      float kk=k+float(o);
      float c=(kk+.5+.4*(h11(kk*1.7+seed)-.5))/dens, w=(.75+.6*h11(kk*3.3+seed))/dens;
      float hh=hlo+(hhi-hlo)*h11(kk*5.1+seed);
      float isFir=step(h11(kk*7.7+seed),.55);
      float rr=abs(az-c)/w;
      float t= isFir>.5 ? base+hh*pow(max(1.-rr,0.),1.15) : base+hh*(.5+.5*sqrt(max(1.-rr*rr,0.)));
      if(rr<1. && t>top){ top=t; rel=(az-c)/w; fir=isFir; }
    }
    if(el<top){
      float side=.5+.5*tanh(rel*sx*3.), hi=sst(top-.006,top,el);
      vec3 tc= fir>.5 ? mix(uForestD, uForestD*.7, .3) : mix(uForestL*.6, uForestAcc*.8, uForestAccAmt);
      tc=mix(tc, vec3(.4,.36,.33), uBareForest*(1.-fir));
      tc=mix(tc, vec3(.85,.87,.9), uSnowCover*step(.55, vn(vec2(az*900.,el*700.)))*.8);
      tc*=(.7+.5*side+.25*hi)*(.85+.3*vn(vec2(az*700.,el*500.)))*dayL;
      col=mix(tc, haze*(.4+.6*dayL), hz+uFog*.3);
    }
  }
  if(el<.0025 && el>-.0005) col=mix(vec3(.5,.46,.4)*(.8+.3*vn(vec2(az*500.,el*2000.)))*dayL, haze, .3);
  // mist lying on the water along the far shore
  col=mix(col, gHz*1.05*(.4+.6*dayL), exp(-abs(el-.003)/(.006+.006*uFog))*(.3+uFog*.4));
  return col;
}

// ---------------------------------------------------------------- materials
vec3 albedo(float m, vec3 p, vec3 n){
  float x=p.x, y=p.y, z=p.z;
  float snowUp=uSnowCover*sst(.45,.75,n.y);
  if(m==M_BANK){
    vec3 g=mix(uGrassD, uGrassL, .45+.4*vn3(p*vec3(40.,40.,40.)))*.8;
    g=mix(g, vec3(.33,.27,.19), sst(.12,0.,y));                      // mud at the water's edge
    // fallen leaves in autumn; wildflowers in spring and summer
    vec2 gc=floor(p.xz/.075); float fh=h21(gc+3.), kind=h21(gc+7.);
    if(fh<uLitter*.12 && y>.03) g=mix(uLeafM, uLeafL, kind)*.85;
    if(fh>.9 && fh<.9+uFlowers*.085 && y>.04) g= kind<.45 ? vec3(.97,.96,.9) : (kind<.75 ? vec3(1.,.84,.15) : vec3(.9,.5,.72));
    return mix(g, vec3(.92,.94,.97)*(.92+.1*vn3(p*9.)), max(snowUp, uSnowCover*.7*step(.05,y)));
  }
  if(m==M_WOOD) return mix(uBark*(.75+.5*fbm3d(p*vec3(9.,2.,9.))), vec3(.92,.94,.97), snowUp);
  if(m==M_LEAF){
    float k=vn3(p*3.3), f=vn3(p*12.);
    vec3 c=mix(uLeafD, uLeafM, sst(.2,.6,k+f*.4));
    c=mix(c, uLeafL, sst(.6,.95,k*.7+f*.5));
    c=mix(c, uAccent, step(h31(floor(p*18.)), uAccentAmt*.5));
    return c;
  }
  if(m==M_VINE) return mix(vec3(.38,.3,.22), mix(uLeafD, uLeafM, .55)*(.8+.4*vn3(p*10.)), sst(.05,.5,uLeafAmt));
  if(m==M_ROCK) return mix(vec3(.48,.47,.45)*(.75+.4*fbm3d(p*5.)), vec3(.92,.94,.97), snowUp);
  if(m==M_BUSH){
    vec3 c=mix(uLeafD, uLeafM, .5+.4*vn3(p*10.))*.85;
    c=mix(c, vec3(.36,.29,.22), 1.-sst(.1,.6,uLeafAmt));
    if(h31(floor(p*18.))<.09*uFlowers*2.) c=vec3(.95,.5,.65);        // wild roses
    return mix(c, vec3(.92,.94,.97), snowUp);
  }
  if(m==M_REED){
    vec3 c=mix(vec3(.38,.52,.2), vec3(.66,.56,.36), clamp(1.-uLeafAmt+uLitter*.4,0.,1.));
    return mix(c, vec3(.62,.55,.3), sst(.2,1.2,y)*.3)*(.85+.25*vn3(p*20.));
  }
  if(m==M_CATTAIL) return vec3(.36,.22,.12);
  if(m==M_LILY) return vec3(.2,.44,.17)*(.8+.35*vn3(p*14.));
  if(m==M_LILYF) return vec3(.98,.86,.9);
  if(m==M_LUPINE){ float k=sst(.05,.2,y-bankH(p.xz)); return mix(vec3(.25,.45,.18), mix(vec3(.3,.42,.2), vec3(.55,.38,.85), uFlowers), k); }
  if(m==M_BOAT){
    vec3 q=boatLocal(p);
    bool ins=length((q-vec3(0.,.2,0.))/vec3(1.07,.27,.36))<1.03;
    vec3 c= q.y>.24 ? vec3(.93,.91,.86) : vec3(.16,.46,.52);
    if(ins || abs(q.y-.2)<.02) c=vec3(.56,.41,.26);
    if(ins) c=mix(c, vec3(.93,.95,.98), snowUp);
    return c*(.85+.2*vn3(p*vec3(30.,4.,30.)));
  }
  if(m==M_POST) return mix(vec3(.42,.33,.23)*(.8+.3*fbm3d(p*vec3(20.,4.,20.))), vec3(.92,.94,.97), snowUp);
  if(m==M_ROPE) return vec3(.72,.62,.44);
  if(m==M_BULB) return vec3(1.,.85,.55);
  return vec3(.5);
}

// ---------------------------------------------------------------- the swing and the ducks
float swingSDF(vec3 p){
  vec3 ez=cross(uSeatX,uSeatY);
  vec3 q=p-uSeatC; q=vec3(dot(q,uSeatX), dot(q,uSeatY), dot(q,ez));
  vec3 b=abs(q)-vec3(.3,.025,.1);
  float seat=length(max(b,0.))+min(max(b.x,max(b.y,b.z)),0.)-.008;
  vec3 ea=uSeatC+uSeatX*.27+uSeatY*.02, eb=uSeatC-uSeatX*.27+uSeatY*.02;
  float rope=min(sdTaper(p, uRopeA, uSeatC+uSeatX*(dot(uRopeA-uSeatC,uSeatX)>0. ? .27 : -.27)+uSeatY*.02, .018, .018),
                 sdTaper(p, uRopeB, uSeatC+uSeatX*(dot(uRopeB-uSeatC,uSeatX)>0. ? .27 : -.27)+uSeatY*.02, .018, .018));
  return min(seat, rope);
}
float swingMat(vec3 p){ vec3 ez=cross(uSeatX,uSeatY); vec3 q=p-uSeatC; return abs(dot(q,uSeatY))<.05 && abs(dot(q,uSeatX))<.32 ? M_SEAT : M_ROPE; }
float duckSDF(vec3 p, vec4 D){
  vec3 q=p-vec3(D.x,0.,D.y); float c=cos(D.z), s=sin(D.z); q=vec3(q.x*c-q.z*s, q.y, q.x*s+q.z*c);
  float body=length((q-vec3(0.,.05,0.))/vec3(.1,.065,.17))*.065-.065;
  float head=length(q-vec3(0.,.15,.12))-.05;
  float bill=length((q-vec3(0.,.14,.18))/vec3(.022,.011,.035))*.011-.011;
  return smin(smin(body,head,.03),bill,.01);
}
// the swing or a duck along a ray, up to tmax: (distance, material)
vec2 traceMoving(vec3 o, vec3 d, float tmax){
  vec2 best=vec2(tmax, M_NONE);
  vec3 c=(uRopeA+uRopeB)*.5; float rad=length(uSeatC-c)+.6;
  vec3 oc=o-c; float b=dot(oc,d), cc=dot(oc,oc)-rad*rad, disc=b*b-cc;
  if(disc>0.){
    float t=max(-b-sqrt(disc),0.), t1=min(-b+sqrt(disc), tmax);
    for(int i=0;i<48;i++){
      if(t>t1) break;
      float h=swingSDF(o+d*t);
      if(h<.002*(1.+t)){ best=vec2(t, swingMat(o+d*t)); break; }
      t+=h;
    }
  }
  for(int k=0;k<2;k++){
    vec4 D=uDuck[k]; if(D.w<.5) continue;
    vec3 dc=vec3(D.x,.08,D.y)-o; float tb=dot(dc,d);
    if(tb<0. || length(dc-d*tb)>.3) continue;
    float t=max(tb-.4,0.);
    for(int i=0;i<24;i++){
      float h=duckSDF(o+d*t, D);
      if(h<.002*(1.+t)){ if(t<best.x) best=vec2(t, M_DUCK+float(k)*.1); break; }
      t+=h; if(t>tb+.4) break;
    }
  }
  return best;
}
vec3 movingNormal(vec3 p, float m){
  const vec2 e=vec2(1.,-1.)*.002;
  if(m<M_DUCK) return normalize(e.xyy*swingSDF(p+e.xyy)+e.yyx*swingSDF(p+e.yyx)+e.yxy*swingSDF(p+e.yxy)+e.xxx*swingSDF(p+e.xxx));
  vec4 D=uDuck[m>M_DUCK+.05 ? 1 : 0];
  return normalize(e.xyy*duckSDF(p+e.xyy,D)+e.yyx*duckSDF(p+e.yyx,D)+e.yxy*duckSDF(p+e.yxy,D)+e.xxx*duckSDF(p+e.xxx,D));
}
vec3 movingColour(vec3 p, vec3 n, float m){
  vec3 a;
  if(m==M_SEAT) a=vec3(.5,.34,.2)*(.8+.3*vn3(p*vec3(30.,4.,4.)));
  else if(m==M_ROPE) a=vec3(.72,.62,.44);
  else {
    bool drake=m<M_DUCK+.05;
    vec4 D=uDuck[drake ? 0 : 1];
    bool head=p.y>.1, bill=length(p.xz-(vec2(D.x,D.y)+vec2(sin(D.z),cos(D.z))*.18))<.04 && p.y>.12;
    a= bill ? vec3(.9,.7,.2) : (head ? (drake ? vec3(.1,.36,.18) : vec3(.42,.32,.22)) : (drake ? vec3(.62,.6,.56) : vec3(.5,.4,.3)));
  }
  return a*(uKeyCol*max(dot(n,uKeyDir),0.)*.85 + skyLight(n)*.7 + vec3(.02));
}

// ---------------------------------------------------------------- main
void main(){
  W=uGrid.x; H=uGrid.y; R=W/H; PX=1./H;
  ivec2 px=ivec2(gl_FragCoord.xy);
  vec2 cf=vec2(floor(gl_FragCoord.x), H-1.-floor(gl_FragCoord.y)), q=(cf+.5)/H;
  float cm=uClouds*.7, grey=mix(.62,.07,uNight);
  gTop=mix(uSkyTop, vec3(grey*.82,grey*.86,grey*.92), cm);
  gHz=mix(uSkyHz, vec3(grey,grey*1.02,grey*1.05), cm*.85);
  gSunDir=normalize(uSunDir);
  gSunStr=uSunVis*(1.-uClouds*.85)*(1.-uGloom)*smoothstep(-1.,5.,uSunEl);
  vec3 d=camRay(cf, uGrid);
  float glow=0.;
  vec3 p, n, ind; float mat, depth, sh;
#ifdef NOGB
  vec2 h=marchView(uCam, d, 140);
  mat=h.y; depth=h.x; p=uCam+d*h.x;
  n= mat==M_WATER ? vec3(0.,1.,0.) : (mat==M_NONE ? vec3(0.) : calcNormal(p));
  sh=1.; ind=skyLight(n)*.6;
#else
  vec4 A=texelFetch(uGA,px,0), B=texelFetch(uGB,px,0), acc=texelFetch(uAcc,px,0);
  mat= A.w<.5 ? M_NONE : A.w; p=A.xyz; n=B.xyz; depth= mat==M_NONE ? 60. : B.w;
  sh=acc.a;
  ind=vec3(0.); float ws=0.;
  for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){
    ivec2 c=clamp(px+ivec2(i,j), ivec2(0), ivec2(int(uGrid.x)-1, int(uGrid.y)-1));
    vec4 Bq=texelFetch(uGB,c,0);
    if(Bq.w<0.) continue;
    float w=pow(max(dot(Bq.xyz,n),0.),12.)*exp(-abs(Bq.w-B.w)/(.04*B.w+.02))*exp(-float(i*i+j*j)*.18);
    ind+=texelFetch(uAcc,c,0).rgb*w; ws+=w;
  }
  ind= ws>0. ? ind/ws : acc.rgb;
#endif
  vec3 col;
  if(mat==M_NONE){ col=background(d, glow); }
  else if(mat==M_WATER){
    // ripples: the wind, rain, a fish now and then, the ducks' wakes
    vec2 w=p.xz;
    float far=sst(22.,3.,depth);
    vec2 g=vec2(fbm3(w*vec2(3.,1.5)+vec2(uT*.25,uT*.1)*(1.+uWind)), fbm3(w*vec2(3.,1.5)+vec2(9.,uT*.18)))-.5;
    g*=(.05*far+.005)*(1.+uWind*2.);
    if(uRain>.01){
      vec2 rc=floor(w*3.); vec2 rf=fract(w*3.)-.5;
      float ph=fract(uT*.7+h21(rc)*9.), rr=length(rf-(h22(rc)-.5)*.5);
      g+=normalize(rf+1e-4)*sin((rr-ph*.45)*60.)*exp(-pow((rr-ph*.45)/.05,2.))*(1.-ph)*.25*uRain*step(h21(rc+3.),.6);
    }
    float fa=uT-uFish.z;
    if(fa>0. && fa<5.){ vec2 fd=w-uFish.xy; float fr=length(fd)+1e-4, rr=fa*.35;
      g+=fd/fr*sin((fr-rr)*38.)*exp(-pow((fr-rr)/.18,2.))*.22*(1.-fa/5.); }
    for(int k=0;k<2;k++){
      vec4 D=uDuck[k]; if(D.w<.5) continue;
      vec2 dq=w-D.xy; float c=cos(D.z), s=sin(D.z);
      float lx=dq.x*c-dq.y*s, lz=dq.x*s+dq.y*c, bk=max(-lz,0.), arm=abs(lx)-bk*.38;
      g+=vec2(sign(lx),.3)*sin(arm*55.)*exp(-pow(arm/.05,2.))*exp(-bk*.7)*step(lz,.05)*.25;
    }
    vec3 nw=normalize(vec3(g.x,1.,g.y));
    vec3 rd=reflect(d,nw); rd.y=abs(rd.y)+.002; rd=normalize(rd);
    // the mirror: the swing and ducks, the tree and the bank (roughly, through the volume), or
    // the sky and the far view
    float rg; vec3 refl=background(rd, rg);
    vec2 mv=traceMoving(p, rd, 30.);
    vec2 vh=volMarch(p+vec3(0.,.02,0.), rd, 30., 48);
    if(mv.y!=M_NONE && mv.x<vh.x){ vec3 mp=p+rd*mv.x; refl=movingColour(mp, movingNormal(mp,mv.y), mv.y); }
    else if(vh.y!=M_NONE){
      vec3 qh=p+rd*vh.x, nq=volNormal(qh);
      refl=baseColour(vh.y)*(uKeyCol*max(dot(nq,uKeyDir),0.)*.8+skyLight(nq)*.7);
      if(vh.y==M_LEAF||vh.y==M_BUSH||vh.y==M_VINE) refl=uLeafM*(uKeyCol*max(dot(nq,uKeyDir),0.)*.7+skyLight(nq)*.6);
      if(vh.y==M_BULB && uLights>.01){ refl=vec3(1.,.8,.5)*1.2*uLights; rg+=uLights*.5; }
    }
    float cosv=clamp(-dot(d,nw),0.,1.), F=.02+.98*pow(1.-cosv,5.);
    float dep=clamp(-bankH(w),0.,3.);
    vec3 body=mix(uWater*.35+vec3(.02,.04,.03), uWater*.18, sst(0.,.6,dep))*(.35+.65*uAmb)*(1.-uNight*.7)+vec3(.025,.035,.07)*uNight;
    body=mix(body*.6, body, sh);
    col=body*(1.-F)+refl*(F*.75+.25);
    vec3 hv=normalize(uKeyDir-d);
    float spec=pow(max(dot(nw,hv),0.),900.)*sh*uKeyStr*(.3+.7*far);
    col+=uKeyCol*spec*2.5; glow+=clamp(spec*3.,0.,1.)+rg*.4;
  }
  else {
    vec3 al=albedo(mat,p,n);
    vec3 L=uKeyCol*max(dot(n,uKeyDir),0.)*sh + ind*2.4;
    L+=vec3(.1,.115,.18)*uNight*(1.-uClouds*.3)*(.6+.4*n.y);        // moonlit night air
    // leaves glow where the light shines through them from behind
    if(mat==M_LEAF||mat==M_BUSH) L+=uKeyCol*vec3(.5,.8,.25)*pow(max(dot(d,uKeyDir),0.),3.)*sh*.4;
    if(mat==M_VINE) L+=uKeyCol*vec3(.5,.8,.25)*pow(max(dot(d,uKeyDir),0.),3.)*sh*.15;
    // the fairy lights' warm glow on the limb and the leaves round it
    if(uLights>.01){ vec3 lc=vec3(clamp(p.x,-1.8,3.6), 4.85, 7.); float dl=length((p-lc)*vec3(.6,1.,1.)); L+=vec3(1.,.72,.42)*uLights*.5/(dl*dl+1.2); }
    col=al*L;
    if(mat==M_BULB && uLights>.01){
      float bi=floor((p.x+1.8)/.26+.5);
      float bl=(.65+.35*sin(uT*1.3+bi*1.9))*(1.+.4*uBeat); int k=int(mod(bi,4.));
      vec3 bc= k==0?vec3(1.,.78,.45): k==1?vec3(1.,.62,.36): k==2?vec3(1.,.9,.72):vec3(1.,.62,.56);
      col=mix(col, bc*1.4, uLights*bl); glow+=uLights*bl;
    }
  }
  // the swing and the ducks, in front of whatever's behind them
  vec2 mv=traceMoving(uCam, d, mat==M_NONE ? 60. : depth);
  if(mv.y!=M_NONE){ vec3 mp=uCam+d*mv.x; col=movingColour(mp, movingNormal(mp,mv.y), mv.y); depth=mv.x; }
  // sun rays through the leaves, with dust glinting in them
  if(uKeyStr>.05 && uRays>.01){
    float tm=min(depth,16.), accR=0., vmax=0.;
    for(int k=0;k<8;k++){
      float ts=tm*(float(k)+h21(cf+float(k)*3.1+fract(uT)))/8.;
      vec3 qq=uCam+d*ts;
      float dens=sst(-3.,-1.,qq.x)*sst(7.,5.5,qq.x)*sst(7.5,5.5,qq.y)*sst(1.,2.2,qq.y)*sst(3.,5.,qq.z)*sst(11.,9.,qq.z);
      if(dens<.02) continue;
      float v=volShadow(qq, uKeyDir, 30., 14);
      accR+=v*dens; vmax=max(vmax, v*dens);
    }
    accR*=tm/8.;
    float phase=.35+.65*pow(max(dot(d,uKeyDir),0.),2.);
    col+=uKeyCol*accR*phase*.018*uRays;
    if(h21(cf+floor(uT*.4)*7.3)<.012 && vmax>.6 && mat!=M_NONE && depth<14.){ col+=uKeyCol*.3*uRays; glow+=.4*uRays; }
  }
  // haze with distance
  if(mat!=M_NONE) col=mix(col, gHz*(.4+.6*uAmb), (1.-exp(-depth*.012))*(.5+uFog*.6));
  // birds over the sky
  if(mat==M_NONE){ for(int b=0;b<6;b++){ if(b>=uBirdN) break; vec3 bd=uBirds[b]; vec2 rel=floor((cf-floor(bd.xy))/uPS+.5); float ax=abs(rel.x);
    if(ax<=2.){ bool up=sin(uT*9.+bd.z)>0.; float ye= ax<.5?0.: (up? -1. : (ax>1.5?1.:0.)); if(rel.y==ye) col=mix(col, vec3(.07,.08,.09), .8); } } }
  // falling things
  float hid; vec2 pc=cf/uPS;
  if(uSnow>.01){
    float s1=pLayer(pc,10.,vec2(1.+uWind*6.,5.),uSnow*.5,1.,.45,hid);
    float s2=pLayer(pc,16.,vec2(uWind*9.,9.),uSnow*.4,2.,.75,hid);
    float s3=pLayer(pc,26.,vec2(uWind*13.,15.),uSnow*.3,3.,1.15,hid);
    col=mix(col, vec3(.95,.97,1.), clamp(s1*.6+s2*.8+s3*.9,0.,1.));
  }
  if(uLeaves>.01){
    float l1=pLayer(pc,22.,vec2(3.+uWind*12.,6.),uLeaves*.22,4.,.7,hid);
    if(l1>0.){ vec3 lc=mix(uLeafM,uLeafL,h11(hid*91.))*(.8+.25*sin(uT*7.+hid*50.)); if(h11(hid*13.)<.3) lc=uAccent*.9; col=mix(col,lc,l1); }
  }
  if(uPetals>.01){
    float p1=pLayer(pc,20.,vec2(2.+uWind*10.,4.),uPetals*.25,6.,.6,hid);
    if(p1>0.) col=mix(col, mix(vec3(1.,.78,.86),vec3(1.,.95,.96),h11(hid*7.))*(.7+.35*sin(uT*5.+hid*40.)), p1);
  }
  if(uRain>.01){
    float r1=rLayer(pc,6.,vec2(4.+uWind*30.,90.),uRain*.5,7.,4.);
    float r2=rLayer(pc,9.,vec2(5.+uWind*40.,130.),uRain*.45,8.,6.);
    col=mix(col, vec3(.74,.8,.9)*(.4+.6*uAmb), clamp(r1*.3+r2*.45,0.,.6));
  }
  // fireflies over the bank and the water on summer nights
  if(uFireflies>.01 && depth<25. && mat!=M_NONE){
    vec2 g2=cf/uPS/16.; vec2 id=floor(g2); float hh=h21(id+77.);
    if(hh<uFireflies*.35){ vec2 pos=.5+.3*vec2(sin(uT*.6+hh*40.),cos(uT*.45+hh*23.));
      float pulse=pow(max(0.,sin(uT*1.4+hh*60.)),4.); float core=smoothstep(1.1,.2,length((fract(g2)-pos)*16.))*pulse;
      col+=vec3(.85,1.,.45)*core*1.4; glow+=core; }
  }
  // lightning
  col+=vec3(.55,.6,.75)*uFlash*(mat==M_NONE||mat==M_WATER ? .8 : .4);
  if(uBoltA>.01 && mat==M_NONE){ float md=1e3; for(int k=0;k<9;k++){ float t; md=min(md, sdSeg(cf,uBolt[k],uBolt[k+1],t)); }
    float core=smoothstep(1.3,.2,md/uPS); col+=vec3(.85,.9,1.)*core*uBoltA*1.6; glow+=core*uBoltA; }
  // grade
  col*=mix(vec3(1.), uTint, .5)*(1.-uGloom*.3);
  float Lm=luma(col); col=mix(col, vec3(Lm), uGloom*.35+uFog*.1);
  col=col/(1.+max(col-.7,0.)*1.6);
  col*=1.06; vec3 kn=step(vec3(.82),col); col=mix(col, .82+(col-.82)/(1.+(col-.82)*2.5), kn);
  o=vec4(clamp(col,0.,1.), clamp(glow,0.,1.));
}
`;
