// Near grassy bank around the tree roots.
export default /* glsl */ `
// ---------------------------------------------------------------- near shore
float bankX(float v){ return uTx - .07 - max(0., v-.70)*.9 + .01*sin(v*47.); }
bool isBank(vec2 q){ return q.y>.64 && q.x>bankX(q.y); }
vec3 bank(vec2 q, ivec2 c){
  float v=q.y, p=q.x, cx=float(c.x), cy=float(c.y);
  float gv=clamp((v-.64)/.36,0.,1.);
  float sway=sin(uT*1.25+cx*.06+cy*.02)*(.35+uWind*2.4)*(.3+gv);
  float bn=vn(vec2((cx+sway)*.62, cy*.14));
  float pn=fbm3(q*vec2(14.,22.));
  vec3 col=mix(uGrassD, uGrassL, clamp(bn*.8+pn*.7-.28,0.,1.));
  float h=h21(vec2(cx,cy)+913.);
  if(h>1.-.025*uFlowers){ float k=h21(vec2(cx+5.,cy)); col= k<.25?vec3(1.,.98,.9): k<.5?vec3(1.,.84,.3): k<.75?vec3(1.,.6,.76):vec3(.76,.66,1.); }
  else if(h<.09*uLitter){ float k=h21(vec2(cx,cy+5.)); col=mix(uLeafM,uLeafL,k)*(.7+.4*k); }
  if(uSnowCover>.01){ float sn=pn*.6+vn(vec2(cx*.18,cy*.3))*.4; float lo=1.-uSnowCover*1.05; col=mix(col, vec3(.9,.93,.98)*(.85+.2*sn), smoothstep(lo,lo+.15,sn)); }
  float ed=p-bankX(v);
  if(ed<.028){ float rk=vn(q*H*.33); vec3 rc= rk>.55 ? vec3(.44,.42,.39)*(.6+.6*vn(q*H*1.1)) : vec3(.19,.14,.10)*(.8+.4*rk);
    col=mix(col, rc, smoothstep(.028,.006,ed)*.88); }
  if(v<.68) col*=mix(.55,1.,smoothstep(.64,.68,v));
  float ao=smoothstep(.22,0.,length((q-vec2(uTx,.88))*vec2(1.,2.4)));
  col*=1.-ao*.3;
  col*=1.-min(.8, canopyShade(q)*.5+trunkShadow(q)*.7)*gSunStr;
  return col;
}
`;
