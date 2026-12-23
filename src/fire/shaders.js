// Toutes les couleurs sont en linéaire HDR ; la courbe finale est appliquée par canal,
// comme un capteur photo : le rouge sature d'abord, puis le vert, d'où l'orange -> jaune -> blanc.
export const BLACKBODY = /* glsl */`
vec3 bb(float T){            // couleur et intensité d'un corps gris, normalisées à 1700 K
  return vec3(1., 1.46*exp(-2573./T), 3.5*exp(-7355./T)) * exp(-23587.*(1./T-1./1700.));
}`;

const FULL = /* glsl */`
out vec2 vUv;
void main(){ vUv = position.xy*.5+.5; gl_Position = vec4(position.xy, 0., 1.); }`;
export const fullVert = FULL;

// ------------------------------------------------------------------ flammes volumiques
export const fireFrag = /* glsl */`
precision highp float; precision highp sampler3D;
in vec2 vUv; out vec4 o;
uniform sampler2D uDepth; uniform sampler3D uNoise;
uniform mat4 uInvProj, uCamWorld; uniform vec3 uCam;
uniform float uTime, uFrame; uniform float uH[LOBES]; uniform float uHeat;
uniform vec4 uL[LOBES];      // l, r, rayon, phase
${BLACKBODY}
const vec3 C = vec3(-1.72, .30, -.82);
const vec2 BD = vec2(.80, .60);     // direction de la bouche : la flamme s'y couche sous la voûte
const float YB = 1.05, RB = 1.22;

vec3 bend(vec3 p){
  vec3 d = p - C; float a = dot(d.xz, BD), l = d.x*BD.y - d.z*BD.x, y = d.y;
  if (y < YB) return vec3(l, y, a);
  vec2 v = vec2(RB - a, y - YB);
  if (a < RB) { float R = length(v); return vec3(l, YB + RB*atan(v.y, v.x), RB - R); }
  return vec3(l, YB + RB*1.5708 + (a - RB), RB - v.y);
}
float g_s, g_f;
// champ de mélange : >0 dans la flamme, la réaction se tient près de la frontière
float field(vec3 p){
  vec3 b = bend(p); float s = max(b.y, 0.); g_s = s;
  float ys = 2.*sqrt(s + .10);                          // accélération par la poussée : les motifs s'étirent en montant
  float up = smoothstep(0., 1.5, s);
  vec4 n1 = texture(uNoise, vec3(b.x*.13, ys*.13 - uTime*.36, b.z*.13 + .2)) - .5;
  b.xz += n1.xy*(.10 + 1.25*up);
  vec4 n2 = texture(uNoise, vec3(b.x*.34 + .5, ys*.20 - uTime*.58 + n1.z*.2, b.z*.34)) - .5;
  b.xz += n2.xy*(.14 + .62*up);
  float ceil_ = smoothstep(YB + .5, YB + RB*1.5, s);    // sous la voûte la nappe s'étale et s'amincit
  b.x /= 1. + .55*ceil_; b.z *= 1. + .9*ceil_;
  float F = -1.;
  for (int i = 0; i < LOBES; i++) {
    float H = uH[i]; if (H < .04) continue;
    float h = (s - uL[i].w)/H; if (h < -.05) continue; vec2 q = b.xz - uL[i].xy;
    float w = uL[i].z*(.60 + .85*h - 1.15*h*h)*min(1., .35 + H*.65);
    float f = 1. - length(q)/max(w, .02) - .35*h*h;
    f = min(f, min((1.15 - h)*2., (h + .03)*9.));
    float k = .07, hh = clamp(.5 + .5*(f - F)/k, 0., 1.);
    F = mix(F, f, hh) + k*hh*(1. - hh);
  }
  if (F < -.95) { g_f = 0.; return F; }
  // plis fins, très étirés dans le sens de la montée
  vec4 n3 = texture(uNoise, vec3(b.x*.72 + n2.z*.25, ys*.21 - uTime*.70, b.z*.72 + n1.w*.4)) - .5;
  g_f = n3.w + .45*n2.w;
  F += n2.w*(.55 + 1.5*up) + n3.x*(.30 + 1.0*up) - .16*up - .55*smoothstep(1.5, 3.1, s);   // les langues se déchirent et se détachent en haut
  return min(F, s*7. - .1);
}
void main(){
  float z = texture(uDepth, vUv).r;
  vec4 v = uInvProj*vec4(vUv*2. - 1., 1., 1.); vec3 dv = v.xyz/v.w;
  vec4 e = uInvProj*vec4(vUv*2. - 1., z*2. - 1., 1.); float tmax = length(e.xyz/e.w);
  vec3 rd = normalize(mat3(uCamWorld)*dv), ro = uCam;
  vec3 lo = vec3(-3.4, .12, -2.6), hi = vec3(2.4, 2.92, 2.2), iv = 1./rd;
  vec3 a = (lo - ro)*iv, c = (hi - ro)*iv, m0 = min(a, c), m1 = max(a, c);
  float t0 = max(max(m0.x, m0.y), max(m0.z, 0.)), t1 = min(min(m1.x, m1.y), min(m1.z, tmax));
  o = vec4(0.);
  if (t1 <= t0 || uHeat < .002) return;
  float j = fract(52.9829189*fract(dot(gl_FragCoord.xy + 5.588238*uFrame, vec2(.06711056, .00583715))));
  float t = t0 + DT*2.*j; vec3 col = vec3(0.); float tr = 1., heat = 0.;
  for (int i = 0; i < STEPS; i++) {
    if (t > t1 || tr < .04) break;
    float F = field(ro + rd*t), s = g_s;
    float dt = max(DT, -F*.34 - .06);                    // grands pas dans l'air, petits pas dans la flamme
    heat += smoothstep(-.9, .3, F)*dt;
    if (F > -.16) {
      float in_ = smoothstep(-.02, .10, F);
      float sheet = exp(-F*F/.0085);                     // nappe de réaction, vive et fine
      float fold = in_*exp(-g_f*g_f/.0022);              // replis à l'intérieur : filaments clairs
      float soot = smoothstep(.05, .85, F);              // suie incandescente
      float low = exp(-s*1.9), top = smoothstep(.8, 3.2, s);
      float T = 1370. + 75.*sheet + 190.*fold*(1. - .5*top) + 330.*soot + 190.*low - 60.*top;
      float den = (sheet*.8 + fold*1.7 + soot*1.35)*(1. - .25*top)*smoothstep(.0, .25, s);
      col += tr*bb(T)*den*dt*GAIN;
      tr *= exp(-(soot*1.5 + fold*.4)*dt);
    }
    t += dt*(1. + (j - .5)*.12);
  }
  o = vec4(col, heat);
}`;

