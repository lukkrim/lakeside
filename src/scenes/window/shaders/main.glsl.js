// The rainy-window scene: a cosy desk in front of a big window over a city.
//
//   outside   sky (shared with the lake), three layers of buildings whose windows light up as
//             it gets dark, a street tree that follows the seasons, rain / snow / leaves,
//             lightning, a ledge outside the glass that gathers snow
//   glass     raindrops, drops running down, drops you tapped, condensation along the bottom,
//             frost in the corners in winter, a faint reflection of the lamp at night
//   room      wall, wooden frame, curtain, desk with a plant, a cat, a mug and a lamp, and a
//             string of fairy lights over the window, lit by daylight, the city and the lamp
//
// Layout (window, desk, objects) comes from ../room.js as uniforms.
export default /* glsl */ `
uniform vec4 uWin;            // window opening: left, top, right, bottom
uniform float uMull, uDesk, uLamp, uLook, uWinter;
uniform float uS;              // size of the things on the desk (smaller on narrow screens)
uniform vec2 uPlantP, uCatP, uMugP, uLampP;
uniform vec3 uTaps[32];       // tapped drops: x, y, start time

float sdBox(vec2 p, vec2 c, vec2 h){ vec2 d=abs(p-c)-h; return length(max(d,0.))+min(max(d.x,d.y),0.); }
float fillB(float sd){ return smoothstep(PX*.6,-PX*.6,sd); }
float ell(vec2 p, vec2 c, vec2 r){ float d=length((p-c)/r); float aa=PX/min(r.x,r.y); return smoothstep(1.+aa,1.-aa,d); }
// tapered spike from base b (half-width w) to tip t: ears, leaves
float spike(vec2 p, vec2 b, vec2 t, float w){
  vec2 ax=t-b; float L=length(ax); vec2 d=ax/L; vec2 r=p-b;
  float u=dot(r,d)/L, v=abs(r.x*d.y-r.y*d.x);
  return smoothstep(PX*.6,-PX*.6, v-w*(1.-u))*step(0.,u)*step(u,1.);
}

// ---------------------------------------------------------------- the street tree
// A small tree outside, lower left. Its skeleton (a leaning trunk, five curved limbs, each
// forking into side branches and twigs) is always drawn. Leaves fill one dome around the
// branches, with a lobed, leafy edge and a flatter underside, so it reads as a real tree crown
// with a bit of trunk below; inside, clusters of leaves catch the light. Only a few small gaps
// (more in spring and autumn). Bare in winter, when the twig tips show as a fine haze, like a
// real bare tree seen from across the street.
vec2 tdir(float a){ return vec2(sin(a), -cos(a)); }
void streetTree(vec2 q, float wh, inout vec3 col){
  // (low in the window, trunk out of sight: we're looking down on it from an upper floor)
  vec2 tc=vec2(uWin.x+(uWin.z-uWin.x)*.17, uWin.w-wh*.22);
  float rr=min(wh*.42, (uWin.z-uWin.x)*.34), k=rr/.22;
  if(abs(q.x-tc.x)>rr*1.4 || q.y<tc.y-rr*1.5) return;        // outside its bounds: nothing to do
  float sway=sin(uT*.7)*.006*uWind*k;
  vec2 base=vec2(tc.x+.012*k, uWin.w+.06), fork=tc+vec2(.004,.07)*k;
  float t, d=sdSeg(q, base, fork, t)-mix(.012,.008,t)*k;       // trunk
  for(int i=0;i<5;i++){
    float fi=float(i);
    float a=-.95+fi*.475+.12*sin(fi*2.3);
    float L=rr*(.62+.14*h11(fi+1.))*(1.-.18*abs(a));
    vec2 p1=fork+tdir(a)*L*.5;
    vec2 p2=p1+tdir(a+.28*sign(a+.05))*L*.5+vec2(sway*(.5+fi*.2),0.);
    d=min(d, sdSeg(q, fork, p1, t)-mix(.0065,.0045,t)*k);
    d=min(d, sdSeg(q, p1, p2, t)-mix(.0045,.0022,t)*k);
    for(int j=0;j<2;j++){
      float sg= j==0 ? -1. : 1.;
      float b=a+sg*(.6+.1*fi*.2);
      vec2 s0=mix(fork, p1, .78-.25*float(j));
      vec2 s1=s0+tdir(b)*L*(.3+.08*float(j));
      d=min(d, sdSeg(q, s0, s1, t)-mix(.003,.0014,t)*k);
      d=min(d, sdSeg(q, s1, s1+tdir(b+sg*.45)*L*.14, t)-.0011*k);
      d=min(d, sdSeg(q, mix(s0,s1,.6), mix(s0,s1,.6)+tdir(b-sg*.5)*L*.11, t)-.001*k);
    }
    d=min(d, sdSeg(q, p2, p2+tdir(a-.4)*L*.17, t)-.0011*k);
    d=min(d, sdSeg(q, p2, p2+tdir(a+.45)*L*.15, t)-.0011*k);
  }

  // the crown's outline: a dome over the fork, lobed at the edge, flatter underneath
  float grow=mix(.72,.86, smoothstep(0.,.8,uFoliage));   // full leaf stays about early-winter size
  vec2 cC=fork+vec2(-.01*k, -.36*rr);
  vec2 rel=(q-cC)/(vec2(.74,.6)*rr*grow);
  rel.y*=rel.y>0. ? 1.6 : 1.;                             // a flatter underside, so the trunk shows
  float th=atan(rel.y, rel.x);
  float lobes=1.+.1*sin(th*5.+1.3)+.06*sin(th*8.+.4)+.035*sin(th*13.+2.);
  float cd=length(rel)/lobes;

  // branches and twigs (twigs thinner than a cell come out as soft, faint lines)
  vec3 bark=uBark*.42*(.3+.7*uAmb)*(1.-uNight*.5);
  bark=mix(bark, vec3(.9,.92,.95)*(.4+.6*uAmb), uSnowCover*.6*step(.55, vn(q*H*.8)));
  col=mix(col, mix(bark, gHz, .1+uFog*.4), fillB(d));
  // bare-season twig haze over the crown
  float leafVis=smoothstep(.05,.35,uFoliage);
  float edge=(fbm3(q*14.)-.5)*.22+(vn(q*H*.45)-.5)*.12;
  float crownIn=smoothstep(1.08,.9,cd+edge);
  float twig=smoothstep(.55,.78, vn(vec2(q.x*170.+q.y*55., q.y*150.-q.x*40.)));
  col=mix(col, mix(bark, gHz, .25+uFog*.4), crownIn*twig*(1.-leafVis)*.5);

  // leaves
  float leaf=smoothstep(1.,.86,cd+edge)*leafVis;
  float holes=clamp((.97-uFoliage)*2.2, 0., .8);
  float hn=vn(q*H*.33+7.);
  leaf*=1.-holes*smoothstep(.62,.82,hn)*(.3+.7*smoothstep(.45,.95,cd));
  if(leaf>0.){
    // clusters of leaves: bright where they face the light, dark in the gaps between them
    float side=gSunDir.x>0. ? 1. : -1.;
    // (warped and mixed at two sizes, so they don't line up like scales)
    vec2 wq=(q+vec2(sway,0.))*vec2(26.,30.)/k+(vec2(fbm3(q*9.), fbm3(q*9.+5.))-.5)*1.8;
    float cl=1.-smoothstep(.1,.85, mix(worley(wq).x, worley(wq*1.9+3.).x, .4));
    float fine=vn(q*H*.6);
    float lit=.45-rel.y*.35+rel.x*.15*side+(cl-.5)*.55+(fine-.5)*.25;
    vec3 lc=mix(uLeafD, uLeafM, smoothstep(.1,.55,lit));
    lc=mix(lc, uLeafL, smoothstep(.62,.98,lit)*(.5+.5*gSunStr));
    lc*=(.35+.65*uAmb)*(1.-uNight*.55)*(.85+.3*gSunStr);
    float acc=step(h21(floor(q*H)+5.), uAccentAmt*.65*smoothstep(.08,.2,uAccentAmt));
    lc=mix(lc, uAccent*(.5+.5*uAmb)*(1.-uNight*.5), acc*.8);
    lc=mix(lc, gHz, .1+uFog*.4);
    col=mix(col, lc, leaf);
  }
}

// ---------------------------------------------------------------- outside
float nightness(){ return smoothstep(.05,.85, uNight+(1.-uSunVis)*.35); }

vec3 outside(vec2 q, inout float glow){
  float wh=uWin.w-uWin.y;
  // the shared sky, stretched so its horizon sits at the bottom of the window
  vec2 sq=vec2(q.x, (q.y-uWin.y+.03)/(wh+.03)*HZ);
  vec3 col=sky(sq);
  float nt=nightness();
  // buildings, far to near
  for(int L=0; L<3; L++){
    float fl=float(L);
    float unit= L==0 ? .05 : (L==1 ? .075 : .115);
    float hmin= L==0 ? .3 : (L==1 ? .16 : .04);
    float hran= L==0 ? .25 : (L==1 ? .26 : .2);
    float haze= L==0 ? .5 : (L==1 ? .26 : .07);
    float ws  = L==0 ? .012 : (L==1 ? .016 : .022);
    float xx=(q.x-uWin.x)/unit+fl*13.7;
    float k=floor(xx), f=fract(xx);
    // gaps between buildings: tight in the far rows (no slivers of bright sky), roomier up close
    float gs= L==0 ? .25 : 1.;
    float g0=(.04+.12*h11(k*3.1+fl))*gs, g1=(.04+.1*h11(k*5.7+fl*2.))*gs;
    if(f<g0 || f>1.-g1) continue;
    float hb=(hmin+hran*h11(k*1.7+fl*5.3))*wh;
    bool tower=h11(k*9.1+fl*3.)>.8;
    if(tower) hb+=.14*wh*(1.-fl*.35);
    float top=uWin.w-hb;
    // a smaller block on some roofs
    if(h11(k*4.7+fl)>.55 && f>.35 && f<.7) top-=.025*(1.-fl*.3);
    // antenna + beacon on towers
    if(tower && L>0){
      float ax=abs(f-.5)*unit;
      if(ax<.0022 && q.y>top-.06 && q.y<top){ col=mix(col, mix(vec3(.12,.13,.16)*(.4+.6*uAmb), gHz, haze+.2), .75); }
      float bd=length(vec2(ax, q.y-(top-.06)));
      float blink=step(.6, sin(uT*2.2+k));
      if(bd<.005){ col=mix(col, vec3(1.,.15,.1), smoothstep(.005,.002,bd)*nt*blink); glow+=nt*blink*.6; }
    }
    if(q.y<top) continue;
    // facade: lit by the sun in the day, a dark silhouette at night
    // a flat front face, with the side away from the sun in shade
    float away=gSunDir.x>0. ? 1.-f : f;
    float shadeF=mix(1., .72, step(.82, away)*(.3+.7*gSunStr));
    vec3 day=mix(vec3(.46,.47,.52), vec3(.6,.55,.5), h11(k*2.3+fl))*(.85+.2*gSunStr)*shadeF*uAmb;
    vec3 nightC=vec3(.05,.06,.1)+gHz*.08;
    vec3 b=mix(day, nightC, smoothstep(.2,.9,uNight));
    // distance haze + fog on the facade
    vec3 fogC=mix(gHz, vec3(1.), .2)*(1.-uNight*.4);
    b=mix(b, gHz*(1.-uNight*.35), haze*(1.-uFog*.3));
    b=mix(b, fogC, uFog*(.75-fl*.22));
    // windows (lit ones shine through the haze)
    float wu=(q.x-uWin.x)/ws+k*.37, wv=(q.y-top)/(ws*1.25);
    vec2 wid=vec2(floor(wu), floor(wv));
    bool pane=fract(wu)>.22 && fract(wu)<.78 && fract(wv)>.28 && fract(wv)<.78 && wv>.8;
    if(pane){
      float hl=h21(wid+k*7.3+fl*31.);
      float on=h21(wid+k*3.1+floor(uT/45.+hl*7.));       // a few switch on or off now and then
      float frac=mix(.04,.55,nt);
      if(on<frac){
        vec3 lc= hl>.88 ? vec3(.55,.7,1.) : mix(vec3(1.,.66,.34), vec3(1.,.84,.55), hl);
        lc=mix(lc, gHz, haze*.35+uFog*.4);
        b=mix(b, lc*(.6+.4*hl), .95); glow+=.2*nt*(1.-haze);
      } else b=mix(b*.85, mix(gHz,gTop,.5)*.9, .3*(1.-uNight));
    }
    col=b;
  }

  // street tree in front of the buildings, lower left: follows the seasons
  streetTree(q, wh, col);

  // weather out there
  float hid; vec2 pc=q*H/uPS;
  if(uSnow>.01){
    float s1=pLayer(pc,10.,vec2(1.+uWind*6.,5.),uSnow*.5,1.,.45,hid);
    float s2=pLayer(pc,16.,vec2(uWind*9.,9.),uSnow*.4,2.,.75,hid);
    col=mix(col, vec3(.95,.97,1.), clamp(s1*.6+s2*.8,0.,1.));
  }
  if(uLeaves>.01){
    float l1=pLayer(pc,24.,vec2(3.+uWind*12.,6.),uLeaves*.2,4.,.7,hid);
    if(l1>0.) col=mix(col, mix(uLeafM,uLeafL,h11(hid*91.))*(.6+.4*uAmb), l1);
  }
  if(uPetals>.01){
    float p1=pLayer(pc,22.,vec2(2.+uWind*10.,4.),uPetals*.22,6.,.6,hid);
    if(p1>0.) col=mix(col, vec3(1.,.8,.88)*(.6+.4*uAmb), p1);
  }
  if(uRain>.01){
    float r1=rLayer(pc,6.,vec2(4.+uWind*30.,90.),uRain*.45,7.,4.);
    float r2=rLayer(pc,9.,vec2(5.+uWind*40.,130.),uRain*.4,8.,6.);
    col=mix(col, mix(gHz,vec3(.8,.85,.95),.5), clamp(r1*.15+r2*.22,0.,.35));
  }
  if(uBoltA>.01){ float md=1e3; for(int k=0;k<9;k++){ float tt; md=min(md, sdSeg(q*H,uBolt[k],uBolt[k+1],tt)); }
    float core=smoothstep(1.3,.2,md/uPS); col+=vec3(.85,.9,1.)*core*uBoltA*1.6; glow+=core*uBoltA; }

  // the ledge just outside the glass: wet in the rain, snowy in winter
  float ly=uWin.w-.024;
  if(q.y>ly){
    vec3 lc=vec3(.42,.41,.4)*(.3+.7*uAmb)*(1.-uNight*.6);
    lc+=vec3(.5,.55,.6)*uRain*.25*smoothstep(ly+.006,ly,q.y)*(1.-uNight*.5);
    float sn=clamp(uSnowCover*1.2+uWinter*.25*uSnow, 0., 1.);
    lc=mix(lc, vec3(.92,.94,.97)*(.45+.55*uAmb), sn*smoothstep(ly+.014*sn+.002, ly+.014*sn-.002, q.y-.0));
    col=lc;
  }
  col*=uAmb*(1.-uGloom*.3)*uTint;
  float Lm=luma(col); col=mix(col, vec3(Lm), uGloom*.4+uFog*.12);
  col+=vec3(.55,.6,.75)*uFlash*.8;
  return col;
}

// ---------------------------------------------------------------- running drops
// A drop's path down the glass: it wanders left and right, never quite straight.
float wander(float y, float seed){ return (n1(y*22.+seed*17.3)-.5)*.016+(n1(y*70.+seed*5.1)-.5)*.004; }
// How much of a running drop and its trail covers q. x0, y0: where it started; yh: where its
// head is now; size: the head's radius; seed: its own randomness. The trail is a broken line
// of tiny beads left behind plus a faint wet streak that comes and goes, fading up the glass.
float runDrop(vec2 q, float x0, float y0, float yh, float size, float seed){
  if(q.y>yh+size*2. || q.y<y0-.01) return 0.;
  float off=wander(y0, seed);
  float xt=x0+wander(q.y, seed)-off;
  float dx=q.x-xt;
  if(abs(dx)>size*2.5) return 0.;
  float xh=x0+wander(yh, seed)-off;
  float head=smoothstep(size, size*.6, length(vec2(q.x-xh, (q.y-yh)*.85)));
  float behind=yh-q.y;
  if(behind<=0.) return head;
  float sp=.009;
  float bi=floor((q.y-y0)/sp);
  float hb=h11(bi*3.7+seed*11.);
  float by=y0+(bi+.3+.4*h11(bi*1.9+seed))*sp;
  float bx=x0+wander(by, seed)-off;
  float br=size*(.25+.3*hb);
  float bead=(hb<.55 && by<yh-size) ? smoothstep(br, br*.4, length(vec2(q.x-bx, (q.y-by)*.9))) : 0.;
  bead*=1.-smoothstep(.1,.4,behind)*.6;
  float streak=smoothstep(size*.32, size*.1, abs(dx))*smoothstep(.35,.6, n1(q.y*140.+seed*9.))*.5;
  streak*=1.-smoothstep(.04,.2,behind);
  return max(head, max(bead, streak));
}

// ---------------------------------------------------------------- glass
vec3 glass(vec2 q, vec3 col, vec3 inLight){
  float wet=uRain;
  float Lc=luma(col);
  col*=vec3(.93,.95,.98);
  // condensation along the bottom (more when it rains or it's cold out)
  float cond=smoothstep(uWin.w-.2, uWin.w-.02, q.y)*(.2+.5*wet+.45*uWinter)*(.6+.4*fbm3(q*30.));
  col=mix(col, vec3(Lc)*.85+inLight*.12, clamp(cond,0.,1.)*.4);
  // frost creeping in from the corners in winter
  if(uWinter>.01){
    float dc=min(min(length(q-uWin.xy), length(q-uWin.zy)), min(length(q-uWin.xw), length(q-uWin.zw)));
    float fr=smoothstep(.17,.03, dc+(fbm(q*70.)-.5)*.09)*uWinter;
    col=mix(col, vec3(.86,.9,.97)*(.35+.4*uAmb)+inLight*.15, fr*.85);
  }
  // raindrops resting on the glass: small and large
  for(int s=0;s<2;s++){
    float sc= s==0 ? 57. : 23.;
    vec2 g=q*sc+float(s)*7.7; vec2 id=floor(g), f=fract(g);
    float h=h21(id+3.+float(s)*11.);
    if(h<wet*(s==0 ? .4 : .22)){
      vec2 pos=.25+.5*h22(id+1.);
      float r=(s==0 ? .2 : .14)+.14*h22(id+9.).x;
      vec2 dd=(f-pos)*vec2(1.,.85); float d=length(dd);
      float m=smoothstep(r, r*.55, d);
      float rimD=smoothstep(r*.35, r, d)*(.5+.5*smoothstep(-r, r, dd.y));    // darker toward the lower edge
      vec3 dc=col*(1.18-.5*rimD);
      dc+=vec3(.9,.95,1.)*smoothstep(r*.45, r*.1, length(dd+vec2(.3,.35)*r))*.14*(.3+.7*uAmb);
      col=mix(col, dc, m);
    }
  }
  // drops running down, a few per column, each on its own wandering path
  float cw=1./46.;
  float c0=floor((q.x-uWin.x)/cw), wh=uWin.w-uWin.y;
  float run=0.;
  for(int n=-1;n<=1;n++){                                  // this column and its neighbours
    float ci=c0+float(n);
    float h=h11(ci*7.13+1.);
    if(h>=wet*.75) continue;
    float sp=.03+.05*h11(ci*3.3);
    float tt=uT*sp*20.+h*90.;
    float prog=(tt+.45*sin(tt*1.9+h*6.)/1.9)/20.;          // stop-and-go
    float cyc=floor(prog/wh);
    float y0=uWin.y+h11(ci*5.3+cyc*1.7)*wh*.45;           // starts somewhere up the glass
    float yh=y0+mod(prog, wh);
    if(yh>uWin.w+.01) continue;
    run=max(run, runDrop(q, uWin.x+(ci+.5)*cw, y0, yh, .0055, ci*1.3+cyc*7.1));
  }
  // water catches light: the sky behind it, plus the room and the city at night
  vec3 catchL=vec3(.05,.055,.07)*nightness()+inLight*.1;
  col=mix(col, col*1.4+.02+catchL, run*.85);
  // drops you tapped: start where you touched and wander down to the bottom
  for(int k=0;k<32;k++){
    vec3 tp=uTaps[k]; float age=uT-tp.z;
    if(age<0. || age>16.) continue;
    float ag=age+.4*sin(age*2.3+tp.z)/2.3;
    float yh=min(tp.y+.012*ag+.004*ag*ag, uWin.w-.03);
    float fade=1.-smoothstep(11.,16.,age);
    col=mix(col, col*1.5+.06+catchL*1.4, runDrop(q, tp.x, tp.y, yh, .008, tp.z*3.1+tp.x*50.)*fade);
  }
  // at night the glass mirrors the lamp a little
  vec2 lr=vec2(uLampP.x-.03*uS, uDesk+.016-.25*uS);
  col+=vec3(1.,.75,.45)*uLamp*exp(-dot(q-lr,q-lr)*260.)*.16*smoothstep(.2,.9,uNight);
  return col;
}

// ---------------------------------------------------------------- the room
vec3 roomLight(vec2 q){
  float dayL=uAmb*(1.-uNight)*(.5+.5*(1.-uGloom))*(1.-uClouds*.2);
  vec2 dw=max(uWin.xy-q, q-uWin.zw); float dwin=length(max(dw,0.));
  vec3 day=mix(gHz, vec3(1.), .55)*dayL*(.3+.7*exp(-dwin*3.2));
  vec3 city=vec3(.2,.24,.38)*nightness()*.45*exp(-dwin*2.)+vec3(.05,.055,.08)*nightness();
  vec2 lh=vec2(uLampP.x, uDesk+.016-.175*uS);
  float dl=length((q-lh)*vec2(1.,1.2));
  float up=q.y<lh.y-.01 ? .4 : 1.;                    // the shade sends most light down
  vec3 lamp=vec3(1.,.72,.42)*uLamp*(1.3*exp(-dl*5.)*up+.42*exp(-dl*1.5));
  vec3 flash=vec3(.55,.6,.75)*uFlash*.35*exp(-dwin*2.);
  return day+city+lamp+flash+vec3(.05,.045,.048);
}

void main(){
  W=uGrid.x; H=uGrid.y; R=W/H; PX=1./H;
  ivec2 c=ivec2(int(gl_FragCoord.x), int(H)-1-int(gl_FragCoord.y));
  vec2 cf=vec2(c), q=(cf+.5)/H;
  float cm=uClouds*.7, grey=mix(.62,.07,uNight);
  gTop=mix(uSkyTop, vec3(grey*.82,grey*.86,grey*.92), cm);
  gHz=mix(uSkyHz, vec3(grey,grey*1.02,grey*1.05), cm*.85);
  gSunDir=normalize(uSunDir);
  gSunStr=uSunVis*(1.-uClouds*.85)*(1.-uGloom)*smoothstep(-1.,5.,uSunEl);

  float glow=0.;
  vec3 light=roomLight(q);
  vec3 col;
  float fw=.022;
  vec2 wc=(uWin.xy+uWin.zw)*.5;
  float transY=uWin.y+(uWin.w-uWin.y)*.36;
  bool inOpen=q.x>uWin.x && q.x<uWin.z && q.y>uWin.y && q.y<uWin.w;
  float bar=0.;
  if(inOpen){
    if(uMull>.5) bar=max(bar, fillB(abs(q.x-wc.x)-.006));
    bar=max(bar, fillB(abs(q.y-transY)-.005));
  }
  if(inOpen && bar<.99){
    col=glass(q, outside(q, glow), light);
  } else {
    // wallpaper: faint stripes
    vec3 wall=vec3(.5,.43,.38)*(.93+.07*step(.5,fract(q.x*28.)))*(.9+.15*vn(q*H*.35));
    col=wall*light;
  }
  // window frame + bars
  float frame=fillB(sdBox(q, wc, (uWin.zw-uWin.xy)*.5+fw))*(1.-float(inOpen));
  frame=max(frame, bar);
  if(frame>0.){
    vec3 wood=vec3(.42,.27,.17)*(.8+.35*fbm3(vec2(q.x*40., q.y*220.)));
    col=mix(col, wood*light*1.1, frame);
  }
  // inner sill: a ledge under the window
  float sill=fillB(sdBox(q, vec2(wc.x, uWin.w+fw+.012), vec2((uWin.z-uWin.x)*.5+fw+.03, .012)));
  col=mix(col, vec3(.55,.38,.25)*light*mix(1.15,.8,smoothstep(uWin.w+fw, uWin.w+fw+.024, q.y)), sill);

  // curtain on the left (and the right on wide screens), hanging from a rod
  float rodY=uWin.y-fw-.03;
  float rod=fillB(abs(q.y-rodY)-.004)*step(uWin.x-.22, q.x)*step(q.x, uWin.z+.22);
  float cur=0.;
  float edgeL=uWin.x+.05+.018*sin(q.y*9.+1.);
  if(q.x<edgeL && q.x>uWin.x-.2 && q.y>rodY && q.y<uDesk-.015) cur=1.;
  if(R>1. && q.x>uWin.z-.05-.018*sin(q.y*9.) && q.x<uWin.z+.2 && q.y>rodY && q.y<uDesk-.015) cur=1.;
  if(cur>0.){
    float fold=.7+.32*sin((q.x-uWin.x)*95.+sin(q.y*6.)*1.6);
    col=vec3(.5,.22,.19)*fold*light*1.05;
  }
  col=mix(col, vec3(.15,.12,.1)*light, rod);

  // desk
  float dt=uDesk-.012, df=uDesk+.05;
  if(q.y>dt){
    float topS=step(q.y,df);
    vec3 wood=vec3(.47,.3,.19)*(.82+.3*fbm3(vec2(q.x*8., q.y*160.)));
    vec3 front=vec3(.27,.16,.1)*(.85+.2*fbm3(vec2(q.x*6., q.y*90.)));
    col=mix(front, wood, topS)*light;
    col*=1.+.25*smoothstep(df-.004, df, q.y)*topS;      // bright front edge
  }
  float by=uDesk+.016;     // where things stand

  // plant
  if(uPlantP.x>0.){
    vec2 pp=vec2(uPlantP.x, by);
    vec2 q0=q; q=pp+(q-pp)/uS;
    float pot=step(q.y,pp.y)*step(pp.y-.05,q.y)*step(abs(q.x-pp.x), .021+(pp.y-q.y)*.14);
    col=mix(col, vec3(.62,.32,.2)*light*(.85+.3*smoothstep(pp.x+.02,pp.x-.02,q.x)), pot);
    col=mix(col, vec3(.5,.26,.16)*light, step(q.y,pp.y-.044)*step(pp.y-.052,q.y)*step(abs(q.x-pp.x),.029));
    for(int i=0;i<8;i++){
      float a=-1.2+float(i)*.34+.08*sin(float(i)*5.);
      float L=.07+.04*h11(float(i)*2.1);
      vec2 b0=pp+vec2(0.,-.05), tip=b0+vec2(sin(a)*1.15, -cos(a))*L;
      float lm=spike(q, b0, tip, .011);
      vec3 lc=mix(vec3(.16,.34,.13), vec3(.34,.56,.22), h11(float(i)*7.3))*light*1.2;
      col=mix(col, lc, lm);
    }
    q=q0;
  }

  // mug with steam
  {
    vec2 mp=vec2(uMugP.x, by);
    vec2 q0=q; q=mp+(q-mp)/uS;
    float body=fillB(sdBox(q, mp+vec2(0.,-.024), vec2(.019,.024)));
    float handle=fillB(abs(length((q-(mp+vec2(.024,-.026)))*vec2(1.,.9))-.011)-.0035)*step(mp.x+.019,q.x);
    vec3 mc=vec3(.86,.8,.7)*light*(.8+.35*smoothstep(mp.x+.02,mp.x-.02,q.x));
    col=mix(col, mc, max(body,handle));
    col=mix(col, vec3(.22,.13,.08)*light, fillB(sdBox(q, mp+vec2(0.,-.046), vec2(.016,.0025))));
    float s=fbm3(vec2(q.x*55., q.y*26.+uT*.9));
    float colm=exp(-pow((q.x-mp.x-.007*sin(q.y*45.+uT*1.3))/.011,2.));
    float steam=colm*smoothstep(.48,.75,s)*smoothstep(mp.y-.17,mp.y-.08,q.y)*smoothstep(mp.y-.045,mp.y-.06,q.y);
    col=mix(col, vec3(.92,.9,.88)*(.3+.7*luma(light)), steam*.35);
    q=q0;
  }

  // the cat, sitting with its back to us, watching the rain
  {
    vec2 cp=vec2(uCatP.x, by);
    vec2 q0=q; q=cp+(q-cp)/uS;
    float lk=uLook;
    // a round head, wider than the neck, with the crown showing between two triangular ears
    vec2 hc=cp+vec2(lk*.008,-.106);
    float cat=max(max(ell(q, cp+vec2(0.,-.044), vec2(.042,.046)), ell(q, cp+vec2(0.,-.017), vec2(.05,.019))),
                  max(ell(q, cp+vec2(0.,-.078), vec2(.022,.02)), ell(q, hc, vec2(.031,.03))));
    float twitch=lk*.006*sin(uT*18.);
    cat=max(cat, spike(q, hc+vec2(-.018,-.016), hc+vec2(-.035,-.049), .014));
    cat=max(cat, spike(q, hc+vec2(.018,-.016), hc+vec2(.035+twitch,-.049), .014));
    float sw=sin(uT*.8)*.5+.5;
    float t1, t2;
    float tail=min(sdSeg(q, cp+vec2(.035,-.007), cp+vec2(.085,-.005), t1)-.0065,
                   sdSeg(q, cp+vec2(.085,-.005), cp+vec2(.102+sw*.01,-.032-sw*.008), t2)-.006);
    cat=max(cat, fillB(tail));
    if(cat>0.){
      vec3 cc=vec3(.05,.045,.05)*(.6+.4*luma(light));
      // rim light from the window along the top edges
      // (only the shoulders catch it: the head stays as black as the body so it reads against
      // a bright window)
      // (a thin ring on the body's own edge: outside it, the head and ears stay black)
      float bd=length((q-(cp+vec2(0.,-.044)))/vec2(.042,.046));
      float rim=smoothstep(.88,.97,bd)*smoothstep(1.03,.97,bd)*step(q.y,cp.y-.05)*step(.024, abs(q.x-cp.x));
      vec3 winL=mix(gHz, vec3(1.), .4)*(uAmb*(1.-uNight)*.6+nightness()*.18);
      cc+=winL*clamp(rim,0.,1.)*.4;
      col=mix(col, cc, cat);
      // when it looks round you can see its eyes catch the light
      if(lk>.5){
        float e=max(ell(q, hc+vec2(.004,.002), vec2(.0045,.0032)), ell(q, hc+vec2(.02,.003), vec2(.004,.003)));
        col=mix(col, vec3(.8,1.,.45)*(.3+.7*max(uLamp,nightness())), e*(lk-.5)*2.);
        glow+=e*(lk-.5)*.6*max(uLamp,nightness());
      }
    }
    q=q0;
  }

  // the lamp
  {
    vec2 lp=vec2(uLampP.x, by);
    vec2 q0=q; q=lp+(q-lp)/uS;
    float base=ell(q, lp+vec2(0.,-.006), vec2(.045,.01));
    float pole=fillB(abs(q.x-lp.x)-.0035)*step(lp.y-.2,q.y)*step(q.y,lp.y-.01);
    vec3 metal=vec3(.18,.15,.13)*light*1.2;
    col=mix(col, metal, max(base,pole));
    float sy0=lp.y-.275, sy1=lp.y-.195;
    float hw=mix(.04,.07,clamp((q.y-sy0)/(sy1-sy0),0.,1.));
    float shade=step(sy0,q.y)*step(q.y,sy1)*step(abs(q.x-lp.x),hw);
    if(shade>0.){
      float inner=smoothstep(sy0,sy1,q.y);
      vec3 off=vec3(.62,.5,.36)*light*.9;
      vec3 on=vec3(.95,.7,.42)*(.7+.35*inner);
      col=mix(off, on, uLamp);
      glow+=uLamp*(.5+.4*inner);
    }
    float bulb=ell(q, lp+vec2(0.,-.192), vec2(.022,.006));
    col=mix(col, vec3(1.,.93,.75)*1.15, bulb*uLamp); glow+=bulb*uLamp*.8;
    q=q0;
  }

  // fairy lights strung across the top of the window
  if(uLights>.01){
    float x0=uWin.x-.04, x1=uWin.z+.04;
    if(q.x>x0 && q.x<x1){
      float sag=rodY+.012+.04*sin((q.x-x0)/(x1-x0)*3.1416);
      col=mix(col, vec3(.08,.07,.06), fillB(abs(q.y-sag)-.0015)*.8);
      float sp=.045, bi=floor((q.x-x0)/sp);
      float bx=x0+(bi+.5)*sp, bys=rodY+.012+.04*sin((bx-x0)/(x1-x0)*3.1416)+.008;
      float d=length(q-vec2(bx,bys));
      float bl=(.65+.35*sin(uT*1.3+bi*1.9))*(1.+.4*uBeat); int m=int(mod(bi,4.));
      vec3 bc= m==0?vec3(1.,.78,.45): m==1?vec3(1.,.62,.36): m==2?vec3(1.,.9,.72):vec3(1.,.62,.56);
      float bm=smoothstep(.0065,.003,d);
      col=mix(col, bc*1.3, uLights*bl*bm);
      col+=bc*uLights*bl*.1*exp(-d*55.);
      glow+=uLights*bl*bm;
    }
  }

  col*=1.18; vec3 kn=step(vec3(.82),col); col=mix(col, .82+(col-.82)/(1.+(col-.82)*2.5), kn);
  o=vec4(clamp(col,0.,1.), clamp(glow,0.,1.));
}
`;
