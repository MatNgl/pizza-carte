// FLIPPER. Le diner américain des années 80, tard le soir : boiseries, suspensions, banquette en vinyle capitonné, damier, chrome et néon.
import { GESTES, fiche, scene } from './commun.js';
const SALLE = { // vinyle, bois, néon
  margherita: ['#B80F1C', '#6B3716', '#FF3B3B'], quattro: ['#C97A08', '#5E3A18', '#FF9D1E'], regina: ['#A51846', '#5F2C1C', '#FF4F8E'],
  parma: ['#0B7568', '#5A3A1C', '#22E0C0'], diavola: ['#7E0A12', '#4A2412', '#FF4A1C'],
  ortolana: ['#3F7A1E', '#5C3B18', '#9BE82E'], tartufo: ['#7A4520', '#4E2E18', '#FFB765'], tonno: ['#1B5FA6', '#5A351C', '#3FB8FF'],
  // plats, desserts et boissons
  burrata: ['#2A7D4F', '#5A3B1C', '#5CF0A0'], tagliere: ['#8C2A1E', '#5A3016', '#FF8A5C'], bruschette: ['#6E7A14', '#5A3C18', '#D8F03A'],
  spaghetti: ['#C9620C', '#623818', '#FFB02E'], lasagne: ['#A8281A', '#5A2C16', '#FF6A3C'], tiramisu: ['#8A5040', '#52301E', '#FFA88A'],
  panna_cotta: ['#B8295C', '#5C2A20', '#FF6FA8'], spritz: ['#D2600E', '#5E3618', '#FF9A3C'], coca_cola: ['#C01018', '#5E2A16', '#FF4A44'],
};
const NUIT = { margherita: '#2C0508', quattro: '#2A1402', regina: '#2A0514', parma: '#03211D', diavola: '#1E0305', ortolana: '#0F2104', tartufo: '#221106', tonno: '#041730',
  // plats, desserts et boissons
  burrata: '#04200F', tagliere: '#240A04', bruschette: '#1A1E02',
  spaghetti: '#2A1002', lasagne: '#280703', tiramisu: '#220F0A',
  panna_cotta: '#280414', spritz: '#271002', coca_cola: '#2A0406',
};

