// LIDO. La plage vue du ciel : la pizza est au centre d'un parasol dont la toile tourne avec elle, s'ouvre à l'arrivée et se replie au départ.
import { GESTES, fiche, scene } from './commun.js';
const TOILE = { // rayure, blanc, autour
  margherita: ['#E5352B', '#FFF8EC', '#7FD0E6'], quattro: ['#F7B500', '#FFF9E6', '#F27D8C'], regina: ['#EF5A9A', '#FFF6F2', '#FFCB3D'],
  parma: ['#1C8C62', '#FBFAEC', '#FFB9A0'], diavola: ['#1F2F8F', '#FFF7EC', '#FF7A3C'],
  ortolana: ['#7A4BC2', '#FBF7FF', '#B7DE7A'], tartufo: ['#8A5A34', '#FFF6E8', '#E9C9A0'], tonno: ['#12A3B4', '#F6FFFD', '#FF9E8A'],
  // plats, desserts et boissons
  burrata: ['#2E9B6B', '#FBFFF4', '#F6C9D0'], tagliere: ['#A63A2B', '#FFF5E6', '#E8C98E'], bruschette: ['#6E9E2C', '#FCFBEA', '#FFC07A'],
  spaghetti: ['#F2A30F', '#FFF8E2', '#F08A7A'], lasagne: ['#D5442F', '#FFF4E8', '#9FD3B6'], tiramisu: ['#9B6A4B', '#FFF7EE', '#F5C4BE'],
  panna_cotta: ['#E04B77', '#FFF5F6', '#BDE3D8'], spritz: ['#0E7FB8', '#FFF8EC', '#FFB65C'], coca_cola: ['#D81E26', '#FFF8EE', '#F6D9A8'],
};
const ENCRE = { margherita: '#7A0F12', quattro: '#4A2000', regina: '#7A0F45', parma: '#063D2A', diavola: '#141C5C', ortolana: '#3B1A78', tartufo: '#47240C', tonno: '#064A57',
  // plats, desserts et boissons
  burrata: '#0D4A30', tagliere: '#5A150C', bruschette: '#2F4A0A',
  spaghetti: '#5A2A00', lasagne: '#701608', tiramisu: '#4C2613',
  panna_cotta: '#7A0E35', spritz: '#0A3A5C', coca_cola: '#6E0508',
};

export default {
  id: 'lido', vitrine: 'diavola', nom: 'Lido', police: '400 40px Shrikhand', haut: (id) => TOILE[id][2],
  teintes: { '--encre': (id) => ENCRE[id], '--toile': (id) => TOILE[id][0] },
  lumiere: { env: 0.7, cle: 3.1, teinte: '#fffaf0', rebond: 0.5 },
  lettres: { nom: [GESTES.plie, 0, 0.9, 0.4], ing: [GESTES.monte, 0.08, 0.95, 0.45], prix: [GESTES.plie, 0.16, 1, 0.5] },
  composer(W, H) { const o = fiche(scene(W, H, { carte: true }), { nom: [72, 0.42], prix: [37, 0.8], prixL: 4.1, parNom: true }); return o; },
  rond: (id) => TOILE[id][1], // sous un verre, qui ne remplit pas le cercle
  tons: TOILE,
  glsl: /* glsl */`vec3 couleur(vec2 p){
    vec3 c = fondu(p, 2); vec2 lum = normalize(vec2(-.72, -.69));
    c *= 1. + .05 * dot((p - uTaille * .5) / uTaille.y, lum);
    for (int k = MAX - 1; k >= 0; k--) { // la plus proche par-dessus
      vec2 q = (p - uC[k].xy) / uRayon; float ouvert = 1. - smoothstep(.12, .52, uC[k].z); float bord = mix(1.20, mix(1.60, 1.30, uPlein), ouvert);
      float px = 1. / uRayon;
      vec2 o = q - vec2(.09, .12) * ouvert; c *= 1. - .30 * (1. - smoothstep(bord - .10, bord + .04, length(o)));
      float a = atan(q.y, q.x) + uC[k].w, sec = 6.2831853 / 16., s = a / sec, n = floor(s), f = s - n; // la toile tourne avec la pizza
      float r = length(q), ourlet = bord * cos(sec * .5) / cos((f - .5) * sec) * (1. - .018 * sin(f * 3.14159));
      float dedans = 1. - smoothstep(-px, px, r - ourlet);
      float raie = mod(n, 2.); float la = r * sec * uRayon; // largeur d'un panneau en px
      float t = smoothstep(0., 1.2 / la, f) * smoothstep(0., 1.2 / la, 1. - f);
      vec3 toile = mix(mix(ton(k, 0), ton(k, 1), .5), mix(ton(k, 0), ton(k, 1), raie), t);
      // chaque panneau bombe entre ses baleines ; la lumière, elle, ne tourne pas
      float milieu = (n + .5) * sec - uC[k].w; vec2 dir = vec2(cos(milieu), sin(milieu));
      toile *= 1. + .13 * dot(dir, lum) + .10 * (f - .5) * dot(vec2(-dir.y, dir.x), lum) * 2.;
      toile *= 1. - .10 * exp(-f * la / 2.2) - .05 * exp(-(1. - f) * la / 3.);
      float couture = abs(r - ourlet + .10); toile *= 1. - .10 * (1. - smoothstep(0., 1.6 * px, couture));
      toile *= 1. - .34 * (1. - smoothstep(.93, 1.16, length(q - vec2(.05, .06))));
      c = mix(c, toile, dedans);
    }
    return c;
  }`,
};
