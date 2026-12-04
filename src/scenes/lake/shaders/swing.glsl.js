// Rope swing: ropes, plank, knots. Also reused for its reflection in the water.
export default /* glsl */ `
// ---------------------------------------------------------------- swing
vec4 swing(vec2 q){
  float th=uSw.w; vec2 dir=vec2(cos(th),-sin(th)), dn=vec2(sin(th),cos(th));
  vec2 c=uSw.xy+dn*uSw.z; vec2 e1=c-dir*uSeat.x, e2=c+dir*uSeat.x;
  // skip cells far from the swing: the box around the anchors, both ends of the seat and the
  // knots that hang under them (wherever the swing is in its arc)
  vec2 k1=e1+dn*.06, k2=e2+dn*.06;
  vec2 lo=min(min(uAt.xy,uAt.zw),min(min(e1,e2),min(k1,k2)))-.03, hi=max(max(uAt.xy,uAt.zw),max(max(e1,e2),max(k1,k2)))+.03;
  if(q.x<lo.x||q.x>hi.x||q.y<lo.y||q.y>hi.y) return vec4(0.);
  vec4 res=vec4(0.);
  float rr=max(.0042,PX*.8), aa=PX*.6;
  for(int k=0;k<2;k++){
    vec2 a=k==0?uAt.xy:uAt.zw; vec2 e=k==0?e1:e2; float t; float d=sdSeg(q,a,e,t);
    if(d<rr+aa){
      float side=q.x-mix(a.x,e.x,t); float along=t*length(e-a)*H;
      float tw=fract(along*.42+side/rr*.5);
      vec3 rc=vec3(.82,.73,.55)*(.7+.4*step(.45,tw))*(.72+.4*clamp(-side/rr*.5+.5,0.,1.));
      rc=mix(rc, vec3(.93,.95,.98), uSnowCover*.25);
      float al=smoothstep(rr+aa,rr-aa,d); res=vec4(mix(res.rgb,rc,al),max(res.a,al));
    }
  }
  vec2 l=vec2(dot(q-c,dir),dot(q-c,dn));
  float thick=max(.011,PX*2.2), topH=max(.007,PX*1.6), hw=uSeat.x+uSeat.y;
  if(abs(l.x)<hw+aa && l.y>-topH-aa && l.y<thick+aa){
    vec3 wc;
    if(l.y>=0.){ float gr=vn(vec2(l.x*H*.35,l.y*H*3.)); wc=vec3(.40,.29,.19)*(.72+.42*gr)*(1.-.35*l.y/thick); }
    else { float gr=vn(vec2(l.x*H*.18,l.y*H*4.+3.)); wc=vec3(.64,.53,.40)*(.76+.36*gr)*(.85+.3*uSunVis); wc=mix(wc,vec3(.93,.95,.98),uSnowCover*.9); }
    if(abs(l.y)<PX*.6) wc*=1.22;
    float al=smoothstep(hw+aa,hw-aa,abs(l.x))*smoothstep(-topH-aa,-topH+aa,l.y)*smoothstep(thick+aa,thick-aa,l.y);
    res=vec4(mix(res.rgb,wc,al),max(res.a,al));
  }
  for(int k=0;k<2;k++){
    vec2 e=k==0?e1:e2; vec2 kc=e+dn*(thick+.004); float t;
    float dt=sdSeg(q,kc,kc+dn*.035+dir*(k==0?-.005:.005),t);
    float al=max(smoothstep(.0065+aa,.0065-aa,length(q-kc)), smoothstep(rr*.8+aa,rr*.8-aa,dt));
    if(al>0.){ vec3 kn=vec3(.76,.67,.49)*(.75+.35*vn(q*H*1.3)); res=vec4(mix(res.rgb,kn,al),max(res.a,al)); }
  }
  return res;
}
`;
