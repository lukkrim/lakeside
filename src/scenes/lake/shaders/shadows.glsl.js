// Shadows that follow the sun. All return 0..1 (how shaded); callers scale by gSunStr so they
// fade out at night, under clouds and while the sun is below the horizon.
//   canopyShade - the crown's shade on the water and bank near the viewer, with sun-flecks
//   trunkShadow - the trunk's shadow across the ground: swings around and lengthens as the sun lowers
//   seatShadow  - the swing seat's shadow on the water, moving with the swing
export default /* glsl */ `
// ---------------------------------------------------------------- moving shadows
// How far shadows slide sideways: none with the sun overhead, a lot when it is low.
float sunSlope(){ return -gSunDir.x/max(-gSunDir.y,.25); }

float canopyShade(vec2 q){
  float px=q.x-sunSlope()*.22;                       // the crown column the light passed through
  int x=int(px*H); if(x<0||x>=int(W)) return 0.;
  float acc=0.;
  for(int k=0;k<3;k++){ int y=int((.06+.08*float(k))*H); acc=max(acc, texelFetch(uCell, ivec2(x,y), 0).b); }
  float fleck=vn(vec2(q.x*55.+uT*.25*(.3+uWind), q.y*85.-uT*.1));   // drifting sun-flecks
  return smoothstep(.35,.95,acc)*(fleck>.64?.25:1.)*(.25+.75*uFoliage);
}

float trunkShadow(vec2 q){
  vec2 base=vec2(uTx,.88);
  vec2 dir=normalize(vec2(-gSunDir.x,.28));         // away from the sun, slightly toward the viewer
  float len=clamp(.06/max(-gSunDir.y,.07),.08,.75); // short at noon, long at golden hour
  float t; float d=sdSeg(q, base, base+dir*len, t);
  float w=mix(.04,.014,t);                           // narrows with distance
  return smoothstep(w,w*.3,d)*(1.-t*.55);
}

float seatShadow(vec2 q){
  float th=uSw.w; vec2 dn=vec2(sin(th),cos(th));
  vec2 c=uSw.xy+dn*uSw.z;                            // seat centre (moves with the swing)
  float shift=sunSlope()*(uVw-c.y)*.8;               // taller drop + lower sun = further shadow
  vec2 o=q-vec2(c.x+shift, uVw+.012);
  return smoothstep(1.,.55,length(o/vec2(uSeat.x*1.15,.011)));
}
`;
