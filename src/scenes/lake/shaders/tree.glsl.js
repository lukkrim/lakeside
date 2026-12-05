// Tree trunk, limbs, canopy leaves and hanging vines (from baked textures).
//
// Foliage is built the way real trees read from a distance:
//   clumps  - rounded leaf masses, lit from the sun's side with shadowed crevices between them
//   leaves  - individual pointed leaf shapes (two layers, the back one darker) that flutter in wind
//   vines   - thin stems with small leaves alternating left and right, bare twigs in winter
// Sizes are in screen units (q = cell / rows), so leaves look the same size at every detail level;
// finer levels simply draw each leaf with more cells.
export default /* glsl */ `
uniform highp sampler2D uWood; // distance to the nearest wood, in screen units (bake.js)

// ---------------------------------------------------------------- foliage helpers

// One layer of leaves on a jittered grid, one leaf per grid cell, p in grid units.
// Returns (hit, along, across, id): along/across run -1..1 inside the blade.
vec4 leafLayer(vec2 p, float seed, float tilt, float flutter){
  vec2 n=floor(p), f=fract(p);
  vec4 best=vec4(0.);
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 g=vec2(float(i),float(j)), id=n+g;
    float h=h21(id+seed);
    if(h<=best.w) continue;                         // larger id sits on top
    vec2 ctr=g+.5+(h22(id+seed*1.7)-.5)*.6;
    float a=tilt+(h-.5)*2.6+sin(uT*1.9+h*40.)*flutter;
    vec2 dir=vec2(cos(a),sin(a)), o=f-ctr;
    float L=.62+.28*h21(id+seed+5.);
    float u=dot(o,dir)/L; if(abs(u)>1.) continue;
    float w=.40*L*pow(max(0.,1.-u*u),.65)*(1.-.3*u);  // wide near the stem, pointed tip
    float v=(o.y*dir.x-o.x*dir.y)/max(w,1e-3); if(abs(v)>1.) continue;
    best=vec4(1.,u,v,h);
  }
  return best;
}

// The canopy is a union of round clumps. Returns the clump this cell belongs to:
// (r = distance / radius, offset to centre / radius, id), or r = 9 when no clump covers it.
// grow (0..1) says how far that clump has grown in: as the season gains leaves, each clump
// appears on its own schedule (set by its id) and swells from a tiny tuft to full size,
// so spring arrives gradually instead of everything popping in at once.
vec4 clumpsAt(vec2 p, float pot, float thr, out float grow){
  vec2 n=floor(p), f=fract(p); vec4 best=vec4(9.,0.,0.,0.); grow=0.;
  for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){
    vec2 g=vec2(float(i),float(j));
    float id=h21(n+g+5.3);
    float pr=pot*(.62+.6*id)-thr;                   // how strongly this clump exists here
    if(pr<=0.) continue;
    float gr=smoothstep(0.,.2,pr);
    vec2 o=g+.25+.5*h22(n+g+11.)-f;
    float R=(.62+.22*h21(vec2(id*91.,1.)))*gr;      // grows from nothing
    if(R<.02) continue;
    float r=length(o)/R;
    if(r<best.x){ best=vec4(r, o/R, id); grow=gr; }
  }
  return best;
}

// Shade one leaf: per-leaf colour, lit and shadow halves, dark midrib, darker rim, warm sunlit tips.
vec3 leafColor(vec4 lf, float light, float depth){
  float h=lf.w;
  vec3 base= h<.33 ? mix(uLeafD,uLeafM,.55) : h<.75 ? uLeafM : mix(uLeafM,uLeafL,.55);
  float halfL= lf.z>0. ? .88 : 1.1;
  float rib=1.-.28*smoothstep(.18,0.,abs(lf.z));
  float rim=1.-.3*smoothstep(.72,1.,abs(lf.z));
  vec3 c=base*halfL*rib*rim;
  c=mix(c*.5, c, depth)*(.5+.8*light);
  c=mix(c, uLeafL*1.12, smoothstep(.72,1.1,light)*.4*(1.-abs(lf.y)*.5));
  if(h21(vec2(h*97.,3.))<uAccentAmt) c=mix(c, uAccent*(.55+.6*light), .85);
  if(uSnowCover>.05 && lf.z<-.1) c=mix(c, vec3(.92,.94,.97), uSnowCover*.75*light);
  return c;
}

// Horizontal sway of a vine at fraction f along its length (cells).
float vineSway(vec4 s, float f, float amp){
  return (sin(uT*.9+s.z+f*1.3)*1.1+sin(uT*2.1+s.z*1.7+f*2.6)*.35)*amp*pow(f,1.4)*uPS+uWind*2.5*f*f*uPS;
}

// ---------------------------------------------------------------- hanging vines
vec4 strands(ivec2 c){
  float cy=float(c.y), cx=float(c.x);
  if(uStrand<.01 || cy/H>.8) return vec4(0.);
  int Wi=int(W); float amp=.5+uWind*2.4;
  float stepL=.016*H, LL=.0085*H;                   // leaf spacing and half-length, in cells
  float reach=6.*uPS+LL*2.+1.;
  vec4 stem=vec4(0.);
  for(int layer=0;layer<2;layer++){
    for(int k=-18;k<=18;k++){
      if(float(abs(k))>reach) continue;
      int col=c.x+k; if(col<0||col>=Wi) continue;
      vec4 s=texelFetch(uCol, ivec2(col,layer), 0);
      float vis=clamp((uStrand-s.w)/.04+.5,0.,1.);    // vines fade in/out one by one as seasons change
      if(vis<=0.) continue;
      float len=s.y*uStrandLen; float f0=(cy-s.x)/len;
      if(f0<-.02 || f0>1.+LL*2./len) continue;
      // leaves: hang down and outward, alternating sides
      if(uFoliage>.02){
        float kk=floor((cy-s.x)/stepL);
        for(int m=-1;m<=0;m++){
          float li=kk+float(m); if(li<0.) continue;
          float by=s.x+li*stepL, fb=(by-s.x)/len; if(fb>1.) continue;
          if(h21(vec2(float(col)*3.+float(layer)*57., li))>uFoliage*.9+.05) continue;
          float side= mod(li,2.)<.5 ? 1. : -1.;
          float bx=float(col)+vineSway(s,fb,amp);
          float a=1.5708-side*(.75+.25*h21(vec2(li,float(col))))+sin(uT*2.2+li+s.z)*.12*(.3+uWind);
          vec2 dir=vec2(cos(a),sin(a));
          vec2 o=vec2(cx,cy)-vec2(bx,by)-dir*LL;
          float u=dot(o,dir)/LL; if(abs(u)>1.) continue;
          float w=.42*LL*pow(max(0.,1.-u*u),.65)*(1.-.3*u);
          float v=(o.y*dir.x-o.x*dir.y)/max(w,1e-3); if(abs(v)>1.) continue;
          float hh=h21(vec2(li*1.7,float(col)+float(layer)*9.));
          return vec4(leafColor(vec4(1.,u,v,hh), .45+.3*hh+fb*.15+gRay*.8, 1.), .96*vis);
        }
      }
      // thin stem (bare twig in winter)
      if(f0>=0. && f0<=1. && stem.a==0.){
        float dx=abs(cx-(float(col)+vineSway(s,f0,amp)));
        if(dx<max(.45,.32*uPS)){
          vec3 sc=mix(uBark*1.1, uLeafD, uFoliage*.6)*(.8+.4*h21(vec2(float(col),cy)));
          stem=vec4(sc, .85*vis*(1.-smoothstep(.9,1.,f0)*.6));
        }
      }
    }
  }
  return stem;
}

// ---------------------------------------------------------------- trunk, limbs, canopy
vec4 nearLayer(ivec2 c, vec2 q){
  vec4 res=vec4(0.);
  vec4 a=texelFetch(uCell,c,0), b=texelFetch(uCell2,c,0);
  float cx=float(c.x), cy=float(c.y);
  if(a.r>0.){
    float tex= a.a>.5 ? vn(vec2(cx*.85,cy*.12))*.6+vn(vec2(cx*2.3,cy*.6))*.4 : vn(vec2(cx*.5,cy*.5))*.7+vn(vec2(cx*1.7,cy*1.7))*.3;
    vec2 nrm=vec2(a.g, b.a)*2.-1.;                                   // baked surface direction
    float lit=clamp(.45+.85*dot(nrm, gSunDir), 0., 1.15);
    float wl=mix(.42, lit, .3+.7*gSunStr);                           // flatter when the sun is weak
    vec3 col=uBark*(.5+.95*tex)*(.42+.95*wl);
    if(a.a>.5 && vn(vec2(cx*.4,cy*.25))>.7) col=mix(col, vec3(.55,.6,.45)*(.45+.65*wl), .35);
    col+=uSun*gRay*.35;
    if(b.b>.5) col=mix(col, vec3(.92,.94,.97), uSnowCover*.9);
    res=vec4(col, a.r);
  }
  if(a.b>.03 && uFoliage>.005){
    // clumps sway as a whole; leaves also flutter individually
    vec2 sw=vec2(sin(uT*.8+q.y*6.)*(.4+uWind*1.6)+sin(uT*2.3+q.x*9.)*uWind*.4,
                 cos(uT*.7+q.x*5.)*(.2+uWind*.6))*.0045;
    vec2 qq=q+sw*(.4+a.b*.6);
    // thr falls steadily as the season gains leaves; the 0..1 foliage range is mapped onto the
    // band where clumps actually switch on, so leaves come and go evenly over the whole change
    float thr=1.13-uFoliage*.38;
    float grow; vec4 cl=clumpsAt(qq*vec2(19.,21.), a.b, thr, grow);
    // the dense core deep inside the crown: an irregular, noisy region (not a smooth shape),
    // whose rim is drawn only with leaves so the silhouette stays leafy
    float coreScore=a.b*1.2+(fbm3(qq*vec2(26.,30.))-.5)*.6-(thr+.3);
    float coreAmt=smoothstep(0.,.14,coreScore);
    bool core=coreScore>0.;
    if(cl.x<1.15 || core){
      float r=cl.x;
      vec2 off=-cl.yz;                                 // centre -> this cell
      float light=clamp(.52+dot(off,gSunDir)*(.25+.4*gSunStr)-q.y*.45+gRay*.9, 0., 1.25);
      float depth=1.-smoothstep(.5,1.05,r);            // crevices between clumps sit in shadow
      light*=.65+.35*depth;
      float flut=.05+uWind*.2;
      vec4 lf=leafLayer(qq*78., 3.1, 1.45, flut);       // front leaves, mostly drooping
      vec4 lb=leafLayer(qq*101.+17., 7.7, 1.1, flut);  // back layer, smaller and darker
      // a young clump shows only some of its leaves; near bare, the last leaves thin out one by one
      float fade=smoothstep(0.,.22,uFoliage);
      float fill=(.3+.7*grow)*fade;
      // Leaves grow on twigs. In a full crown that's hidden, but as the last leaves of autumn
      // thin out, the ones far from any wood would be left hanging in the air. So late in the
      // year the crown shrinks back onto the branches: only leaves near wood are kept, and
      // that reach narrows to a few cells as the tree goes bare (ragged per leaf).
      float wd=texelFetch(uWood,c,0).r;
      float reach=mix(.02,.5,smoothstep(.15,.65,uFoliage));
      vec3 col=vec3(0.); float al=0.;
      bool fOn=wd<reach*(.6+.8*fract(lf.w*7.31)), bOn=wd<reach*(.6+.8*fract(lb.w*7.31));
      if(lf.x>0. && r<1.12 && lf.w<fill && fOn){ col=leafColor(lf, light, .6+.4*depth); al=1.; }   // leaves poke past the outline
      else if(lb.x>0. && bOn && ((r<1. && lb.w<fill) || lb.w<coreAmt*1.05*fade)){ col=leafColor(lb, light*(r>1.?.5:.7), .45); al=1.; }
      // dark gaps deep inside; kept to the inner part of each clump (more inside the core),
      // so a clump's outer edge is only leaves and never a smooth round disc
      else if(r<.58+.32*coreAmt+.12*(vn(q*H*.5)-.5)){ col=uLeafD*(.22+.3*light); al=smoothstep(.45,.95,grow)*fade*step(wd,reach*.8); }
      else if(coreAmt>.55){ col=mix(uLeafD,uLeafM,.2)*(.32+.2*vn(q*H*.35)); al=smoothstep(.55,1.,coreAmt)*fade*step(wd,reach*.8); } // shadowed core
      if(al>0.){
        res.rgb=mix(res.rgb,col,al); res.a=max(res.a,al);
      }
    }
  }
  vec4 s=strands(c); res.rgb=mix(res.rgb,s.rgb,s.a); res.a=max(res.a,s.a);
  vec4 sw=swing(q); res.rgb=mix(res.rgb,sw.rgb,sw.a); res.a=max(res.a,sw.a);
  return res;
}
`;
