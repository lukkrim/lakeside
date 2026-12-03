// The lakeside's far scenery: mountains, the far forest bank, and background() which puts
// them in front of the shared sky.
export default /* glsl */ `
// ---------------------------------------------------------------- far scenery
// (the sky itself is in render/shaders/sky.glsl.js)
float mtnFarH(float p){ float g1=exp(-pow(p-R*.36,2.)/(2.*.16*.16)); float g2=exp(-pow(p-R*.72,2.)/(2.*.12*.12));
  return .35 - .15*g1 - .09*g2 - .05*(fbm3(vec2(p*3.,1.3))-.5)*2.; }
float mtnMidH(float p){ return .385 - .045*fbm3(vec2(p*2.5+5.,2.1)) - .015*vn(vec2(p*14.,3.)); }
float forestH(float p){ float s=.026; float k=floor(p/s), f=fract(p/s); float hh=h11(k*1.7+3.);
  float bump=sqrt(max(0.,1.-pow(2.*f-1.,2.)))*(.006+.016*hh);
  return .435 - .04*fbm3(vec2(p*3.5+2.,4.4)) - bump*1.3; }

vec3 farMtn(vec2 q, float top){
  float rel=(q.y-top)/(HZ-top); float tex=fbm3(q*vec2(9.,7.));
  float ridge=fbm3(vec2(q.x*16.+q.y*9., q.y*4.));
  vec3 c=vec3(.22,.28,.37)*(.66+.55*tex-rel*.2+(ridge-.5)*.9);
  float snowLine=uMtnSnow*.45+.1*(tex-.5);
  if(HZ-top>.14 && rel<snowLine) c=mix(c, vec3(.92,.94,.98)*(.8+.3*tex), .9*min(1.,uMtnSnow*1.5));
  return mix(c, gHz, .28+rel*.3);
}
vec3 midMtn(vec2 q){
  float tex=fbm3(q*vec2(20.,30.));
  vec3 c=mix(uForestD*1.2, vec3(.17,.23,.25), .5)*(.65+.6*tex);
  c=mix(c, vec3(.9,.92,.96), uSnowCover*.6*step(.55, vn(q*80.)));
  return mix(c, gHz, .4);
}
vec3 forest(vec2 q, float top){
  float v=q.y, p=q.x;
  vec3 w1=worley(vec2(p*46., v*40.)), w2=worley(vec2(p*20., v*18.)+31.);
  float crown=1.-smoothstep(.15,.95,w1.x);
  float lit=.36+.75*crown+.5*w1.y+.25*(1.-w2.x)+.3*w2.y;
  float fine=vn(q*H*.9);
  lit*=.75+.4*fine;
  vec3 c=mix(uForestD, uForestL, clamp(lit,0.,1.))*max(lit,1.);
  float acc=step(w2.z, uForestAccAmt);
  vec3 bare=vec3(.34,.30,.28)*(.55+.7*vn(q*H*vec2(1.6,.45)))*(.6+.5*crown);
  c=mix(c, bare, uBareForest*(1.-acc));
  c=mix(c, uForestAcc*(.45+.65*clamp(lit,0.,1.2)), acc*.85);
  c=mix(c, vec3(.92,.94,.97), uSnowCover*.75*step(.45, crown*fine+w1.y));
  c*=mix(1., .62, smoothstep(HZ-.06, HZ-.004, v));
  float tc=floor(p*H/2.);
  if(h11(tc*3.1)>.975 && v>HZ-.055) c=mix(c, vec3(.74,.73,.67)*(.55+.45*fine), .7);
  float edge=HZ-v;
  if(edge<.013){ float bn=vn(vec2(p*H*.5, v*H*.7)); c=mix(c, uForestL*(.7+.5*bn)*(1.-uBareForest*.5), smoothstep(.013,.004,edge)*.7); }
  if(edge<.0035) c=mix(c, vec3(.15,.12,.09), .7);
  if(v-top<.005) c*=1.18;
  return mix(c, gHz, .12);
}
vec3 background(vec2 q){
  q.y=min(q.y, HZ-.0005);
  float fh=forestH(q.x); if(q.y>=fh) return forest(q, fh);
  float mm=mtnMidH(q.x); if(q.y>=mm) return midMtn(q);
  float mf=mtnFarH(q.x); if(q.y>=mf) return farMtn(q, mf);
  return sky(q);
}
`;
