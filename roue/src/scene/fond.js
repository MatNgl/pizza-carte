// Un fond d'écran complet, calculé à partir de la position et de l'angle des pizzas. Chaque style fournit sa fonction couleur().
import * as THREE from 'three';
const MAX = 3;
const lin = (c) => { const k = new THREE.Color(c); return new THREE.Vector3(k.r, k.g, k.b); };

/** tons : { idPizza: [couleurs] } ; glsl : corps définissant vec3 couleur(vec2 p) avec p en px, origine en haut à gauche. */
export function creerFond({ tons, glsl }) {
  const T = Object.values(tons)[0].length;
  const labels = Object.fromEntries(Object.entries(tons).map(([k, v]) => [k, v.map(lin)]));
  const u = {
    uC: { value: Array.from({ length: MAX }, () => new THREE.Vector4(1e5, 0, 6, 0)) }, // x, y, éloignement (en pas), angle
    uTons: { value: Array.from({ length: MAX * T }, () => new THREE.Vector3()) },
    uRayon: { value: 180 }, uTaille: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 }, uCy: { value: 0 }, uPlein: { value: 0 },
  };
  const COMMUN = /* glsl */`
    #define MAX ${MAX}
    #define T ${T}
    uniform vec4 uC[MAX]; uniform vec3 uTons[MAX * T]; uniform float uRayon, uDpr, uCy, uPlein; uniform vec2 uTaille;
    vec3 ton(int i, int k){ return uTons[i * T + k]; }
    float hasard(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float bruit(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(hasard(i), hasard(i + vec2(1., 0.)), f.x), mix(hasard(i + vec2(0., 1.)), hasard(i + vec2(1.)), f.x), f.y); }
    vec2 ici(){ return vec2(gl_FragCoord.x / uDpr, uTaille.y - gl_FragCoord.y / uDpr); }
    // ombre douce d'une pizza, toujours du même côté
    float ombre(vec2 p, vec2 dec, float a, float b){ float o = 0.; for (int i = 0; i < MAX; i++) o = max(o, 1. - smoothstep(a, b, length(p - uC[i].xy - uRayon * dec) / uRayon)); return o; }
    // ton k fondu entre les pizzas présentes
    vec3 fondu(vec2 p, int k){ vec3 c = vec3(0.); float s = 0.; for (int i = 0; i < MAX; i++) { float w = exp(-(length(p - uC[i].xy) / uRayon + 1.5 * pow(min(uC[i].z, 1.), 2.4)) / .24); c += ton(i, k) * w; s += w; } return c / max(s, 1e-30); }
  `;
  const materiau = new THREE.ShaderMaterial({
    uniforms: u, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'void main(){ gl_Position = vec4(position.xy, 1., 1.); }',
    fragmentShader: `${COMMUN}\n${glsl}\nvoid main(){ vec3 c = couleur(ici()); c += (hasard(floor(gl_FragCoord.xy)) - .5) * .012 * (c + .05); gl_FragColor = vec4(c, 1.);\n#include <colorspace_fragment>\n}`,
  });
  const mesh = new THREE.Group();
  const plan = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), materiau); plan.frustumCulled = false; plan.renderOrder = -100; mesh.add(plan);
  return {
    mesh, u, COMMUN,
    cadrer(g) { u.uRayon.value = g.rayon; u.uTaille.value.set(g.W, g.H); u.uDpr.value = g.dpr; u.uCy.value = g.cy; u.uPlein.value = g.z ?? 0; },
    /** vus : [{ id, x, y (px), loin, angle }], la plus proche d'abord */
    poser(vus) {
      for (let i = 0; i < MAX; i++) {
        const v = vus[i];
        if (v) u.uC.value[i].set(v.x, v.y, v.loin, v.angle); else u.uC.value[i].set(1e5, 0, 6, 0);
        (labels[(v ?? vus[0]).id]).forEach((c, k) => u.uTons.value[i * T + k].copy(c));
      }
    },
    jeter() { mesh.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); mesh.removeFromParent(); },
  };
}
