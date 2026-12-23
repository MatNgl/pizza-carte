import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { makeNoise3D } from './noise3d.js';
import * as S from './shaders.js';
import { CAM, STATE, COOK, cookSeconds, clamp, lerp, ss } from './tracks.js';
import { createPizza } from './pizza.js';

const BASE = import.meta.env.BASE_URL + 'models/oven/';
const TIERS = {
  high: { dpr: 1.75, fire: .5, steps: 64, dt: .045, lobes: 6, sparks: 360, msaa: 4, tex: '' },
  mid: { dpr: 1.4, fire: .42, steps: 48, dt: .058, lobes: 6, sparks: 240, msaa: 4, tex: '' },
  low: { dpr: 1.15, fire: .38, steps: 34, dt: .078, lobes: 6, sparks: 150, msaa: 2, tex: '-m' },
};

const n1 = (x) => { const h = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }; const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f); return (h(i) * (1 - t) + h(i + 1) * t) * 2 - 1; };
export const flicker = (t, k = 0) => .55 * n1(t * 1.9 + k * 31) + .35 * n1(t * 4.7 + 9 + k * 17) + .22 * n1(t * 10.3 + 4 + k * 7);

export async function createFireScene(canvas, { reduced = false, quality = 'auto' } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, stencil: false, depth: false, powerPreference: 'high-performance' });
  const coarse = matchMedia('(pointer: coarse)').matches, cores = navigator.hardwareConcurrency || 4;
  const tierName = quality !== 'auto' ? quality : coarse ? (cores >= 6 ? 'mid' : 'low') : cores >= 8 ? 'high' : 'mid';
  const Q = TIERS[tierName];
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = false;
  renderer.setClearColor(0x000000, 1);

  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(35, 1, .08, 60);
  const noise = makeNoise3D();
  const U = {                                     // uniformes partagés
    uNoise: { value: noise }, uTime: { value: 0 }, uCam: { value: cam.position },
    uFire: { value: new THREE.Vector3() }, uTintA: { value: new THREE.Vector3(1, .41, .125) }, uTintE: { value: new THREE.Vector3(1, .25, .045) },
    uPA: { value: new THREE.Vector3(-1.85, .95, -.95) }, uPAd: { value: new THREE.Vector3() }, uPB: { value: new THREE.Vector3(-1.05, 2.02, -.35) },
    uBurn: { value: 0 }, uGlow: { value: 1 }, uAmb: { value: 0 }, uPizza: { value: new THREE.Vector4(.75, 1.45, 0, 0) },
  };

  // ---- four
  const tl = new THREE.TextureLoader();
  const tex = (n, linear) => tl.loadAsync(BASE + n + Q.tex + '.webp').then((t) => { t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.anisotropy = coarse ? 2 : 6; return t; });
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [gltf, meta] = await Promise.all([loader.loadAsync(BASE + 'oven.glb'), fetch(BASE + 'oven.json').then((r) => r.json())]);
  const mats = {};
  const GAIN = { vault: 1, arch: 2.2, wall: 2.6, floor: 1, logs: 1 };
  await Promise.all(['vault', 'arch', 'wall', 'floor', 'logs'].map(async (n) => {
    const [c, m, l, nr] = await Promise.all(['color', 'mix', 'light', 'normal'].map((k) => tex(`${n}_${k}`)));
    const def = { SOOTABLE: n === 'vault' ? '1.' : n === 'arch' ? '.35' : '0.', SPEC: n === 'wall' ? '.3' : '1.' };
    if (n === 'logs') def.LOGS = ''; if (n === 'floor') def.FLOOR = '';
    mats[n] = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.ovenVert, fragmentShader: S.ovenFrag, defines: def, side: n === 'wall' ? THREE.FrontSide : THREE.DoubleSide,
      uniforms: { ...U, uColor: { value: c }, uMix: { value: m }, uLight: { value: l }, uNormal: { value: nr }, uLK: { value: new THREE.Vector3(...meta.light[n]) }, uGain: { value: new THREE.Vector3().setScalar(GAIN[n]) } } });
  }));
  mats.coals = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.ovenVert, fragmentShader: S.coalFrag, defines: { COAL: '' }, uniforms: U });
  gltf.scene.traverse((o) => { if (o.isMesh) { const n = o.name in mats ? o.name : o.parent.name; o.material = mats[n]; o.frustumCulled = false; } });
  scene.add(gltf.scene);

  // ---- pizza et pelle
  const pizza = await createPizza(renderer, U, { loader, low: tierName === 'low' }); scene.add(pizza.group);

  // ---- étincelles
  const quad = new THREE.PlaneGeometry(2, 2), sg = new THREE.InstancedBufferGeometry(); sg.index = quad.index; sg.setAttribute('position', quad.attributes.position);
  const seeds = new Float32Array(Q.sparks * 4); for (let i = 0; i < seeds.length; i++) seeds[i] = (Math.sin(i * 78.233 + 1.7) * 43758.5453) % 1 * .5 + .5;
  sg.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4)); sg.instanceCount = Q.sparks;
  const sparkU = { uTime: U.uTime, uAmt: { value: 0 }, uBurst: { value: 0 }, uBurstT: { value: -99 }, uPx: { value: 1 }, uRes: { value: new THREE.Vector2() } };
  const add = { glslVersion: THREE.GLSL3, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor };
  const sparks = new THREE.Mesh(sg, new THREE.ShaderMaterial({ ...add, vertexShader: S.sparkVert, fragmentShader: S.sparkFrag, uniforms: sparkU })); sparks.frustumCulled = false; sparks.renderOrder = 5; scene.add(sparks);

  // ---- allumette
  const matchU = { uTime: U.uTime, uNoise: U.uNoise, uPos: { value: new THREE.Vector3() }, uSize: { value: 0 }, uFlare: { value: 0 } };
  const matchFlame = new THREE.Mesh(quad, new THREE.ShaderMaterial({ ...add, vertexShader: S.matchVert, fragmentShader: S.matchFrag, uniforms: matchU })); matchFlame.frustumCulled = false; matchFlame.renderOrder = 4; scene.add(matchFlame);
  const stickG = new THREE.CylinderGeometry(.022, .026, 3.4, 8, 6); stickG.translate(0, 1.7, 0);
  const stick = new THREE.Mesh(stickG, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, uniforms: { uL: { value: 0 } },
    vertexShader: 'out float vy; out vec3 vn; void main(){ vy = position.y; vn = mat3(modelMatrix)*normal; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'precision highp float; in float vy; in vec3 vn; out vec4 o; uniform float uL; void main(){ vec3 c = mix(vec3(.02,.016,.014), vec3(.50,.32,.17), smoothstep(.10,.38,vy)); float d = vy; o = vec4(c*vec3(1.,.5,.18)*uL*(.25+.75*max(normalize(vn).y*.5+.5,0.))*1.6/(.25+d*d*1.4), 1.); }' }));
  scene.add(stick);

  // ---- fumée : sous le haut de la bouche, puis le long du mur
  const smokes = [[0, 2.35, 5.42, 3.4, 2.6, .5, [1.6, 1.2]], [.15, 1.72, 4.6, 3.1, .75, .8, [1.8, .5]], [-.1, 3.7, 5.6, 4.4, 4, .3, [1.5, 1.4]]].map(([x, y, z, w, h, k, sc], i) => {
    const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ ...add, side: THREE.DoubleSide, vertexShader: S.smokeVert, fragmentShader: S.smokeFrag, uniforms: { uNoise: U.uNoise, uTime: U.uTime, uAmt: { value: 0 }, uSeed: { value: i * .37 }, uTint: U.uTintA, uScale: { value: new THREE.Vector2(...sc) } } }));
    m.position.set(x, y, z); m.scale.set(w / 2, h / 2, 1); m.userData.k = k; m.renderOrder = 3; scene.add(m); return m;
  });
  const steam = pizza.steam(quad, add, U); 

  // ---- chaîne de rendu
  const HF = THREE.HalfFloatType, opt = { type: HF, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false };
  const depth = new THREE.DepthTexture(4, 4); depth.type = THREE.UnsignedIntType;
  const rtScene = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: true, samples: Q.msaa, depthTexture: depth });
  const rtFire = new THREE.WebGLRenderTarget(4, 4, opt);
  const NB = 5, down = [], up = []; for (let i = 0; i < NB; i++) { down.push(new THREE.WebGLRenderTarget(4, 4, opt)); up.push(new THREE.WebGLRenderTarget(4, 4, opt)); }
  const fs = new THREE.Mesh(quad); fs.frustumCulled = false; const fsScene = new THREE.Scene(); fsScene.add(fs); const fsCam = new THREE.Camera();
  const pass = (frag, uniforms, defines = {}) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.fullVert, fragmentShader: frag, uniforms, defines, depthTest: false, depthWrite: false });
  const v2 = () => ({ value: new THREE.Vector2() }), tx = (t = null) => ({ value: t });
  // l, r, rayon, hauteur de base, hauteur ; les trois derniers sont des langues séparées, le long des bûches
  const LOBES = [[-.05, .05, .60, .0, 3.3], [.50, .10, .52, .1, 2.9], [-.36, -.42, .52, .1, 2.6], [-1.00, .22, .28, .0, 1.35], [.34, 1.05, .28, .05, 1.35], [-.62, .84, .22, .0, .95]].slice(0, Q.lobes);
  const fireU = { uDepth: tx(depth), uNoise: U.uNoise, uInvProj: { value: cam.projectionMatrixInverse }, uCamWorld: { value: cam.matrixWorld }, uCam: U.uCam, uTime: U.uTime, uFrame: { value: 0 }, uH: { value: new Array(LOBES.length).fill(0) }, uHeat: { value: 0 }, uL: { value: LOBES.map((l) => new THREE.Vector4(...l)) } };
  const mFire = pass(S.fireFrag, fireU, { LOBES: LOBES.length, STEPS: Q.steps, DT: Q.dt.toFixed(4), GAIN: '6.5' });
  const mBright = pass(S.brightFrag, { uScene: tx(rtScene.texture), uFire: tx(rtFire.texture), uTexel: v2() });
  const mDown = pass(S.downFrag, { uTex: tx(), uTexel: v2() }), mUp = pass(S.upFrag, { uTex: tx(), uAdd: tx(), uTexel: v2(), uMixK: { value: .9 } });
  const mFinal = pass(S.finalFrag, { uScene: tx(rtScene.texture), uFire: tx(rtFire.texture), uBloom: tx(up[0].texture), uNoise: U.uNoise, uFireTexel: v2(), uTime: U.uTime, uExp: { value: 1 }, uBloomK: { value: .05 }, uFade: { value: 1 }, uAspect: { value: 1 }, uFocus: { value: new THREE.Vector2(.5, .5) } });
  const blit = (m, rt) => { fs.material = m; renderer.setRenderTarget(rt); renderer.render(fsScene, fsCam); };

  let W = 1, Hh = 1, scale = 1, aspect = 1;
  function resize(w = canvas.clientWidth, h = canvas.clientHeight) {
    W = w; Hh = h; aspect = w / h;
    const dpr = Math.min(window.devicePixelRatio || 1, Q.dpr) * scale;
    const pw = Math.max(2, Math.round(w * dpr)), ph = Math.max(2, Math.round(h * dpr));
    renderer.setPixelRatio(1); renderer.setSize(pw, ph, false);
    rtScene.setSize(pw, ph); const fw = Math.max(2, Math.round(pw * Q.fire)), fh = Math.max(2, Math.round(ph * Q.fire)); rtFire.setSize(fw, fh);
    let bw = pw >> 1, bh = ph >> 1; for (let i = 0; i < NB; i++) { down[i].setSize(Math.max(2, bw), Math.max(2, bh)); up[i].setSize(Math.max(2, bw), Math.max(2, bh)); bw >>= 1; bh >>= 1; }
    mBright.uniforms.uTexel.value.set(1 / pw * 2, 1 / ph * 2); mFinal.uniforms.uFireTexel.value.set(1 / fw, 1 / fh); mFinal.uniforms.uAspect.value = aspect;
    sparkU.uRes.value.set(pw, ph); sparkU.uPx.value = ph * .011;
    cam.aspect = aspect;
  }

  const tgt = new THREE.Vector3(), tmp = new THREE.Vector3(), out = { flicker: 0, fire: 0, fx: .5, fy: .5, temp: 20, seconds: 0, exposure: 1 };
  const from = new THREE.Vector3(), up3 = new THREE.Vector3(0, 1, 0);
  let frame = 0;
  function pose(u, time) {
    const k = ss(.75, 1.15, aspect), a = CAM.tall(u).slice(), b = CAM.wide(u); const c = a.map((v, i) => lerp(v, b[i], k));
    cam.position.set(c[0], c[1], c[2]); tgt.set(c[3], c[4], c[5]);
    if (!reduced) { cam.position.x += Math.sin(time * .31) * .018; cam.position.y += Math.sin(time * .23 + 1) * .012; }
    cam.fov = c[6]; cam.lookAt(tgt); cam.updateProjectionMatrix(); const e = cam.projectionMatrix.elements; e[8] = -c[7]; e[9] = -c[8]; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); cam.updateMatrixWorld();
  }

  function update(u, time) {
    const calm = reduced ? .35 : 1; pose(u, time);
    const g = STATE.flame(u), f0 = flicker(time) * calm, f1 = flicker(time, 1) * calm, f2 = flicker(time * .35, 2) * calm;
    U.uTime.value = time;
    const A = Math.pow(g, 1.15) * (1 + .20 * f0), B = ss(.45, 1, g) * (1 + .30 * f1), em = STATE.ember(u);
    const strike = u > .38 && u < 1.1 ? STATE.match(u) : 0;
    U.uFire.value.set(A * .78 + strike * .035 * (1 + .2 * f0), B * .40, em * (.42 + .30 * g) * (1 + .07 * f2));
    U.uPAd.value.set(.45 * f1, .30 * f0, .40 * f2 + .15 * f1);
    U.uGlow.value = em * (1 + .08 * f2); U.uBurn.value = STATE.burn(u); U.uAmb.value = .0006;
    LOBES.forEach((l, i) => { const gi = clamp((g - [.20, .10, .30, .24, .0, .08][i]) / (1 - .30)); fireU.uH.value[i] = Math.pow(Math.min(gi, 1), .8) * l[4] * (1 + (.24 * n1(time * 1.35 + i * 13) + .12 * n1(time * 3.1 + i * 5)) * calm); });
    fireU.uHeat.value = g; fireU.uFrame.value = reduced ? 0 : frame % 32;
    sparkU.uAmt.value = reduced ? 0 : .06 + .55 * ss(.15, .9, g) * (u < 4.4 ? 1 : .5);
    // l'allumette entre par la bouche, touche le petit bois, se retire
    const mk = ss(.36, .60, u), mo = ss(.84, 1.06, u);
    tmp.set(-.95, .62, .28); from.set(.9, 1.15, 6.6); const p = matchU.uPos.value.copy(from).lerp(tmp, mk).lerp(from, mo);
    stick.visible = u > .36 && u < 1.06; stick.position.copy(p); stick.quaternion.setFromUnitVectors(up3, tmp.set(.30, .30, 1).normalize()); stick.material.uniforms.uL.value = 1;
    const catch_ = ss(.60, .70, u) * (1 - ss(.80, 1.02, u));
    matchU.uSize.value = stick.visible ? .50 + .55 * catch_ : 0; matchFlame.visible = stick.visible; matchU.uFlare.value = Math.exp(-Math.pow((u - .43) / .025, 2));
    // fumée, pizza
    for (const s of smokes) s.material.uniforms.uAmt.value = s.userData.k * (.004 + .018 * A + .02 * B) * (1 - .75 * ss(2.2, 2.45, u) * (1 - ss(4.1, 4.4, u)));
    pizza.update(u, time, { A, B, em, tintA: U.uTintA.value, tintE: U.uTintE.value, reduced }); steam.update(u, time, A);
    const x = STATE.exposure(u); mFinal.uniforms.uExp.value = x * 1.0;
    tmp.set(-1.7, .8, -.9).project(cam); out.fx = clamp(tmp.x * .5 + .5, -.3, 1.3); out.fy = clamp(.5 - tmp.y * .5, -.3, 1.3); mFinal.uniforms.uFocus.value.set(clamp(out.fx, .2, .8), clamp(1 - out.fy, .3, .7));
    out.flicker = f0; out.fire = g; out.ember = em; out.temp = STATE.temp(u); out.seconds = cookSeconds(u);
    return out;
  }
  function render() {
    frame++; sparkU.uRes.value.set(rtScene.width, rtScene.height);
    renderer.setRenderTarget(rtScene); renderer.clear(); renderer.render(scene, cam);
    blit(mFire, rtFire); blit(mBright, down[0]);
    for (let i = 1; i < NB; i++) { mDown.uniforms.uTex.value = down[i - 1].texture; mDown.uniforms.uTexel.value.set(1 / down[i - 1].width, 1 / down[i - 1].height); blit(mDown, down[i]); }
    let prev = down[NB - 1]; for (let i = NB - 2; i >= 0; i--) { mUp.uniforms.uTex.value = prev.texture; mUp.uniforms.uAdd.value = down[i].texture; mUp.uniforms.uTexel.value.set(.5 / prev.width, .5 / prev.height); blit(mUp, up[i]); prev = up[i]; }
    blit(mFinal, null);
  }
  return {
    ready: pizza.ready, renderer, cam, resize, update, render, tier: tierName, info: () => ({ w: rtScene.width, h: rtScene.height, fire: rtFire.width, scale }),
    burst(t) { sparkU.uBurst.value = 1; sparkU.uBurstT.value = t; },
    setScale(s) { s = clamp(s, .5, 1); if (Math.abs(s - scale) > .04) { scale = s; resize(W, Hh); } }, get scale() { return scale; },
  };
}
