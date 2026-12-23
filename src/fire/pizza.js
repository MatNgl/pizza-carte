import * as THREE from 'three';
import * as S from './shaders.js';
import { COOK, clamp, lerp, ss } from './tracks.js';

const SPOT = [.48, 1.55], SILL = [.35, 6.05];

export async function createPizza(renderer, U, { loader }) {
  const group = new THREE.Group(), body = new THREE.Group(); group.add(body);

  // environnement : la voûte vue de la sole, brûlante côté foyer
  const env = new THREE.Scene();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(6, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide,
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec3 d; void main(){ vec3 n = normalize(d), f = normalize(vec3(-.78,.22,-.70)); float k = max(dot(n,f),0.);
      vec3 c = vec3(1.,.42,.13)*(.05 + .10*max(n.y,0.) + .35*pow(k,3.) + 7.*smoothstep(.90,.985,k)); if (n.y < 0.) c = vec3(.10,.045,.018)*(1. + 3.*k); gl_FragColor = vec4(c, 1.); }` })));
  const pm = new THREE.PMREMGenerator(renderer); const envTex = pm.fromScene(env, .02, .1, 20).texture; pm.dispose();

  const mats = [];
  // cuisson : pâte crue -> dorée -> taches de léopard en dernier ; le bord gonfle
  const uCook = { value: 0 };
  const patch = (m, M) => { const uObj = { value: M }, uObjI = { value: M.clone().invert() }; m.envMap = envTex; mats.push(m); m.onBeforeCompile = (s) => {
    s.uniforms.uCook = uCook; s.uniforms.uObj = uObj; s.uniforms.uObjI = uObjI;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uCook; uniform mat4 uObj, uObjI; varying vec3 vO;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = (uObj*vec4(position, 1.)).xyz; float rr = length(vO.xz), pf = smoothstep(.05, .6, uCook); vec3 q = vO; q.y *= mix(1., .42 + .58*pf, smoothstep(.72, .86, rr)); q.xz *= mix(1.02, 1., pf); transformed = (uObjI*vec4(q, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uCook; varying vec3 vO;')
      .replace('#include <color_fragment>', `#include <color_fragment>
      { float r = length(vO.xz), cr = smoothstep(.77, .85, r); vec3 c = diffuseColor.rgb; float l = dot(c, vec3(.3, .6, .1));
        vec3 raw = vec3(.70, .58, .41); float dark = smoothstep(.24, .04, l);
        float gold = smoothstep(.15, .7, uCook), spot = smoothstep(.0, .35, (uCook - .45)*1.6 - (1. - dark)*.4);
        vec3 k = mix(raw, max(c, vec3(.34, .20, .085)*1.05), gold); k = mix(k, c, max(spot*dark, step(.98, uCook)));
        diffuseColor.rgb = mix(c*mix(.92, 1., uCook), k, cr); }`);
  }; return m; };
  // la vraie Margherita : base, puis mozzarella et basilic placés comme sur la carte
  const url = import.meta.env.BASE_URL + 'models/';
  const ready = (async () => {
    const [g, lay] = await Promise.all([loader.loadAsync(url + 'base/margherita.glb'), fetch(url + 'layouts/margherita.json').then((r) => r.json())]);
    const names = [...new Set(lay.items.map((i) => i.n.replace(/_[a-z]$/, '')))], lib = {};
    await Promise.all(names.map(async (n) => { const t = await loader.loadAsync(`${url}toppings/${n}.glb`); t.scene.updateMatrixWorld(true); t.scene.traverse((o) => { if (o.isMesh) { const k = o.name in lib ? o.parent.name : o.name; lib[k] = o; o.material.envMap = envTex; if (!mats.includes(o.material)) mats.push(o.material); } }); }));
    g.scene.updateMatrixWorld(true); g.scene.traverse((o) => { if (o.isMesh) patch(o.material, o.matrixWorld.clone()); });
    const p = new THREE.Group(); p.add(g.scene);
    for (const it of lay.items) { const src = lib[it.n]; if (!src) continue; const h = new THREE.Group(), m = src.clone(); src.matrixWorld.decompose(m.position, m.quaternion, m.scale); h.add(m); h.position.set(...it.p); h.quaternion.set(...it.q); h.scale.setScalar(it.s); p.add(h); }
    body.add(p); loaded = true;
  })().catch((e) => console.warn('Pizza indisponible', e));
  let loaded = false;

  // pelle ronde en acier, celle qui sert à tourner
  const steel = new THREE.MeshStandardMaterial({ color: 0x8d8378, metalness: 1, roughness: .38, envMap: envTex }); mats.push(steel);
  const wood = new THREE.MeshStandardMaterial({ color: 0x4a2c17, roughness: .7, envMap: envTex }); mats.push(wood);
  const peel = new THREE.Group();
  const hg = new THREE.CylinderGeometry(.90, .92, .018, 72); const head = new THREE.Mesh(hg, steel); peel.add(head);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, 3.2, 12), steel); rod.rotation.x = Math.PI / 2 - .10; rod.position.set(0, .17, 2.4); peel.add(rod);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(.075, .075, 5, 12), wood); grip.rotation.x = Math.PI / 2 - .10; grip.position.set(0, .57, 6.4); peel.add(grip);
  group.add(peel);

  const lA = new THREE.PointLight(0xffffff, 1, 0, 2), lB = new THREE.PointLight(0xffffff, 1, 0, 2), lE = new THREE.PointLight(0xffffff, 1, 0, 2); group.add(lA, lB, lE);
  lE.position.set(-1.0, .45, .1);

  function update(u, time, L) {
    const vis = u > 2.98; group.visible = vis; U.uPizza.value.w = 0; if (!vis) return;
    const [c0, c1] = COOK, k = clamp((u - c0) / (c1 - c0));
    // entrée sur la pelle, dépose, quart de tour à mi-cuisson, sortie jusqu'à la tablette
    const en = ss(3.0, 3.17, u), ex = ss(c1 + .02, 4.22, u), turn = ss(.44, .60, k), hold = ss(.40, .44, k) * (1 - ss(.60, .64, k));
    const x = lerp(lerp(SILL[0], SPOT[0], en), SILL[0], ex), z = lerp(lerp(8.2, SPOT[1], en), SILL[1], ex);
    const carry = Math.max(1 - ss(3.17, 3.21, u), ss(c1 - .015, c1 + .02, u) * (1 - ss(4.24, 4.32, u)));
    const y = .035 * Math.max(carry, 0) + .16 * Math.max((1 - en), hold * .9) + .10 * Math.sin(Math.PI * ex);
    body.position.set(x, y + .012, z); body.rotation.y = .4 + turn * 2.5 + .25 * k; uCook.value = k;
    // la pelle : dessous quand elle porte, sinon retirée vers la bouche
    const under = Math.max(carry, hold), out = 1 - under;
    const back = u < c0 + .001 ? ss(3.19, 3.27, u) : u > c1 ? (ex >= 1 ? ss(4.26, 4.44, u) : 1 - ss(c1 - .015, c1 + .02, u)) : 1 - Math.max(ss(.34, .43, k) * (1 - ss(.62, .72, k)), ss(.94, 1.0, k));
    peel.visible = back < .999; peel.position.set(x + .1 * back, Math.max(y, .02) + .02 * out, z + back * 4.4); peel.rotation.y = lerp(-.10, .04, ex); 
    U.uPizza.value.set(x, z, y, loaded ? 1 : 0);
    const inside = 1 - ss(4.6, 5.3, z);
    lA.position.copy(U.uPA.value).add(U.uPAd.value); lB.position.copy(U.uPB.value);
    lA.color.setRGB(L.tintA.x, L.tintA.y, L.tintA.z); lB.color.copy(lA.color); lE.color.setRGB(L.tintE.x, L.tintE.y, L.tintE.z);
    lA.intensity = 11 * L.A * lerp(3.2, 1, inside); lB.intensity = 9 * L.B * inside; lE.intensity = 1.3 * L.em;
    for (const m of mats) m.envMapIntensity = (.55 * L.A + .4 * L.B + .06 * L.em) * lerp(.75, 1, inside);
  }
  // vapeur légère à la sortie
  function steam(quad, add) {
    const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, vertexShader: S.smokeVert, fragmentShader: S.smokeFrag, uniforms: { uNoise: U.uNoise, uTime: { value: 0 }, uAmt: { value: 0 }, uSeed: { value: .77 }, uTint: U.uTintA, uScale: { value: new THREE.Vector2(.9, .8) } } }));
    m.scale.set(.95, 1.0, 1); m.renderOrder = 6; group.add(m);
    return { update(u, time, A) { m.position.set(body.position.x, body.position.y + 1.0, body.position.z); m.material.uniforms.uTime.value = time * 2.2; m.material.uniforms.uAmt.value = .10 * (ss(3.45, 3.8, u) * .5 + ss(3.9, 4.3, u)) * (.15 + A) * (1 - ss(4.7, 5, u)); } };
  }
  return { group, update, steam, ready };
}
