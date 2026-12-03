// Lake: waves, reflections, glints, ripples, swing reflection.
export default /* glsl */ `
// ---------------------------------------------------------------- lake
vec2 gWave;
float ripple(vec2 cc, float rate, float cs, float maxR, float spd){
  vec2 cell=vec2(cs, cs*.5); vec2 g=cc/cell; float acc=0.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 id=floor(g)+vec2(float(i),float(j)); float h=h21(id+.7);
    float ph=uT*spd+h*7.; float cyc=floor(ph); float life=fract(ph);
    if(h21(id+cyc*vec2(17.,31.))>rate) continue;
    vec2 ctr=(id+.15+.7*h22(id+cyc*3.1))*cell; vec2 d=cc-ctr; d.y*=2.8;
    acc+=(1.-smoothstep(0.,.9,abs(length(d)-life*maxR)))*(1.-life);
  }
  return acc;
}
vec3 lake(vec2 q, ivec2 c, inout float glow){
  float p=q.x, v=q.y;
  float z=(v-HZ)/(1.-HZ); float D=1./(z+.06); float X=(p-R*.5)*D;
  float spd=.4+uWind*1.2;
  float w1=fbm3(vec2(X*.9-uT*.1*spd, D*2.2+uT*.25));
  float w2=vn(vec2(X*3.2-uT*.3*spd, D*9.+uT*.9));
  float amp=.35+uWind*.9+uRain*.4;
  float dy=((w1-.5)*.05+(w2-.5)*.02)*(z+.08)*amp;
  float dx=(w2-.5)*.025*z*amp;
  gWave=vec2(dx,dy);
  // ripples stretch reflections a little (x1.8), like real water with a light breeze; more than
  // that turns blossom trees into tall grey columns
  vec3 refl=background(vec2(p+dx, HZ-(v-HZ)*.55+dy));
  float murk=fbm3(vec2(X*.4+uT*.02, D*.8));
  vec3 deep=uWater*(.65+.7*murk)*mix(1.05,.7,z)*(.4+.6*luma(gHz));
  float fres=mix(.88,.35,pow(z,.8))*(1.-uRain*.25);
  vec3 col=mix(deep, refl*.78, fres);
  col*=1.-.55*exp(-(v-HZ)*(v-HZ)*9000.); // dark band under the far bank
  float fl=vn(vec2(X*.55-uT*.12*spd, D*16.+w1*3.));
  col+=gHz*smoothstep(.74,.95,fl)*(.08+.35*z)*(1.-uGloom*.6)*.3;
  col+=mix(gHz,vec3(1.),.2)*smoothstep(.56,.86,w2)*(.05+.45*z)*.32*(1.-uGloom*.5);
  col*=.82+.36*w1;
  // sun / moon glints
  float dsp=p-uSunPos.x, dmp=p-uMoonPos.x;
  float low=smoothstep(20.,2.,uSunEl)*smoothstep(-2.,1.,uSunEl);   // golden path at sunrise/sunset
  float moonLit=.5-.5*cos(6.2832*uMoonPhase);
  float prob=uSunVis*(1.-uClouds*.85)*(1.-uGloom)*(.0002+(.022+.06*low)*exp(-dsp*dsp*(6.+40.*low)))*uSparkle*(1.25-z)
           + uNight*uMoonUp*moonLit*(1.-uClouds)*.035*exp(-dmp*dmp*40.);
  vec2 cf=vec2(c);
  float tt=uT*3.2+h21(cf+71.)*37.; float kk=floor(tt);
  if(h21(cf+kk*vec2(13.17,7.31))<prob){ float s=sin(fract(tt)*3.14159)*(.7+.9*h21(cf+3.));
    col+=mix(mix(uSun,vec3(1.),.5), vec3(.8,.88,1.), uNight)*s; glow+=s*.55; }
  // ripples: rain drops + the odd fish
  float rp=0.;
  if(uRain>.01) rp+=ripple(cf/uPS, uRain*.75, 7., 2.6+z*2., .9);
  rp+=ripple(cf/uPS, .05*(1.-uRain), 46., 7.+z*6., .22)*.8;
  col+=mix(gHz,vec3(1.),.4)*rp*.22;
  // swing reflection
  if(v>uVw-.02){
    vec4 sr=swing(vec2(p+dx*.6, 2.*uVw-v+dy*.5));
    col=mix(col, sr.rgb*.42*(.5+.5*luma(gHz)), sr.a*.7);
  }
  // shade from the crown near us, the trunk and the seat; they move with the sun
  col*=1.-min(.75, canopyShade(q)*smoothstep(.2,.85,z)*.4+trunkShadow(q)*.45+seatShadow(q)*.4)*gSunStr;
  return col;
}
`;
