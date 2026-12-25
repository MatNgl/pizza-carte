// RUZZOLA. Le jeu de village où l'on fait rouler une meule de fromage. Tout est la trace du roulement : des points solidaires
// de la pizza dessinent leur trochoïde exacte, et les lettres roulent elles aussi sans patiner.
import * as THREE from 'three';
import { GESTES, fiche, scene } from './commun.js';
const DUO = {
  margherita: ['#1B2BFF', '#E6FF3D'], quattro: ['#C72605', '#FFEAFB'], regina: ['#005C42', '#FFB4EC'], parma: ['#6A1BE0', '#86FFC0'], diavola: ['#0B0B12', '#FF8355'],
  ortolana: ['#0B6675', '#FFE14D'], tartufo: ['#5C2B12', '#FFC46B'], tonno: ['#BF1265', '#FFF27A'],
  // plats, desserts et boissons
  burrata: ['#00695C', '#D9FF8F'], tagliere: ['#8A1538', '#FFD9A0'], bruschette: ['#4F6B00', '#FFE56B'],
  spaghetti: ['#C74300', '#FFF3A6'], lasagne: ['#A3170F', '#FFC9A8'], tiramisu: ['#5A3A8C', '#FFD6C2'],
  panna_cotta: ['#C70047', '#FFE1EC'], spritz: ['#0057C2', '#FFB23E'], coca_cola: ['#B00016', '#FFF1DC'],
};
const SOMBRE = { margherita: '#0A1199', quattro: '#6E1002', regina: '#003826', parma: '#36088A', diavola: '#050509', ortolana: '#053A44', tartufo: '#341506', tonno: '#730640',
  // plats, desserts et boissons
  burrata: '#003A33', tagliere: '#4E0A1E', bruschette: '#2C3C00',
  spaghetti: '#6E2300', lasagne: '#5E0A06', tiramisu: '#301C52',
  panna_cotta: '#70002A', spritz: '#002F70', coca_cola: '#62000C',
};
const BRAS = [[1.14, 0.4], [1.24, 2.5], [1.34, 4.6], [1.45, 0.9], [1.56, 3.2], [1.68, 5.3], [1.8, 1.9], [1.14, 3.6], [1.34, 1.4], [1.56, 0.1], [1.8, 4.9]];
const COTE = /* glsl */`
  // frontière franche, penchée comme les lettres, qui avance avec les pizzas
  vec3 partage(vec2 p, int k){ float a = 1e9, b = 1e9; int ia = 0, ib = 0;
    for (int i = 0; i < MAX; i++) { float d = abs(p.x - uC[i].x + (p.y - uC[i].y) * .2) + uC[i].z * uRayon * 2.3; if (d < a) { b = a; ib = ia; a = d; ia = i; } else if (d < b) { b = d; ib = i; } }
    return mix(ton(ia, k), ton(ib, k), .5 - .5 * smoothstep(0., 1.4, b - a)); }`;

