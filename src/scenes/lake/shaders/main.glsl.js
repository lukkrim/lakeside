// Scene pass entry point: composes every layer, grades, adds emissive lights.
export default /* glsl */ `
void main(){
  W=uGrid.x; H=uGrid.y; R=W/H; PX=1./H;
  ivec2 c=ivec2(int(gl_FragCoord.x), int(H)-1-int(gl_FragCoord.y));
  vec2 cf=vec2(c), q=(cf+.5)/H;
  float cm=uClouds*.7, grey=mix(.62,.07,uNight);
  gTop=mix(uSkyTop, vec3(grey*.82,grey*.86,grey*.92), cm);
  gHz=mix(uSkyHz, vec3(grey,grey*1.02,grey*1.05), cm*.85);
  gSunDir=normalize(uSunDir);
  gSunStr=uSunVis*(1.-uClouds*.85)*(1.-uGloom)*smoothstep(-1.,5.,uSunEl);

  vec3 col; float glow=0., fogD;
  bool water=false;
  if(q.y<HZ){ col=background(q); fogD= q.y<forestH(q.x) ? 1. : .8; }
  else if(isBank(q)){ col=bank(q,c); fogD=.25; }
  else { col=lake(q,c,glow); water=true; fogD=.65-(q.y-HZ)*.6; }

  // birds
  if(q.y<HZ){ for(int b=0;b<6;b++){ if(b>=uBirdN) break; vec3 bd=uBirds[b]; vec2 rel=floor((cf-floor(bd.xy))/uPS+.5); float ax=abs(rel.x);
    if(ax<=2.){ bool up=sin(uT*9.+bd.z)>0.; float ye= ax<.5?0.: (up? -1. : (ax>1.5?1.:0.)); if(rel.y==ye) col=mix(col, vec3(.07,.08,.09), .8); } } }

  // mist hugging the far shore + fog
  float band=exp(-pow((q.y-HZ)/.03,2.));
  vec3 fogC=mix(gHz, vec3(1.), .22)*(1.-uNight*.4);
  float fogN=.6+.5*vn(vec2(cf.x/uPS*.05+uT*.12, cf.y/uPS*.16));
  col=mix(col, fogC, clamp(uFog*fogD*fogN+band*(.1+uFog*.35),0.,.93));

  // god rays
  gRay=rays(q); col+=uSun*gRay*.5;

  // tree, vines, swing
  vec4 nl=nearLayer(c,q); col=mix(col, nl.rgb, nl.a);
  col=mix(col, fogC, uFog*.12*nl.a);

  // falling things (pc = cell position in screen-relative units)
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
    float l2=pLayer(pc,38.,vec2(4.+uWind*16.,9.),uLeaves*.14,5.,1.2,hid);
    if(l2>0.){ vec3 lc=mix(uLeafM,uLeafL,h11(hid*91.))*(.8+.25*sin(uT*6.+hid*50.)); col=mix(col,lc,l2); }
  }
  if(uPetals>.01){
    float p1=pLayer(pc,20.,vec2(2.+uWind*10.,4.),uPetals*.25,6.,.6,hid);
    if(p1>0.) col=mix(col, mix(vec3(1.,.78,.86),vec3(1.,.95,.96),h11(hid*7.))*(.7+.35*sin(uT*5.+hid*40.)), p1);
  }
  if(uRain>.01){
    float r1=rLayer(pc,6.,vec2(4.+uWind*30.,90.),uRain*.5,7.,4.);
    float r2=rLayer(pc,9.,vec2(5.+uWind*40.,130.),uRain*.45,8.,6.);
    col=mix(col, vec3(.74,.8,.9), clamp(r1*.35+r2*.5,0.,.7));
  }
  if(gRay>.05){ float dm=pLayer(pc,18.,vec2(1.,-.6),.1,9.,.3,hid); col+=uSun*dm*gRay*1.6; }

  // grade
  col*=uAmb*(1.-uGloom*.35)*uTint;
  float L=luma(col); col=mix(col, vec3(L), uGloom*.45+uFog*.12);
  col=col*.95+.012;
  col+=vec3(.55,.6,.75)*uFlash*(.5+.5*(1.-q.y));

  // emissives
  vec4 b2=texelFetch(uCell2,c,0);
  if(uLights>.01){
    if(b2.r>0.){ float id=b2.r; float bl=(.65+.35*sin(uT*1.3+id*1.9))*(1.+.4*uBeat); int m=int(mod(id,4.));
      vec3 bc= m==0?vec3(1.,.78,.45): m==1?vec3(1.,.62,.36): m==2?vec3(1.,.9,.72):vec3(1.,.62,.56);
      col=mix(col, bc*1.3, uLights*bl); glow+=uLights*bl; }
    col+=vec3(1.,.72,.42)*b2.g*uLights*.22*(1.+.3*uBeat);
  }
  if(uFireflies>.01 && q.y>.42){
    vec2 g=cf/uPS/16.; vec2 id=floor(g); float h=h21(id+77.);
    if(h<uFireflies*.35){ vec2 pos=.5+.3*vec2(sin(uT*.6+h*40.),cos(uT*.45+h*23.));
      float pulse=pow(max(0.,sin(uT*1.4+h*60.)),4.); float core=smoothstep(1.1,.2,length((fract(g)-pos)*16.))*pulse;
      col+=vec3(.85,1.,.45)*core*1.4; glow+=core; }
  }
  if(uBoltA>.01){ float md=1e3; for(int k=0;k<9;k++){ float t; md=min(md, sdSeg(cf,uBolt[k],uBolt[k+1],t)); }
    float core=smoothstep(1.3,.2,md/uPS); col+=vec3(.85,.9,1.)*core*uBoltA*1.6; glow+=core*uBoltA; }

  col*=1.18; vec3 kn=step(vec3(.82),col); col=mix(col, .82+(col-.82)/(1.+(col-.82)*2.5), kn);
  o=vec4(clamp(col,0.,1.), clamp(glow,0.,1.));
}
`;
