// TOVAGLIA. La trattoria, sans détour : nappe à carreaux, store tricolore, assiettes en majolique, carte ivoire.
import { GESTES, fiche, scene } from './commun.js';
const NAPPE = { // carreaux, toile
  margherita: ['#C8102E', '#FFF6E6'], quattro: ['#D9900B', '#FFF8E4'], regina: ['#B21E4B', '#FFF4EC'], parma: ['#0B7A43', '#F8F7E8'], diavola: ['#8E0F12', '#F9E9D8'],
  ortolana: ['#5B8C1E', '#FAF8E4'], tartufo: ['#7A4A2A', '#FBF2E4'], tonno: ['#1F5FA8', '#F6F8F8'],
  // plats, desserts et boissons
  burrata: ['#2F8F5B', '#F8FAEE'], tagliere: ['#8C3B2A', '#FBF0E0'], bruschette: ['#7C8F1E', '#FBF8E2'],
  spaghetti: ['#D8741A', '#FFF6E4'], lasagne: ['#B5341F', '#FDF1E4'], tiramisu: ['#8A5A44', '#FCF3EA'],
  panna_cotta: ['#C93A63', '#FFF3F3'], spritz: ['#E2691B', '#F7F6EE'], coca_cola: ['#C4161C', '#FFF7EC'],
};
const ENCRE = { margherita: '#6E0A14', quattro: '#5A2E00', regina: '#6A0F33', parma: '#06422A', diavola: '#560608', ortolana: '#2A4A08', tartufo: '#46240F', tonno: '#0C2F5E',
  // plats, desserts et boissons
  burrata: '#0B4527', tagliere: '#4E180C', bruschette: '#3A4606',
  spaghetti: '#5E2A00', lasagne: '#641408', tiramisu: '#472211',
  panna_cotta: '#6A0E2C', spritz: '#6A2600', coca_cola: '#660508',
};

export default {
  id: 'tovaglia', vitrine: 'margherita', nom: 'Tovaglia', police: '400 40px Lobster', haut: () => '#00713a',
  teintes: { '--encre': (id) => ENCRE[id] },
  lumiere: { env: 0.68, cle: 2.9, teinte: '#fff3df', rebond: 0.45 },
  lettres: { nom: [GESTES.saute, 0, 0.9, 0.4], ing: [GESTES.monte, 0.08, 0.95, 0.45], prix: [GESTES.saute, 0.16, 1, 0.5] },
  composer(W, H) { return fiche(scene(W, H), { nom: [72, 0.5], prix: [40, 0.95], parNom: true }); },
  rond: () => '#fbf8ef', // sous un verre, qui ne remplit pas le cercle
  tons: NAPPE,
  glsl: /* glsl */`
  float rayure(float v, float c){ return clamp((abs(fract(v * .5) - .5) - .25) * c * 2. + .5, 0., 1.); }
  vec3 couleur(vec2 p){
    float c0 = clamp(uRayon * .17, 18., 46.); vec2 q = (p - vec2(uTaille.x * .5, uCy)) / c0;
    float raies = rayure(q.x, c0) + rayure(q.y, c0);
    vec3 c = mix(fondu(p, 1), fondu(p, 0), raies * .5);
    c *= .97 + .05 * bruit(p * .9) + .025 * sin(p.x * 2.1) * sin(p.y * 2.1);               // la trame du tissu
    c *= 1.07 - .22 * length((p - vec2(uTaille.x * .2, uTaille.y * .15)) / uTaille.y);       // la lumière vient d'en haut à gauche
    vec3 bleu = vec3(.015, .06, .30), citron = vec3(.95, .62, .02), email = vec3(.88, .85, .76);
    for (int k = MAX - 1; k >= 0; k--) {
      vec2 d = (p - uC[k].xy) / uRayon; float r = length(d), px = 1. / uRayon;
      c *= 1. - .38 * (1. - smoothstep(1.08, 1.26, length(d - vec2(.07, .10))));
      float dedans = 1. - smoothstep(1.15 - px, 1.15 + px, r);
      float a = atan(d.y, d.x) + uC[k].w;                                                    // l'assiette roule avec la pizza
      vec3 a_ = email * (1.02 - .10 * smoothstep(1.08, 1.15, r) + .08 * dot(d, vec2(-.7, -.7)));
      float feston = 1.105 + .022 * cos(a * 24.);
      a_ = mix(a_, bleu, 1. - smoothstep(px, 2. * px, abs(r - feston) - .006));
      float n = floor(a / .5235988 + .5) * .5235988; vec2 m = vec2(cos(n), sin(n)) * 1.075; vec2 e = vec2(cos(a), sin(a)) * r;
      a_ = mix(a_, citron, 1. - smoothstep(.028 - px, .028 + px, length(e - m)));
      a_ = mix(a_, bleu, 1. - smoothstep(px, 2. * px, abs(r - 1.14) - .006));
      c = mix(c, a_, dedans);
    }
    return c;
  }`,
};
