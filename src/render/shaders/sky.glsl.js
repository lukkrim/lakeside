// The sky every outdoor view shares: gradient, sun glow and disc, the moon in its real phase,
// stars, and drifting clouds. q.y runs from the top of the sky (0) to the horizon (HZ).
export default /* glsl */ `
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
`;
