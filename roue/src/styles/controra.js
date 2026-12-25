// CONTRORA. L'heure chaude de la sieste : la pizza est le soleil, le milieu de l'écran l'horizon, le verre la mer. À chaque pizza son heure du jour.
import { GESTES, fiche, scene } from './commun.js';
const CIEL = {
  margherita: ['#FFE9B0', '#FFCB8A', '#FFA184', '#F67F98', '#CF68B0', '#9A5BC4', '#6A4DB8'], // l'aube
  quattro: ['#F4FFF0', '#C4F5EE', '#8BE4F0', '#52CBF0', '#25A9EA', '#1583DB', '#0E62C6'],    // midi
  regina: ['#FFD75E', '#FFB233', '#FF8A1F', '#FA5F22', '#E53A33', '#BE2145', '#8E1550'],     // le couchant
  parma: ['#F2FF9E', '#C2F277', '#83DD72', '#3DBF7A', '#129A7C', '#0A7473', '#0A5361'],      // le rayon vert
  diavola: ['#FF6A2B', '#E23A2A', '#A81E3C', '#6C1547', '#3E1247', '#220F3A', '#130B2A'],    // la nuit
  ortolana: ['#FDF8CF', '#F5E382', '#D8CE50', '#A3B344', '#6B9040', '#44682F', '#2B4A20'],   // le matin au potager
  tartufo: ['#FFF8E6', '#EBDCC4', '#CDB8A2', '#A69386', '#7C6D70', '#54495A', '#352F45'],    // la pleine lune
  tonno: ['#FFF3E0', '#FFD9C2', '#F5B9B4', '#C79CC0', '#8C86C4', '#4F70B8', '#26559B'],      // le large, avant l'aube,
  // plats, desserts et boissons
  burrata: ['#FBFFE8', '#E0F5C0', '#B3E0A0', '#7CC48C', '#439F7E', '#1E7469', '#124C4C'], tagliere: ['#FFF1D0', '#FBD6A0', '#EFAF78', '#DB8159', '#B5553F', '#84322F', '#571E25'], bruschette: ['#FFF6B8', '#F9DE7A', '#E9BC4E', '#C79A3A', '#93802F', '#5E6128', '#384020'],
  spaghetti: ['#FFF3A8', '#FFDC5A', '#FFBC2E', '#FF9420', '#F26A22', '#CB4324', '#932A24'], lasagne: ['#FFE6C2', '#FFC593', '#F79A6B', '#DC6E52', '#A94B4C', '#6F3748', '#412842'], tiramisu: ['#FFF4E6', '#F9DCC8', '#EDBBA8', '#D39388', '#A96A6C', '#744651', '#462B3A'],
  panna_cotta: ['#FFF0F4', '#FFD0DD', '#FFA3BF', '#F7709F', '#D94585', '#A5276E', '#6A1553'], spritz: ['#FFF0B0', '#FFD069', '#FFA63C', '#FF7B36', '#F4585A', '#B7487E', '#5A3C86'], coca_cola: ['#FFE9D6', '#FFBFA3', '#FF8A70', '#F0524C', '#C92A38', '#8E162C', '#540C22'],
};
const MER = { margherita: '#3A1C66', quattro: '#06357A', regina: '#55093C', parma: '#043343', diavola: '#0C0720', ortolana: '#1A3012', tartufo: '#1C1828', tonno: '#0C2B58',
  // plats, desserts et boissons
  burrata: '#0A3230', tagliere: '#35101A', bruschette: '#20280F',
  spaghetti: '#4A1010', lasagne: '#28142A', tiramisu: '#2A1622',
  panna_cotta: '#3C0A35', spritz: '#2A1E57', coca_cola: '#330614',
};
const TRAITS = Array.from({ length: 9 }, (_, i) => ({ y: 0.1 + 0.062 * i + 0.012 * ((i * 7) % 3), l: 0.62 * Math.exp(-i * 0.26) + 0.05, x: (((i * 0.618) % 1) - 0.5) * 0.36 }));

