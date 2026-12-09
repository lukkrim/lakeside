// The rainy window's scene pass: colour every cell from what it sees (the G-buffer), the light
// gathered over frames (the lamp's soft shadow, the window's light, bounced light) and its
// material; then the moving things.
//
//   outside   painted, as before: sky (shared with the lake), three rows of buildings whose
//             windows light up as it gets dark, a street tree that follows the seasons, rain /
//             snow / leaves, lightning, a ledge outside the glass that gathers snow. Drawn in
//             screen space inside the window's outline (uWin): the camera never moves, so a
//             backdrop on the glass looks the same as one far away
//   glass     raindrops, drops running down, drops you tapped, condensation along the bottom,
//             frost in the corners in winter; at night it mirrors the lamp and the warm room
//   room      the 3D model (scene.glsl.js): the lamp and the fairy lights glow, the cat's eyes
//             catch the light when it looks round, steam rises from the tea
export default /* glsl */ `
uniform highp sampler2D uGA, uGB, uAcc;
uniform vec4 uWin;            // the window opening on screen: left, top, right, bottom (scene units)
uniform float uWinter;
uniform float uCatEyes;       // the cat's eyes: open (awake) 0..1
uniform float uCatCoat;       // its coat: 0 ginger tabby, 1 tuxedo, 2 silver tabby
uniform vec3 uTaps[32];       // tapped drops: x, y (scene units), start time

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
  return col;
}

// ---------------------------------------------------------------- the cat's coat
// Measured along the cat's spine (so it holds whether it sits, stands or lies): narrow tabby
// stripes across its back and flanks, a darker line down its spine, stripes on its forehead;
// paler fur on its chin and muzzle, chest, belly and paws.
vec3 catCoat(vec3 p){
  vec3 q=catLocal(p), h=catHead(q);
  vec3 sp=normalize(uCatU[3]-uCatU[0]), up=normalize(vec3(0.,1.,0.)-sp*sp.y);
  float along=dot(q-uCatU[0], sp), back=dot(q-uCatU[2], up);   // along the spine; toward its back (+) or belly (-)
  float fur=.9+.2*h31(floor(p*300.));
  float st=sst(.35,.8, sin(along*105.+sin(q.x*38.+along*20.)*1.4))*sst(-.015,.02,back);
  st=max(st, sst(.03,.048,back)*.75);                                                  // down the spine
  st=max(st, sst(.4,.85, sin(h.x*130.+1.6))*sst(.015,.035,h.y)*sst(.035,.01,h.z)*.8);   // forehead
  float muzzle=sst(.018,.034,h.z)*sst(.008,-.012,h.y);
  float chest=sst(.05,.02, length(q-(uCatU[3]+vec3(0.,-.03,.045))));
  float belly=sst(-.022,-.042,back)*sst(.09,.06, length(q-uCatU[2]));
  float paw=min(min(length(q-uCatU[11]), length(q-uCatU[15])), min(length(q-uCatU[19]), length(q-uCatU[23])));
  float pale=max(max(muzzle,chest), max(belly, sst(.03,.018,paw)));
  vec3 c;
  if(uCatCoat<.5){        // ginger tabby, cream underneath
    c=mix(vec3(.85,.47,.18), vec3(.6,.27,.08), st*.75);
    c=mix(c, vec3(.96,.86,.68), pale*.9);
  } else if(uCatCoat<1.5){ // tuxedo: black, with a white chest, chin, belly and socks
    c=mix(vec3(.06,.055,.06), vec3(.93,.92,.89), pale);
  } else {                // silver tabby
    c=mix(vec3(.66,.66,.68), vec3(.22,.22,.25), st*.85);
    c=mix(c, vec3(.9,.9,.88), pale*.7);
  }
  return c*fur;
}

// ---------------------------------------------------------------- materials
vec3 albedo(float m, vec3 p, vec3 n){
  float x=p.x, y=p.y, z=p.z;
  if(m==M_WALL){
    vec2 uv= abs(n.y)>.5 ? vec2(x,z) : (abs(n.x)>.5 ? vec2(z,y) : vec2(x,y));   // along the surface
    vec3 c=vec3(.78,.72,.64)*(.95+.06*fbm3(uv*5.));
    if(y>2.69) c*=.9;                                          // the ceiling, a touch darker
    return c;
  }
  if(m==M_FLOOR){
    float pl=floor(x/.18); float f=fract(x/.18);
    vec3 c=vec3(.4,.28,.18)*(.8+.3*h11(pl*3.1)+.1*fbm3(vec2(x*2., z*14.)));
    return f<.04 ? c*.6 : c;
  }
  if(m==M_SILL) return vec3(.86,.84,.8)*(.95+.05*fbm3(vec2(x*20.,z*20.)));
  if(m==M_FRAME) return vec3(.38,.25,.16)*(.85+.2*fbm3(vec2(x*40.+z*30., y*3.)));
  if(m==M_DESK){
    float g=fbm3(vec2(x*3., z*60.))*.6+fbm3(vec2(x*1.5, z*20.))*.4;
    vec3 c=vec3(.56,.38,.22)*(.75+.45*g);
    return z<1.09 || y<DESK_Y-.06 ? c*.75 : c;               // the apron and legs a little darker
  }
  if(m==M_CURTAIN) return vec3(.52,.13,.1)*(.92+.08*fbm3(vec2(x*30.,y*2.)));
  if(m==M_ROD) return vec3(.25,.2,.15);
  if(m==M_WIRE) return vec3(.1);
  if(m==M_BULB) return vec3(1.,.85,.55);
  if(m==M_BRASS) return vec3(.62,.48,.24);
  if(m==M_SHADE) return vec3(.95,.88,.72);
  if(m==M_WAX) return vec3(.95,.9,.8);
  if(m==M_FLAME) return vec3(1.);
  if(m==M_GLOW) return vec3(.9);
  if(m==M_CAT) return catCoat(p);
  if(m==M_MUG) return abs(y-(DESK_Y+.06))<.01 ? vec3(.16,.36,.6) : vec3(.92,.9,.85);
  if(m==M_TEA) return vec3(.35,.18,.07);
  if(m==M_BOOK0) return vec3(.2,.32,.5);
  if(m==M_BOOK1) return vec3(.62,.5,.3);
  if(m==M_BOOK2) return vec3(.55,.18,.14);
  if(m==M_PAPER) return (abs(fract((z-1.2)*40.)-.5)<.06 && abs(x+.02)<.17) ? vec3(.7,.75,.85) : vec3(.94,.92,.86);
  if(m==M_PENCIL) return vec3(.95,.7,.15);
  if(m==M_POT) return vec3(.72,.4,.26)*(.85+.2*fbm3(vec2(x*30.,y*30.)));
  if(m==M_LEAF) return vec3(.2,.42,.18)*(.7+.5*h31(floor(p*80.)));
  return vec3(.5);
}

// ---------------------------------------------------------------- main
void main(){
  W=uGrid.x; H=uGrid.y; R=W/H; PX=1./H;
  ivec2 px=ivec2(gl_FragCoord.xy);
  vec2 cf=vec2(floor(gl_FragCoord.x), H-1.-floor(gl_FragCoord.y)), q=(cf+.5)/H;
  float cm=uClouds*.7, grey=mix(.62,.07,uNight);
  gTop=mix(uSkyTop, vec3(grey*.82,grey*.86,grey*.92), cm);
  gHz=mix(uSkyHz, vec3(grey,grey*1.02,grey*1.05), cm*.85);
  gSunDir=normalize(uSunDir);
  gSunStr=uSunVis*(1.-uClouds*.85)*(1.-uGloom)*smoothstep(-1.,5.,uSunEl);
  vec3 d=camRay(cf, uGrid);
  float glow=0.;
  vec3 p, n, ind; float mat, depth, sh;
#ifdef NOGB
  vec2 h=traceView(uCam, d);
  mat=h.y; depth= mat==M_NONE ? 40. : h.x; p=uCam+d*h.x;
  n= mat==M_NONE ? vec3(0.) : viewNormal(p, mat);
  gCat= mat!=M_CAT;
  vec3 ll=LAMP_P-p; float ld=length(ll);
  sh= (mat!=M_NONE && dot(n,ll)>0.) ? shadowTo(p+n*.002, ll/ld, ld-.04, 30., 40) : 0.;
  // no bounced light here: the window's light by how much a surface faces it, and a little ambient
  vec3 tw=normalize(vec3(0.,(WY0+WY1)*.5,GZ)-p);
  ind=windowRad(tw)*(.25+.75*max(dot(n,tw),0.))*.5/(1.+.3*length(vec3(0.,1.7,GZ)-p)) + vec3(.02,.018,.02)+LAMP_C*uLamp*.012 + candleLight(p,n)*.4;
#else
  vec4 A=texelFetch(uGA,px,0), B=texelFetch(uGB,px,0), acc=texelFetch(uAcc,px,0);
  mat= A.w<.5 ? M_NONE : A.w; p=A.xyz; n=B.xyz; depth= mat==M_NONE ? 40. : B.w;
  sh=acc.a;
  // the gathered light, smoothed over neighbouring cells on the same surface (same facing,
  // similar distance), so the few rays per frame don't show as speckle or shimmer
  ind=vec3(0.); float ws=0.;
  for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){
    ivec2 c=clamp(px+ivec2(i,j), ivec2(0), ivec2(int(uGrid.x)-1, int(uGrid.y)-1));
    vec4 Bq=texelFetch(uGB,c,0);
    if(Bq.w<0.) continue;
    float w=pow(max(dot(Bq.xyz,n),0.),12.)*exp(-abs(Bq.w-B.w)/(.04*B.w+.02))*exp(-float(i*i+j*j)*.18);
    ind+=texelFetch(uAcc,c,0).rgb*w; ws+=w;
  }
  ind= ws>0. ? ind/ws : acc.rgb;
#endif
  vec3 col=vec3(.02);
  if(mat!=M_NONE){
    vec3 al=albedo(mat,p,n);
    // lightning lights everything facing the window
    vec3 tw2=normalize(vec3(0.,1.7,GZ)-p);
    vec3 flash=vec3(.55,.6,.75)*uFlash*1.2*max(dot(n,tw2),0.)/(1.+length(vec3(0.,1.7,GZ)-p));
    vec3 L=lampLight(p,n)*sh + ind*2.7 + fairyLight(p,n) + flash + vec3(.04,.036,.04);
    col=al*L;
    // the lamp: the bulb, and the linen shade glowing when it's on
    if(mat==M_GLOW){ col=mix(vec3(.25,.24,.22)*(.2+ind), vec3(1.,.93,.75)*1.6, uLamp); glow+=uLamp; }
    if(mat==M_SHADE){ col=mix(col, vec3(1.,.78,.5)*(.85+.5*sst(1.33,1.2,p.y)), uLamp*.92); glow+=uLamp*.6; }
    // the candle: its wax glows a little near the flame, and the flame flickers
    float fl=.85+.1*sin(uT*9.1)+.05*sin(uT*23.7+1.3);
    if(mat==M_WAX) col+=vec3(1.,.6,.28)*uLights*.35*sst(.03,.1,p.y-DESK_Y)*fl;
    if(mat==M_FLAME){ col=mix(vec3(.15), mix(vec3(1.,.55,.18), vec3(1.,.95,.75), sst(.0,.012,p.y-FLAME_P.y+.012))*1.6*fl, uLights); glow+=uLights*fl; }
    // the fairy lights, each twinkling slowly on its own
    if(mat==M_BULB && uLights>.01){
      float bi=floor(p.x/.16+.5);
      float bl=(.65+.35*sin(uT*1.3+bi*1.9))*(1.+.4*uBeat); int k=int(mod(bi+8.,4.));
      vec3 bc= k==0?vec3(1.,.78,.45): k==1?vec3(1.,.62,.36): k==2?vec3(1.,.9,.72):vec3(1.,.62,.56);
      col=mix(col, bc*1.4, uLights*bl); glow+=uLights*bl;
    }
    // the cat's eyes, open when it's awake (they show when its face is toward us)
    if(mat==M_CAT){
      vec3 cq=catLocal(p);
      if(uCatEyes>.05){
        vec3 hq=catHead(cq);
        float e=min(length(hq-vec3(-.02,.002,.04)), length(hq-vec3(.02,.002,.04)));
        float eye=smoothstep(.011,.007,e)*uCatEyes;
        vec3 ec=vec3(.75,1.,.4)*(.35+.65*max(uLamp, nightness()));
        col=mix(col, ec, eye); glow+=eye*.6*max(uLamp, nightness());
      }
    }
  }
  // the window: where the ray goes out through the glass, the city in the rain, and the glass
  float tg=(GZ-uCam.z)/d.z;
  vec3 gp=uCam+d*tg;
  if(abs(gp.x)<WX && gp.y>WY0 && gp.y<WY1 && (mat==M_NONE || depth>tg+.01)){
    float nt=nightness();
    vec3 inL=vec3(1.,.72,.42)*uLamp*.35+mix(gHz,vec3(1.),.5)*uAmb*(1.-uNight)*.5;
    vec3 c2=glass(q, outside(q, glow), inL);
    // at night the glass mirrors the room: the lamp, and its warm light
    vec3 rd=reflect(d, vec3(0.,0.,-1.));
    vec3 lp=LAMP_P-gp; float along=dot(lp,rd); float dd=length(lp-rd*along);
    c2+=vec3(1.,.75,.45)*uLamp*exp(-dd*dd*70.)*.3*nt*step(0.,along);
    c2+=vec3(.5,.34,.2)*uLamp*.05*nt;
    col=c2;
  }
  // steam rising from the tea
  float tm=(MUG_P.z-uCam.z)/d.z; vec3 sm=uCam+d*tm;
  float hgt=sm.y-(DESK_Y+.1);
  if(tm<depth && hgt>0. && hgt<.24){
    float sx=sm.x-MUG_P.x-.02*sin(hgt*16.-uT*1.4)*hgt*5.-.006*sin(uT*.7);
    float wisp=sst(.008+hgt*.05,0.,abs(sx))*sst(.24,.03,hgt)*(.5+.5*sin(hgt*45.-uT*2.6-sx*150.));
    col=mix(col, vec3(.92,.9,.88)*(.35+.65*luma(col*3.+.1)), clamp(wisp,0.,1.)*.32);
  }
  col=col/(1.+max(col-.7,0.)*1.6);
  col*=1.08; vec3 kn=step(vec3(.82),col); col=mix(col, .82+(col-.82)/(1.+(col-.82)*2.5), kn);
  o=vec4(clamp(col,0.,1.), clamp(glow,0.,1.));
}
`;
