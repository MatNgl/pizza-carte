// Small additions to MeshPhysicalMaterial: ingredient dimming, contact occlusion
// that follows the landing toppings, light diffusing in cheese and dough.
import * as THREE from 'three';

const DIM = /* glsl */`
  #include <opaque_fragment>
  {
    float g = dot( gl_FragColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, mix( vec3( g ), gl_FragColor.rgb, 0.55 ) * 0.3, uDim );
    gl_FragColor.rgb *= 1.0 + uGlow;
  }`;

/** soft = how much light wraps around the shadow edge, tint = colour it takes there */
const WRAP = /* glsl */`
  #include <lights_fragment_begin>
  #if NUM_DIR_LIGHTS > 0
  {
    vec3 L = directionalLights[ 0 ].direction;
    float nl = dot( geometryNormal, L );
    float w = max( 0.0, ( nl + uSoft ) / ( 1.0 + uSoft ) ) - max( 0.0, nl );
    float back = pow( max( 0.0, dot( geometryViewDir, - normalize( L + geometryNormal * 0.35 ) ) ), 3.0 );
    reflectedLight.directDiffuse += directionalLights[ 0 ].color * diffuseColor.rgb * uSoftTint * ( w * 0.32 + back * uSoft * 0.5 );
  }
  #endif`;

