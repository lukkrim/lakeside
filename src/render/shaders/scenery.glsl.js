// Far scenery: sky, clouds, sun, moon, stars, mountains and the far forest bank.
export default /* glsl */ `
// ---------------------------------------------------------------- far scenery
float mtnFarH(float p){ float g1=exp(-pow(p-R*.36,2.)/(2.*.16*.16)); float g2=exp(-pow(p-R*.72,2.)/(2.*.12*.12));
  return .35 - .15*g1 - .09*g2 - .05*(fbm3(vec2(p*3.,1.3))-.5)*2.; }
float mtnMidH(float p){ return .385 - .045*fbm3(vec2(p*2.5+5.,2.1)) - .015*vn(vec2(p*14.,3.)); }
float forestH(float p){ float s=.026; float k=floor(p/s), f=fract(p/s); float hh=h11(k*1.7+3.);
  float bump=sqrt(max(0.,1.-pow(2.*f-1.,2.)))*(.006+.016*hh);
  return .435 - .04*fbm3(vec2(p*3.5+2.,4.4)) - bump*1.3; }

vec3 sky(vec2 q){
  float g=clamp(q.y/HZ,0.,1.);
  vec3 c=mix(gTop,gHz,pow(g,1.3));
  vec2 ds=q-uSunPos; float d2=dot(ds,ds); float sv=uSunVis*(1.-uClouds*.8);
  c+=uSun*sv*(exp(-d2*14.)*.45+exp(-d2*220.)*.9);
  // the sun's disc, visible when it is low enough to sit in the open sky
  c=mix(c, uSun*2.4, smoothstep(.022,.018,sqrt(d2))*sv*smoothstep(-1.,1.5,uSunEl));
  // the moon, lit according to its real phase (the dark part keeps a faint earthshine)
  float mv=uNight*(1.-uClouds*.8)*uMoonUp;
  if(mv>.01){
    vec2 dm=q-uMoonPos; float md=length(dm); const float MR=.028;
    float lit=.5-.5*cos(6.2832*uMoonPhase);                       // illuminated fraction
    if(md<MR+.004){
      vec2 u=dm/MR; float xt=cos(6.2832*uMoonPhase)*sqrt(max(0.,1.-u.y*u.y));
      float side= uMoonPhase<.5 ? smoothstep(xt-.12,xt+.12,u.x) : 1.-smoothstep(-xt-.12,-xt+.12,u.x);
      float cr=.82+.18*vn(dm*260.);
      c=mix(c, vec3(2.3,2.25,2.1)*cr*mix(.06,1.,side), smoothstep(MR,MR-.003,md)*mv);
    }
    c+=vec3(.7,.78,.95)*exp(-md*md*90.)*.35*mv*(.2+.8*lit);
  }
  float stv=uNight*(1.-uClouds)*(1.-uFog*.8);
  if(stv>.01){ vec2 sc=floor(q*H); float h=h21(sc+7.); if(h>.992){ float tw=.55+.45*sin(uT*(1.5+h*3.)+h*1000.); c+=vec3(1.,1.,1.1)*stv*tw*(h-.992)*220.*(1.-g*.6); } }
  if(uClouds>.02){
    float cn=fbm(vec2(q.x*2.4-uT*.006*(.4+uWind*2.), q.y*7.));
    float lo=.64-uClouds*.46; float cov=smoothstep(lo,lo+.22,cn)*(1.-g*.35);
    float lit=fbm3(vec2(q.x*2.4-uT*.006*(.4+uWind*2.)+.03, q.y*7.-.25));
    float shade=.7+.45*(1.-g)+(cn-lit)*1.2;
    vec3 cc=mix(mix(gHz,vec3(1.),.55)*(1.-uGloom*.45), gHz*1.3, uNight);
    c=mix(c, cc*shade, cov*.95);
  }
  return c;
}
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
