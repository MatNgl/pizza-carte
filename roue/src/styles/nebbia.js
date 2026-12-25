// NEBBIA. La brume : presque rien. Un fond pâle, une ombre longue, un verre cannelé, et des lettres fines qui passent derrière les cannelures.
import { GESTES, fiche, scene } from './commun.js';
const AIR = { margherita: ['#F1E3E1', '#C99A97'], quattro: ['#EFEBDA', '#C0B282'], regina: ['#ECE4EE', '#AD9ABB'], parma: ['#E0EBE3', '#8FAF9B'], diavola: ['#E1E5EC', '#8E9AB0'], ortolana: ['#E9EEDC', '#A6B487'], tartufo: ['#EAE4DD', '#AE9D8C'], tonno: ['#DFEAEE', '#8FAEBA'],
  // plats, desserts et boissons
  burrata: ['#E6EEE0', '#9DB48E'], tagliere: ['#EFE6DA', '#BFA387'], bruschette: ['#EDEBD8', '#B6AE7E'],
  spaghetti: ['#F3EAD6', '#CBAF7A'], lasagne: ['#F0E3DB', '#C39C88'], tiramisu: ['#EEE4DE', '#B79C8E'],
  panna_cotta: ['#F3E3E8', '#C792A4'], spritz: ['#F5E6D8', '#D3A076'], coca_cola: ['#F1E2E0', '#C08C88'],
};
export default {
  id: 'nebbia', vitrine: 'quattro', nom: 'Nebbia', police: '250 40px Hanken', haut: (id) => AIR[id][0],
  teintes: { '--air': (id) => AIR[id][0], '--fonce': (id) => AIR[id][1] },
  lumiere: { env: 0.86, cle: 2.3, teinte: '#fffdf8', rebond: 0.45 },
  liste: true, // un ingrédient par ligne
  lettres: { nom: [GESTES.lamelle, 0, 0.9, 0.42], ing: [GESTES.lamelle, 0.06, 0.95, 0.5], prix: [GESTES.lamelle, 0.14, 1, 0.55] },
  composer(W, H) { const o = fiche(scene(W, H), { nom: [74, 0.5], prix: [36, 0.85], parNom: true, liste: true }); return o; },
  rond: () => '#ffffff', // sous un verre, qui ne remplit pas le cercle
  tons: AIR,
  glsl: /* glsl */`vec3 couleur(vec2 p){
    vec3 a = fondu(p, 0), f = fondu(p, 1); vec2 q = p / uTaille;
    vec3 c = mix(a, vec3(1.), .55 * smoothstep(1.1, .0, length(q - vec2(.12, .05))));
    c = mix(c, f, .30 * smoothstep(.2, 1.5, length(q - vec2(.0, .0))));
    float o = 0.; for (int s = 1; s <= 9; s++) { float k = float(s) / 9.; o += ombre(p, vec2(.36, .42) * k * k, .98 - .20 * k, 1.03 + .30 * k) * (1. - .75 * k); } // ombre longue qui se dissout
    c = mix(c, f * f * .55, min(o * .30, .72)); return c;
  }`,
};