function common(shader, u) {
  Object.assign(shader.uniforms, u);
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', 'uniform float uDim; uniform float uGlow; uniform float uSoft; uniform vec3 uSoftTint;\nvoid main() {')
    .replace('#include <opaque_fragment>', DIM)
    .replace('#include <lights_fragment_begin>', WRAP);
}

const SOFT = {
  mozzarella: [0.3, '#fff0e0'], gorgonzola: [0.3, '#fff0dc'], goat_cheese: [0.3, '#fff4e6'], parmesan: [0.45, '#ffd89a'],
  basil: [0.45, '#b9e06a'], arugula: [0.45, '#b9e06a'], cherry_tomato: [0.4, '#ff6a3c'], pepper: [0.35, '#ff8a4a'],
  ham: [0.5, '#ffb09a'], prosciutto: [0.5, '#ff9a80'], red_onion: [0.45, '#ffb6cf'], tuna: [0.35, '#ffd9b8'],
  mushroom: [0.4, '#ffe6c4'], zucchini: [0.4, '#e8f0a0'], chili: [0.35, '#ff7a5a'], salami: [0.3, '#ff8a5e'],
  eggplant: [0.3, '#f0dca0'], olive: [0.12, '#ffd0a8'], caper: [0.3, '#d8dc8a'], truffle: [0.2, '#ffe0bc'],
};

/** Thin slices lie on an uneven cheese: they win over a base that pokes through by less than this. */
const PROUD = { salami: 0.03, ham: 0.022, prosciutto: 0.022, zucchini: 0.02, eggplant: 0.02, truffle: 0.016 };

/** The studio light of this scene lays a pinkish sheen on cured meat: less of it is reflected, colours untouched. */
const SHEEN = { salami: 0.55 };

export function toppingMaterial(source, model) {
  const m = source.clone();
  if (model === 'parmesan') m.shadowSide = THREE.BackSide; // grated, a thin open sheet: shading its every hole would look dirty
  const sheen = SHEEN[model];
  if (sheen) { m.clearcoat *= sheen; if (m.specularIntensity !== undefined) m.specularIntensity *= sheen; }
  const [soft, tint] = SOFT[model] ?? [0.2, '#ffd0a8'];
  const u = {
    uDim: { value: 0 }, uGlow: { value: 0 }, uSoft: { value: soft }, uSoftTint: { value: new THREE.Color(tint) },
    uProud: { value: PROUD[model] ?? 0.006 },
  };
  m.userData = { u };
  m.defines = { ...m.defines, WINDOW_CONTACT: '0.3' }; // the pizza has its own contact shadows
  m.onBeforeCompile = (s) => {
    common(s, u);
    // Only the depth moves, towards the eye: the picture itself is unchanged.
    s.vertexShader = s.vertexShader
      .replace('void main() {', 'uniform float uProud;\nvoid main() {')
      .replace('#include <project_vertex>', `#include <project_vertex>
  {
    vec4 near = projectionMatrix * vec4( mvPosition.xyz * ( 1.0 - uProud / length( mvPosition.xyz ) ), 1.0 );
    gl_Position.z = near.z / near.w * gl_Position.w;
  }`);
  };
  m.customProgramCacheKey = () => 'topping-2';
  return m;
}

export function baseMaterial(source, matrix, splat, contact) {
  const m = source.clone();
  const u = {
    uDim: { value: 0 }, uGlow: { value: 0 }, uSoft: { value: 0.35 }, uSoftTint: { value: new THREE.Color('#ffe8cf') },
    uSplat: { value: splat }, uContact: { value: contact }, uHasContact: { value: contact ? 1 : 0 },
    uToPizza: { value: matrix },
  };
  m.userData = { u };
  m.defines = { ...m.defines, WINDOW_CONTACT: contact ? '0.3' : '1.0' };
  m.onBeforeCompile = (s) => {
    common(s, u);
    s.vertexShader = s.vertexShader
      .replace('void main() {', 'uniform mat4 uToPizza; varying vec3 vPizza; varying vec2 vBaseUv;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vPizza = ( uToPizza * vec4( position, 1.0 ) ).xyz;\n  vBaseUv = uv;');
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', 'uniform sampler2D uSplat; uniform sampler2D uContact; uniform float uHasContact; varying vec3 vPizza; varying vec2 vBaseUv;\nvoid main() {')
      .replace('#include <aomap_fragment>', /* glsl */`
  #include <aomap_fragment>
  {
    // R: "something has landed around here", G: soft blob under each topping
    vec2 sp = texture2D( uSplat, vPizza.xz / 2.2 + 0.5 ).rg;
    float occ = mix( 1.0 - sp.g * 0.62, mix( 1.0, texture2D( uContact, vBaseUv ).r, sp.r ), uHasContact );
    occ = mix( 1.0, occ, step( 0.03, vPizza.y ) );
    vec3 warm = pow( vec3( max( occ, 0.02 ) ), vec3( 0.86, 1.08, 1.2 ) );
    reflectedLight.indirectDiffuse *= warm;
    reflectedLight.indirectSpecular *= occ * occ;
    reflectedLight.directDiffuse *= mix( vec3( 1.0 ), warm, 0.25 );
    reflectedLight.directSpecular *= occ;
  }`);
  };
  m.customProgramCacheKey = () => 'base-1';
  return m;
}

/** Top-down map of landed toppings, one quad per topping, MAX blended. */
export class ContactSplat {
  constructor(items) {
    this.target = new THREE.WebGLRenderTarget(256, 256, { depthBuffer: false });
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = items.length;
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(items.length * 4), 4); // x z rx rz
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(items.length * 2), 2); // yaw, amount
    this.b.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('a', this.a); g.setAttribute('b', this.b);
    this.material = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: `attribute vec4 a; attribute vec2 b; varying vec2 q; varying float v; varying vec2 r;
        void main(){ r=a.zw; v=b.y; q=position.xy*(a.zw+.12); float c=cos(b.x),s=sin(b.x);
        vec2 p=a.xy+vec2(c*q.x+s*q.y,-s*q.x+c*q.y); gl_Position=vec4(p/1.1,0.,1.); }`,
      fragmentShader: `varying vec2 q; varying float v; varying vec2 r;
        void main(){ float d=(length(q/r)-1.)*min(r.x,r.y); float reveal=1.-smoothstep(.02,.115,d); float occ=1.-smoothstep(-.45*min(r.x,r.y),.05,d);
        gl_FragColor=vec4(reveal*v,occ*v,0.,1.); }`,
    });
    this.scene = new THREE.Scene();
    const mesh = new THREE.Mesh(g, this.material); mesh.frustumCulled = false;
    this.scene.add(mesh);
    this.camera = new THREE.Camera();
    this.geometry = g;
    this.dirty = true;
  }
  render(renderer) {
    if (!this.dirty) return;
    this.dirty = false;
    this.b.needsUpdate = true;
    const prev = renderer.getRenderTarget();
    const auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(prev);
    renderer.shadowMap.autoUpdate = auto;
  }
  dispose() { this.target.dispose(); this.geometry.dispose(); this.material.dispose(); }
}
