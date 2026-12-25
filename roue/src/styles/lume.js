// LUME. Le clair-obscur : une seule lampe, une pièce noire, et la pizza comme une nature morte. Les lettres se couchent et deviennent leur ombre.
import { GESTES, fiche, scene } from './commun.js';
const MUR = { // noir du mur, halo de la lampe
  margherita: ['#0B0504', '#5A1C10'], quattro: ['#0B0803', '#5E3F12'], regina: ['#0A0506', '#4E1A22'], parma: ['#060805', '#2F3A17'], diavola: ['#090404', '#561308'],
  ortolana: ['#070805', '#37451A'], tartufo: ['#090706', '#4A3524'], tonno: ['#050709', '#1C3A4A'],
  // plats, desserts et boissons
  burrata: ['#060906', '#2A4426'], tagliere: ['#0A0604', '#5A2A18'], bruschette: ['#080804', '#48481A'],
  spaghetti: ['#0B0703', '#664010'], lasagne: ['#0A0504', '#5C2412'], tiramisu: ['#090605', '#4E3026'],
  panna_cotta: ['#0A0407', '#5A1A30'], spritz: ['#0A0603', '#6B3410'], coca_cola: ['#0A0403', '#5E1410'],
};
export default {
  id: 'lume', vitrine: 'parma', nom: 'Lume', police: '400 40px Bodoni', haut: (id) => MUR[id][0],
  teintes: { '--noir': (id) => MUR[id][0], '--halo': (id) => MUR[id][1] },
  lumiere: { env: 0.17, cle: 3.5, teinte: '#ffe2b8', rebond: 0.12 }, penombre: 0.55, // la lampe n'éclaire vraiment que la pizza du centre
  lettres: { nom: [GESTES.ombre, 0, 0.88, 0.42], ing: [GESTES.ombre, 0.08, 0.95, 0.5], prix: [GESTES.ombre, 0.14, 1, 0.55] },
  composer(W, H) { const o = fiche(scene(W, H), { nom: [92, 0.62], prix: [36, 0.8], parNom: true }); return o; },
  rond: (id) => MUR[id][1], // sous un verre, qui ne remplit pas le cercle
  tons: MUR,
  glsl: /* glsl */`vec3 couleur(vec2 p){
    vec3 noir = fondu(p, 0), halo = fondu(p, 1);
    float l = 0.; for (int i = 0; i < MAX; i++) { vec2 q = (p - uC[i].xy) / uRayon - vec2(-.42, -.72); l += exp(-dot(q, q) * 1.05) * (1. - smoothstep(.35, 1., uC[i].z) * .75); }
    vec2 b = p / uRayon; float enduit = bruit(b * vec2(3., 9.) + bruit(b * 4.) * 2.) * .5 + bruit(b * vec2(16., 38.)) * .3 + bruit(b * 90.) * .2; // brosse du peintre
    vec3 c = mix(noir, halo, clamp(l, 0., 1.) * (.62 + .62 * enduit));
    float o = ombre(p, vec2(.17, .20), .84, 1.24); return c * (1. - .88 * o);
  }`,
};
