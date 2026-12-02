// God rays and procedural particle layers (snow, leaves, petals, rain).
export default /* glsl */ `
// ---------------------------------------------------------------- light + particles
float rays(vec2 q){
  float amt=uRays*(1.+uFog*.6); if(amt<.02) return 0.;
  vec2 d=q-uSunPos; if(d.y<0.) return 0.;
  float a=atan(d.x,d.y);
  float r1=n1(a*15.+uT*.05), r2=n1(a*5.5-uT*.035+40.);
  float dist=length(d);
  return (r1*r1*r1*.95+r2*r2*.4)*exp(-dist*1.7)*smoothstep(0.,.1,dist)*amt;
}
float pLayer(vec2 cc, float s, vec2 vel, float dens, float seed, float rad, out float hid){
  vec2 g=(cc-vel*uT)/s; vec2 id=floor(g), f=fract(g);
  float h=h21(id+seed); hid=h; if(h>dens) return 0.;
  vec2 pos=.2+.6*h22(id+seed*1.3); pos.x+=sin(uT*1.3+h*40.)*.1;
  return smoothstep(rad+.6, rad-.2, length((f-pos)*s));
}
float rLayer(vec2 cc, float s, vec2 vel, float dens, float seed, float len){
  vec2 g=(cc-vel*uT)/s; vec2 id=floor(g), f=fract(g);
  float h=h21(id+seed); if(h>dens) return 0.;
  vec2 pos=.15+.7*h22(id+seed*1.3); vec2 d=(f-pos)*s;
  vec2 dirv=normalize(vel); float al=dot(d,dirv); float ac=abs(d.x*dirv.y-d.y*dirv.x);
  return smoothstep(.75,.2,ac)*smoothstep(-len,-len*.6,al)*smoothstep(.6,0.,al)*(1.+al/len);
}
`;