export default {
  id: 'controra', vitrine: 'regina', nom: 'Controra', police: '800 40px Georama', haut: (id) => CIEL[id][6],
  teintes: { '--mer': (id) => MER[id], '--lueur': (id) => CIEL[id][1] },
  lumiere: { env: 0.62, cle: 2.7, teinte: '#fff4e4', rebond: 0.35 },
  lettres: { nom: [GESTES.sombre, 0, 0.88, 0.38], ing: [GESTES.sombre, 0.08, 0.95, 0.42], prix: [GESTES.sombre, 0.16, 1, 0.5] },
  composer(W, H) { const o = fiche(scene(W, H), { nom: [64, 0.5], prix: [46, 1], etirement: 150 }); o.eclat = o.mer * 0.24; return o; },
  rond: (id) => CIEL[id][0], // sous un verre, qui ne remplit pas le cercle
  tons: CIEL,
  // des anneaux de couleur autour de chaque soleil ; quand deux soleils se croisent, leurs anneaux fusionnent
  glsl: /* glsl */`vec3 couleur(vec2 p){
    float somme = 0., poids[MAX], total = 0.;
    for (int i = 0; i < MAX; i++) { float d = length(p - uC[i].xy) / uRayon + 1.5 * pow(min(uC[i].z, 1.), 2.4); somme += exp(-d / .16); poids[i] = exp(-d / .22); total += poids[i]; }
    float d = -.16 * log(max(somme, 1e-30)); float dernier = clamp((uCy - 58.) / uRayon, 1.45, 1.95);
    float r = pow(max((d - 1.10) / (dernier - 1.10), 0.), .72) * float(T - 1), n = min(floor(r), float(T - 1)), f = n > float(T - 2) + .5 ? .5 : r - n, l = max(fwidth(r), 1e-4);
    vec3 a = vec3(0.), b = vec3(0.);
    for (int i = 0; i < MAX; i++) for (int k = 0; k < T; k++) { float w = poids[i] / max(total, 1e-30); if (k == int(n)) a += ton(i, k) * w; if (k == min(int(n) + 1, T - 1)) b += ton(i, k) * w; }
    vec3 c = mix(mix(a, b, .14 * f), b, smoothstep(1. - min(l * 1.2, .9), 1., f));
    if (n > 0.) c = mix(c, a * 1.10 + .015, (1. - smoothstep(0., l * 2.2, f)) * .55); // tranche claire : du papier découpé
    return c * (1. - ombre(p, vec2(.045, .05), .90, 1.13) * vec3(.30, .38, .36));
  }`,
  // le chemin de lumière suit la pizza sur l'eau
  decor(racine) {
    const soleils = [0, 1].map(() => { const el = document.createElement('div'); el.className = 'soleil'; const barre = document.createElement('i'); el.append(barre); const traits = TRAITS.map(() => { const t = document.createElement('i'); el.append(t); return t; }); racine.append(el); return { el, barre, traits }; });
    return (vus, g) => soleils.forEach((s, n) => {
      const v = vus[n]; const R = g.rayon; const la = v && Math.abs(v.dx) < g.W / 2 + R * 0.75; s.el.style.display = la ? '' : 'none'; if (!la) return;
      s.el.style.opacity = Math.max(0, 1 - v.loin * 1.15).toFixed(3); s.el.style.transform = `translateX(${(g.cx + v.dx).toFixed(2)}px)`;
      s.barre.style.cssText = `left:${-R * 0.72}px;width:${R * 1.44}px;top:-1px;height:3px;background:radial-gradient(closest-side,#fff,rgb(255 255 255/.75) 40%,transparent)`;
      s.traits.forEach((t, i) => { const { y, l, x } = TRAITS[i]; const vif = 0.72 + 0.28 * Math.sin(v.angle * (2 + (i % 3)) + i * 2.1);
        t.style.cssText = `left:${(x - l / 2) * R}px;width:${l * R}px;top:${y * R}px;height:${i < 3 ? 2 : 1.5}px;opacity:${(y * R > g.eclat ? 0 : 0.5 * Math.exp(-i * 0.17) * vif).toFixed(3)};transform:scaleX(${vif.toFixed(3)})`; });
    });
  },
};