// ------------------------------------------------------------------ four : lumière cuite en trois couches
export const ovenVert = /* glsl */`
out vec2 vUv; out vec3 vP; 
#ifdef COAL
in vec4 color; out vec4 vC; out vec3 vN;
#endif
void main(){
#ifdef COAL
  vC = color; vN = normalize(mat3(modelMatrix)*normal);
#endif
  vUv = uv; vec4 w = modelMatrix*vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;

export const ovenFrag = /* glsl */`
precision highp float; precision highp sampler3D;
in vec2 vUv; in vec3 vP; out vec4 o;
uniform sampler2D uColor, uMix, uLight, uNormal; uniform sampler3D uNoise;
uniform vec3 uLK, uTintA, uTintE, uPA, uPAd, uPB, uCam, uGain; uniform vec3 uFire;  // uFire : basse, haute, braise
uniform float uTime, uBurn, uGlow, uAmb;
uniform vec4 uPizza;            // x, z, y du dessous, présence
${BLACKBODY}
vec3 toLin(vec3 c){ return c*(c*(c*.305306011 + .682171111) + .012522878); }
float disc(vec3 L){             // ombre douce de la pizza, analytique
  vec3 d = L - vP; float k = (.10 + uPizza.z - vP.y)/max(d.y, .05); vec2 h = vP.xz + d.xz*k - uPizza.xy;
  float r = length(h); return smoothstep(.92 - .25*k, 1.04 + .55*k + uPizza.z*.6, r);
}
void main(){
  vec3 base = toLin(texture(uColor, vUv).rgb); vec4 mx = texture(uMix, vUv);
  vec3 L = texture(uLight, vUv).rgb; L = L*L*uLK*uFire;
  vec3 N = normalize(texture(uNormal, vUv).rgb*2. - 1.);
  vec3 V = normalize(uCam - vP);
  float rough = mx.g; vec3 alb = base;
#ifdef LOGS
  float n = texture(uNoise, vP*.55 + vec3(0., -uTime*.05, uTime*.03)).r + .6*(texture(uNoise, vP*1.7 + vec3(uTime*.04, -uTime*.11, 0.)).a - .5);
  float glow = mx.r*uGlow*(.35 + 1.3*smoothstep(.30, .72, n));
#else
  // à froid la suie noircit la brique ; vers 400 °C elle brûle et la voûte blanchit, en commençant près du feu
  float near = smoothstep(5.2, 1.2, distance(vP, vec3(-1.2, 1.8, -.8)));
  float burn = uBurn*smoothstep(0., .6, uBurn*1.7 - (1. - near)*1.35 - mx.b*.40 + .20)*step(vP.z, 5.0);
  float so = mx.b*(1. - .80*burn);
  alb = mix(base, vec3(.016, .0135, .012), so);
  alb = mix(alb, vec3(.60, .53, .45)*(.55 + base.r), burn*.30*(1. - so)*SOOTABLE);
#endif
  // la flamme bouge : on incline la lumière cuite selon la normale
  vec3 l0 = normalize(uPA - vP), l1 = normalize(uPA + uPAd - vP);
  float wob = clamp((.35 + max(dot(N, l1), 0.))/(.35 + max(dot(N, l0), 0.)), .6, 1.6);
#ifdef FLOOR
  float pz = uPizza.w; vec3 sh = vec3(mix(1., disc(uPA + uPAd), pz), mix(1., disc(uPB), pz), mix(1., disc(vec3(-1.4, .5, -.3)), pz));
  float ct = length(vP.xz - uPizza.xy); L *= mix(vec3(1.), sh, .92); L *= 1. - pz*.85*smoothstep(1.10 + uPizza.z, .8, ct)*exp(-uPizza.z*3.);
#endif
  L = L/(1. + L*.55);                                    // épaule douce : la brique proche ne brûle pas
  vec3 E = uTintA*(L.r*wob + L.g) + uTintE*L.b;
  vec3 col = alb*(E + uAmb*uTintE);
  // reflet rasant de la suie vitrifiée et de la pierre
  vec3 H1 = normalize(l1 + V); float a2 = rough*rough; a2 *= a2;
  float nh = max(dot(N, H1), 0.), den = nh*nh*(a2 - 1.) + 1.;
  float fr = .04 + .96*pow(1. - max(dot(V, H1), 0.), 5.);
  col += uTintA*(L.r + .5*L.g)*fr*a2/(3.14*den*den)*.30*SPEC;
#ifdef LOGS
  col += bb(880. + 420.*glow)*smoothstep(.02, .3, glow)*7.*glow;
#endif
#ifdef FLOOR
  // la pierre rougeoie sous le bord du tas
  float md = length((vP.xz + vec2(1.6, .75))/vec2(1.6, 1.8));
  if (md < 1.3 && vP.z < 3.) {
    float q = texture(uNoise, vP*1.3 + vec3(0., 0., uTime*.03)).a, k1 = texture(uNoise, vP.xzx*2.3 + .3).a, k2 = texture(uNoise, vP.xzz*5.1).g;
    float bed = smoothstep(1.12, .55, md + (q - .5)*.7), cr = smoothstep(.10, .0, abs(k1 - .5 + (k2 - .5)*.35));
    float br = .55 + .9*smoothstep(.35, .7, texture(uNoise, vP*.4 + vec3(uTime*.04, 0., -uTime*.05)).b);
    col = mix(col, col*.35, bed*.7);
    col += (bb(1040. + 190.*bed*br)*bed*(.8 + 2.2*k2) + bb(1180. + 160.*br)*cr*bed*3.2)*uGlow*2.6*br;
  }
#endif
  o = vec4(col*uGain, 1.);
}`;

export const coalFrag = /* glsl */`
precision highp float; precision highp sampler3D;
in vec2 vUv; in vec3 vP; in vec4 vC; in vec3 vN; out vec4 o;
uniform sampler3D uNoise; uniform vec3 uTintA, uTintE, uPA, uPAd, uCam; uniform vec3 uFire; uniform float uTime, uGlow;
${BLACKBODY}
void main(){
  vec3 N = normalize(vN); float ao = vC.r, id = vC.g;
  vec3 q = vP + id*7.;
  float n1 = texture(uNoise, q*.9).r, n2 = texture(uNoise, q*2.4).a, n3 = texture(uNoise, q*6.).g;
  float breath = texture(uNoise, vP*.32 + vec3(uTime*.035, -uTime*.06, 0.)).b + .5*(texture(uNoise, vP*1.1 + vec3(0., -uTime*.16, uTime*.05)).a - .5);
  float br = smoothstep(.28, .72, breath);
  // au creux du tas et vers le foyer le charbon est incandescent, au bord il s'éteint sous la cendre
  float hot = smoothstep(1.15, .35, length((vP.xz + vec2(1.6, .75))/vec2(1.6, 1.8)) + (id - .5)*.75);
  float cav = 1. - smoothstep(.10, .85, ao);
  float ash = smoothstep(.36, .74, n2*.5 + n1*.3 + N.y*.20 + ao*.16 + (n3 - .5)*.3 - .12*hot);
  float crack = smoothstep(.11, .015, abs(n2 - .5 + (n3 - .5)*.35))*(.35 + .65*hot);
  float skin = hot*(.35 + .5*(n1 - .5) - .30*max(N.y, 0.))*(1. - .75*ash);
  float g = clamp((skin + cav*(.35 + .75*hot) + crack*.85*(1. - .45*ash))*(.45 + .95*br), 0., 1.35)*uGlow;
  vec3 alb = mix(vec3(.018, .016, .015)*(.6 + n3), vec3(.40, .385, .37)*(.65 + .7*n3), ash);
  vec3 L = normalize(uPA + uPAd - vP); float d = length(uPA - vP);
  vec3 E = uTintA*uFire.x*(max(dot(N, L), 0.) + .25)*ao*1.6/(1. + d*d) + uTintE*uFire.z*(.05 + .1*cav);
  vec3 col = alb*E + bb(930. + 330.*g)*g*(.9 + 6.*g);
  o = vec4(col, 1.);
}`;

// ------------------------------------------------------------------ étincelles
export const sparkVert = /* glsl */`
in vec4 aSeed; out vec2 vQ; out float vA; out float vT;
uniform float uTime, uAmt, uBurst, uBurstT, uPx; uniform vec2 uRes;
vec3 path(float id1, float id2, float id3, float a, float life, float burst){
  vec3 p = mix(vec3(-1.6 + (id1 - .5)*1.7, .55 + id3*.5, -.8 + (id2 - .5)*1.7), vec3(-.95, .55, .25), burst);
  float v = 1.1 + 1.9*id3; float y = v*a*(1. - .16*a);
  vec3 q = p + vec3(0., y, 0.);
  // sous la voûte, le tirage les emporte vers la bouche
  float roll = smoothstep(1.3, 2.4, q.y);
  q.y = p.y + y - max(q.y - 2.45, 0.)*.92; q.xz += vec2(.8, .75)*roll*a*(.7 + id1)*1.2;
  float k = a*1.7 + id1*40.;
  q.x += (sin(k*1.3 + id2*9.) + .5*sin(k*3.1 + q.y*2.))*(.06 + .16*a);
  q.z += (cos(k*1.1 + id1*7.) + .5*cos(k*2.7 + q.y*2.3))*(.06 + .16*a);
  q.xz += (vec2(id2, id1) - .5)*a*burst*2.4; q.y -= burst*a*a*.9;
  return q;
}
void main(){
  float life = 1.0 + 2.2*aSeed.w, burst = 0., a;
  float ph = uTime/life + aSeed.x*17.3; float cyc = floor(ph); a = fract(ph)*life;
  vec3 s = fract(aSeed.xyz + cyc*vec3(.7548777, .5698403, .3819660));
  float on = step(fract(s.x*7.31 + s.y*3.7), uAmt);
  if (aSeed.w > .72) { burst = 1.; life = .5 + .9*s.y; a = uTime - uBurstT; on = uBurst*step(0., a)*step(a, life); }
  vec3 p1 = path(s.x, s.y, s.z, a, life, burst), p0 = path(s.x, s.y, s.z, max(a - .030, 0.), life, burst);
  mat4 VP = projectionMatrix*viewMatrix; vec4 c1 = VP*vec4(p1, 1.), c0 = VP*vec4(p0, 1.);
  vec2 s1 = c1.xy/c1.w*uRes*.5, s0 = c0.xy/c0.w*uRes*.5, d = s1 - s0; float L = length(d); vec2 dir = L > .001 ? d/L : vec2(0., 1.);
  float w = max(uPx*(.55 + .9*s.z)/c1.w, .75);
  vec2 off = dir*(position.y*(w + L*.5)) + vec2(-dir.y, dir.x)*position.x*w;
  vQ = position.xy; float k = a/life; vT = 1620. - 560.*k; 
  vA = on*(1. - smoothstep(.55, 1., k))*smoothstep(0., .04, k)*(.45 + .55*sin(uTime*23. + s.x*90.)*.6 + .3)*(w/(w + L*.35));
  gl_Position = c1.w > .05 && vA > .01 ? vec4((mix(s1, s0, .5) + off)/(uRes*.5)*c1.w, c1.zw) : vec4(2., 2., 2., 1.);
}`;
export const sparkFrag = /* glsl */`
precision highp float; in vec2 vQ; in float vA, vT; out vec4 o; ${BLACKBODY}
void main(){ float r = dot(vQ, vQ); float a = exp(-r*3.2)*(1. - smoothstep(.7, 1., r)); o = vec4(bb(vT)*a*vA*9., 0.); }`;

// ------------------------------------------------------------------ petite flamme (allumette, bois d'allumage)
export const matchVert = /* glsl */`
out vec2 vQ; uniform vec3 uPos; uniform float uSize;
void main(){ vQ = position.xy; vec4 c = viewMatrix*vec4(uPos, 1.); c.xy += vec2(position.x*.34, position.y*.5 + .40)*uSize; c.z += .05; gl_Position = projectionMatrix*c; }`;
export const matchFrag = /* glsl */`
precision highp float; precision highp sampler3D; in vec2 vQ; out vec4 o; uniform float uTime, uSize, uFlare; uniform sampler3D uNoise; ${BLACKBODY}
void main(){
  float y = vQ.y*.5 + .5; vec4 n = texture(uNoise, vec3(.3, y*.22 - uTime*.9, uTime*.13)) - .5;
  float x = vQ.x*1.0 + n.x*1.1*y*y; float w = .50*pow(max(y, 0.), .55)*pow(max(1. - y, 0.), .62)*1.5;
  float f = 1. - abs(x)/max(w, .001); f = max(f, 0.);
  float core = smoothstep(0., .55, f), body = smoothstep(.0, .16, f);
  float T = 1480. + 330.*core - 200.*y;
  vec3 c = bb(T)*body*(.45 + 1.7*core)*smoothstep(0., .22, y)*2.;
  float r2 = dot(vQ*vec2(.8, 1.) + vec2(0., .45), vQ*vec2(.8, 1.) + vec2(0., .45));
  c += bb(1750.)*uFlare*exp(-r2*9.)*8.;
  o = vec4(c*step(.001, uSize), 0.);
}`;

// ------------------------------------------------------------------ fumée, vapeur
export const smokeVert = /* glsl */`out vec2 vUv; out vec3 vP; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`;
export const smokeFrag = /* glsl */`
precision highp float; precision highp sampler3D; in vec2 vUv; in vec3 vP; out vec4 o;
uniform sampler3D uNoise; uniform float uTime, uAmt, uSeed; uniform vec3 uTint; uniform vec2 uScale;
void main(){
  vec2 p = vUv*uScale; vec4 w = texture(uNoise, vec3(p.x*.5 + uSeed, p.y*.35 - uTime*.045, uTime*.02)) - .5;
  float n = texture(uNoise, vec3(p.x*.9 + w.x*.55 + uSeed, p.y*.55 - uTime*.09 + w.y*.4, uTime*.03 + uSeed)).a;
  float m = smoothstep(0., .35, vUv.x)*smoothstep(1., .65, vUv.x)*smoothstep(0., .2, vUv.y)*smoothstep(1., .35, vUv.y);
  float d = smoothstep(.42, .85, n + w.z*.35)*m*uAmt;
  o = vec4(uTint*d, 0.);
}`;

// ------------------------------------------------------------------ post
export const brightFrag = /* glsl */`
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uScene, uFire; uniform vec2 uTexel;
void main(){
  vec3 c = vec3(0.); 
  for (int i = 0; i < 4; i++) { vec2 d = (vec2(float(i & 1), float(i >> 1)) - .5)*uTexel; vec3 s = min(texture(uScene, vUv + d).rgb + texture(uFire, vUv + d).rgb, vec3(24.));
    c += s/(1. + .12*max(s.r, max(s.g, s.b))); }
  c *= .25; float l = max(c.r, c.g); o = vec4(c*smoothstep(.35, 1.6, l), 1.);
}`;
export const downFrag = /* glsl */`
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTex; uniform vec2 uTexel;
void main(){ vec2 t = uTexel; vec3 c = texture(uTex, vUv).rgb*4.;
  c += texture(uTex, vUv + t).rgb + texture(uTex, vUv - t).rgb + texture(uTex, vUv + vec2(t.x, -t.y)).rgb + texture(uTex, vUv + vec2(-t.x, t.y)).rgb; o = vec4(c/8., 1.); }`;
export const upFrag = /* glsl */`
precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D uTex, uAdd; uniform vec2 uTexel; uniform float uMixK;
void main(){ vec2 t = uTexel; vec3 c = texture(uTex, vUv + vec2(-t.x*2., 0.)).rgb + texture(uTex, vUv + vec2(t.x*2., 0.)).rgb + texture(uTex, vUv + vec2(0., t.y*2.)).rgb + texture(uTex, vUv - vec2(0., t.y*2.)).rgb;
  c += 2.*(texture(uTex, vUv + t).rgb + texture(uTex, vUv - t).rgb + texture(uTex, vUv + vec2(t.x, -t.y)).rgb + texture(uTex, vUv + vec2(-t.x, t.y)).rgb);
  o = vec4(texture(uAdd, vUv).rgb + c/12.*uMixK, 1.); }`;
export const finalFrag = /* glsl */`
precision highp float; precision highp sampler3D; in vec2 vUv; out vec4 o;
uniform sampler2D uScene, uFire, uBloom; uniform sampler3D uNoise; uniform vec2 uFireTexel; uniform float uTime, uExp, uBloomK, uFade, uAspect; uniform vec2 uFocus;
vec3 fireAt(vec2 u){
  vec2 t = uFireTexel; vec4 c = texture(uFire, u)*4.;
  c += texture(uFire, u + vec2(t.x, 0.))*2. + texture(uFire, u - vec2(t.x, 0.))*2. + texture(uFire, u + vec2(0., t.y))*2. + texture(uFire, u - vec2(0., t.y))*2.;
  c += texture(uFire, u + t) + texture(uFire, u - t) + texture(uFire, u + vec2(t.x, -t.y)) + texture(uFire, u + vec2(-t.x, t.y));
  return c.rgb/16.;
}
void main(){
  // air chaud : la réfraction suit la colonne de chaleur, un peu plus haut que la flamme
  float heat = texture(uFire, vUv).a + texture(uFire, vUv - vec2(0., .05)).a + texture(uFire, vUv - vec2(0., .11)).a;
  vec3 n = texture(uNoise, vec3(vUv.x*uAspect*2.2, vUv.y*1.5 - uTime*.55, uTime*.12)).rgb - .5;
  vec2 u = vUv + n.xy*vec2(.010, .014)*min(heat*.5, 1.);
  vec3 f = fireAt(vUv + n.xy*.002);
  vec3 c = texture(uScene, u).rgb*exp(-dot(f, vec3(.10, .12, .0))) + f + texture(uBloom, vUv).rgb*uBloomK;
  c *= uExp*vec3(.95, 1.04, 1.38);                        // balance des blancs d'un appareil réglé pour le tungstène
  vec2 q = (vUv - uFocus)*vec2(uAspect, 1.)/max(uAspect, 1.); c *= mix(1., .55, smoothstep(.25, 1.1, length(q)));
  c = max(c - .0015, 0.);
  c = 1. - exp(-c*(1. + c*.35)/(1. + c*.22));            // pied doux, épaule par canal
  c = pow(c, vec3(1./2.2));
  float g = fract(sin(dot(gl_FragCoord.xy + fract(uTime)*91.7, vec2(12.9898, 78.233)))*43758.5453) - .5;
  c += g*.022*(1. - c.r*.6);
  c = max(c, vec3(.043, .031, .025)*(1. - c.r));          // noir de suie, jamais #000
  o = vec4(c*uFade, 1.);
}`;