export default {
  id: 'flipper', vitrine: 'diavola', nom: 'Flipper', police: '400 40px Yellowtail', haut: (id) => NUIT[id],
  teintes: { '--nuit': (id) => NUIT[id], '--vinyle': (id) => SALLE[id][0], '--neon': (id) => SALLE[id][2] },
  lumiere: { env: 0.64, cle: 2.8, teinte: '#ffeccf', rebond: 0.6 },
  lettres: { nom: [GESTES.bascule, 0, 0.9, 0.4], ing: [GESTES.bascule, 0.08, 0.95, 0.45], prix: [GESTES.monte, 0.14, 1, 0.5] },
  composer(W, H) { return fiche(scene(W, H), { nom: [76, 0.52], prix: [32, 0.72], prixL: 4, parNom: true }); },
  rond: () => '#f6ecd8', // sous un verre, qui ne remplit pas le cercle
  tons: SALLE,
  glsl: /* glsl */`vec3 couleur(vec2 p){
    vec3 vinyle = fondu(p, 0), bois = fondu(p, 1), neon = fondu(p, 2), ivoire = vec3(.84, .76, .62);
    float R = uRayon, W = uTaille.x, px = 1. / R, pas = (uC[0].x - W * .5) / (R * 2.1); // un pas de pizza = un nombre entier de motifs : aucun saut
    float dos = max(uCy - R * 1.72, min(118., uTaille.y * .14)), sol = uCy - R * .42;
    float rl = clamp(R * .2, 20., 44.); vec2 lampe = vec2(W * .5 - min(W * .37, 330.), dos * .5); lampe.x = p.x < W * .5 ? lampe.x : W - lampe.x;
    vec2 l = (p - lampe) / rl; float halo = exp(-length(l * vec2(.8, l.y > 0. ? .42 : 1.5)) * .85);
    vec3 c;
    if (p.y < dos) { // boiseries
      float la = p.x / 44., n = floor(la), f = fract(la);
      c = bois * (.30 + .10 * hasard(vec2(n, 3.))) * (.80 + .34 * bruit(vec2(p.x * .32 + n * 9., p.y * .022)));
      c *= 1. - .62 * exp(-min(f, 1. - f) * 26.);
      c += bois * vec3(1.5, 1.15, .75) * halo * 1.5;
    } else if (p.y < sol) { // banquette : boudins de vinyle, un clair sur trois
      float u = (p.x - W * .5) / (R * .35) - pas * 6., n = floor(u), f = (fract(u) - .5) * 2.;
      vec3 v = mix(vinyle, ivoire * .86, step(1.5, mod(n, 3.)));
      float y = (p.y - dos) / R, galbe = sqrt(max(1. - f * f, 0.));
      c = v * (.16 + .74 * galbe) * (1. - .16 * f) * mix(1.06, .52, clamp(y / 1.3, 0., 1.));
      c += vec3(1., .88, .74) * exp(-pow((f + .42) * 6.5, 2.)) * (.05 + .24 * exp(-pow((y - .24) * 5., 2.)) + .3 * halo);
      c += v * exp(-pow((f - .74) * 8., 2.)) * .16;
      if (y < .115) { float g = y / .115 * 2. - 1.; c = vinyle * (.22 + .85 * sqrt(max(1. - g * g, 0.))) + vec3(1., .88, .74) * exp(-pow((g + .35) * 5., 2.)) * (.22 + .5 * halo); } // le bourrelet
      float base = (sol - p.y) / R; if (base < .075) { float s = base / .075; c = vec3(.55, .53, .52) * (.30 + .95 * pow(.5 + .5 * sin(s * 18.85), 2.)); } // plinthe chromée
      c = mix(c, vec3(.92, .88, .82), 1. - smoothstep(1., 2.2, abs(p.y - dos)));
    } else { // damier ciré, en perspective
      float z = (p.y - sol) / R + .16; float x = (p.x - W * .5) / (R * z), u = x * 3.4 - pas * 6., w = 5.6 / z;
      float fl = max(fwidth(x * 3.4), fwidth(w)) * 3.1416; float d = clamp(sin(u * 3.1416) * sin(w * 3.1416) / max(fl, 1e-4), -1., 1.) * .5 + .5;
      c = mix(vec3(.016, .013, .014), ivoire * .82, mix(d, .5, smoothstep(.8, 2.6, fl)));
      c *= .55 + .55 * smoothstep(0., 1.1, z); c += (vinyle * .34 + neon * .08) * exp(-(p.y - sol) / R * 2.6) + vec3(.05, .042, .035) * bruit(vec2(p.x * .02, p.y * .05));
      c *= 1. - .55 * exp(-(p.y - sol) / R * 16.);
    }
    // suspensions émaillées
    if (abs(l.x) < .05 && l.y < -.62) c = vec3(.01);
    vec2 a_ = vec2(l.x, l.y * 1.55); float cloche = (1. - smoothstep(1. - 2. / rl, 1., length(a_))) * step(l.y, 0.);
    c = mix(c, vinyle * (.35 + .5 * sqrt(max(1. - l.x * l.x, 0.))) + vec3(.8) * exp(-pow(length(l - vec2(-.42, -.32)) * 6., 2.)), cloche);
    c = mix(c, vec3(1., .86, .58) * 1.15, 1. - smoothstep(1. - 3. / rl, 1., length(l / vec2(.86, .2))));
    c += vec3(1., .62, .26) * halo * .10;
    for (int k = MAX - 1; k >= 0; k--) { // l'assiette : liseré en damier qui roule, bord chromé qui garde sa lumière
      vec2 d = (p - uC[k].xy) / R; float r = length(d), a = atan(d.y, d.x);
      c *= 1. - .55 * (1. - smoothstep(1.06, 1.32, length(d - vec2(.07, .11))));
      vec3 e = vec3(.86, .82, .74) * (1. + .10 * dot(d, vec2(-.7, -.7)));
      float q = (a + uC[k].w) / 6.2831853 * 72., an = 6.2831853 * r * R / 144.;
      float rang = clamp((r - 1.10) * R, -1., 1.), carreau = clamp(sin(q * 3.1416) * an, -1., 1.);
      float bande = smoothstep(1.062 - px, 1.062 + px, r); e = mix(e, mix(vec3(.02), vec3(.86, .82, .74), .5 + .5 * rang * carreau), bande);
      vec3 chrome = vec3(.80, .79, .80) * (.34 + .78 * pow(.5 + .5 * cos((a + 2.3) * 2.), 1.6)) * (.72 + .5 * sin((r - 1.138) * 110.));
      e = mix(e, chrome, smoothstep(1.138 - px, 1.138 + px, r));
      c = mix(c, e, 1. - smoothstep(1.185 - px, 1.185 + px, r));
    }
    return c;
  }`,
};