export default {
  id: 'ruzzola', vitrine: 'margherita', nom: 'Ruzzola', police: 'italic 900 40px Mona', haut: (id) => DUO[id][0],
  teintes: { '--fond': (id) => SOMBRE[id], '--trait': (id) => DUO[id][1] },
  lumiere: { env: 0.66, cle: 2.7, teinte: '#fffaf2', rebond: 0.35 },
  lettres: { nom: ['roule'], ing: [GESTES.monte, 0.06, 0.94, 0.45], prix: [GESTES.monte, 0.12, 1, 0.5] },
  composer(W, H) { const o = fiche(scene(W, H), { nom: [92, 0.52], prix: [58, 1.15], etirement: 125, etroit: 75 }); return o; },
  rond: (id) => DUO[id][1], // sous un verre, qui ne remplit pas le cercle
  tons: DUO,
  glsl: `${COTE}\nvec3 couleur(vec2 p){ vec3 c = partage(p, 0); return c * (1. - ombre(p, vec2(.05, .06), .95, 1.10) * .42); }`,
  COTE,
  monter(fond) {
    const u = { ...fond.u, uNom: { value: new THREE.Vector4() }, uNom2: { value: new THREE.Vector4(-999, -999, 0, 0) }, uCentre: { value: new THREE.Vector2() } };
    const encre = (vertexShader, forme) => new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: true, depthFunc: THREE.LessEqualDepth, depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
      vertexShader: `uniform vec2 uCentre; attribute vec2 normale; uniform float uRayon; uniform vec2 uTaille; attribute vec2 cote; varying vec2 vC; varying float vE;\n${vertexShader}`,
      fragmentShader: `${fond.COMMUN}\n${COTE}\nuniform vec4 uNom, uNom2; varying vec2 vC; varying float vE; void main(){ float a = 1.; ${forme} { vec2 e = max(abs(ici() - uNom.xy) - uNom.zw, 0.); a *= mix(smoothstep(2., 16., length(e)), 1., clamp(uPlein, 0., 1.)); e = max(abs(ici() - uNom2.xy) - uNom2.zw, 0.); a *= mix(1., smoothstep(2., 26., length(e)), clamp(uPlein, 0., 1.)); } // les traits s'écartent autour de l'enseigne et du nom\n gl_FragColor = vec4(partage(ici(), 1), a);\n#include <colorspace_fragment>\n}` });
    const traits = new THREE.Mesh(new THREE.BufferGeometry(), encre('void main(){ vC = cote; vE = position.z * max(1., uRayon / 240.); vec2 q = uCentre + uRayon * position.xy + normale * cote.x * (vE + 1.); gl_Position = vec4(q.x / uTaille.x * 2. - 1., 1. - q.y / uTaille.y * 2., 1., 1.); }',
      'float d = abs(vC.x) * (vE + 1.); a = 1. - smoothstep(vE - .5, vE + .5, d);'));
    const points = new THREE.Mesh(new THREE.BufferGeometry(), encre('void main(){ vC = cote; vE = position.z; vec2 q = position.xy + cote * position.z; gl_Position = vec4(q.x / uTaille.x * 2. - 1., 1. - q.y / uTaille.y * 2., 1., 1.); }',
      'float d = length(vC) * vE; a = 1. - smoothstep(vE - 1.4, vE - .4, d);'));
    traits.renderOrder = -90; points.renderOrder = -89; traits.frustumCulled = points.frustumCulled = false; fond.mesh.add(traits, points);
    const NB = BRAS.length * 3; const pos = new Float32Array(NB * 4 * 3), cote = new Float32Array(NB * 4 * 2), idx = [];
    for (let i = 0; i < NB; i++) { [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach((c, k) => cote.set(c, (i * 4 + k) * 2)); const b = i * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    points.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3)); points.geometry.setAttribute('cote', new THREE.BufferAttribute(cote, 2)); points.geometry.setIndex(idx);
    let g = null; const point = (x, [r, c]) => [x + r * Math.sin(c + x), -r * Math.cos(c + x)]; // rouler vers la droite tourne en horaire
    const P = [], C = [], O = [], I = [];
    BRAS.forEach((b, j) => {
      const e = j % 4 === 0 ? 1.6 : 0.7; const debut = P.length / 3; let n = 0;
      for (let x = -6.5; x <= 6.5; x += 0.03, n++) {
        const [px, py] = point(x, b); const [qx, qy] = point(x + 0.002, b); let nx = -(qy - py), ny = qx - px; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
        P.push(px, py, e, px, py, e); O.push(nx, ny, nx, ny); C.push(1, 0, -1, 0); if (n) { const k = debut + n * 2; I.push(k - 2, k - 1, k, k - 1, k + 1, k); }
      }
    });
    const G = traits.geometry; G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('normale', new THREE.Float32BufferAttribute(O, 2)); G.setAttribute('cote', new THREE.Float32BufferAttribute(C, 2)); G.setIndex(I);
    return {
      cadrer(n) {
        g = n; u.uCentre.value.set(g.cx, g.cy); if (g.enseigne) u.uNom.value.set(g.enseigne.x, g.enseigne.y, g.enseigne.z, g.enseigne.w);
      },
      poser(vus) {
        const t = Math.max(4.5, g.rayon * 0.028);
        for (let v = 0; v < 3; v++) BRAS.forEach((b, j) => { const s = vus[v]; const q = s && point((s.x - g.cx) / g.rayon, b); const x = q ? g.cx + g.rayon * q[0] : -1e4, y = q ? g.cy + g.rayon * q[1] : 0; for (let k = 0; k < 4; k++) pos.set([x, y, j % 4 === 0 ? t * 1.5 : t], ((v * BRAS.length + j) * 4 + k) * 3); });
        points.geometry.attributes.position.needsUpdate = true;
      },
    };
  },
};
