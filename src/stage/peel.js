// The baker's peel that comes to fetch a pizza. One for the whole stage: it is
// driven by the 'exit' channel of the pizza it carries and hidden the rest of the time.
import * as THREE from 'three';

/** Height of the blade under a pizza, and direction of the handle: to the right, a little towards the viewer. */
export const BLADE = 0.055;
export const PEEL_ANGLE = 0.17;

export class Peel {
  constructor(prop) {
    this.s = { away: 9, y: 0, tilt: 0, visible: 0 };
    this.owner = null;
    this.textures = prop.textures;
    this.group = new THREE.Group();
    this.group.rotation.order = 'YZX';
    this.group.add(prop.scene);
    // Drawn before the pizzas and without depth: the blade is thicker than the middle of a pizza,
    // it must stay under it in every position. For the same reason it casts no shadow by itself.
    prop.scene.traverse((o) => { if (o.isMesh) { o.receiveShadow = true; o.frustumCulled = false; o.renderOrder = -5; o.material.depthWrite = false; } });
    // Soft contact shadow of the pizza on the wood, clipped by the outline of the blade.
    this.u = { at: { value: new THREE.Vector3(9, 0, 0) } };
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.36).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      depthWrite: false, depthTest: false, toneMapped: false, uniforms: this.u,
      vertexShader: 'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform vec3 at; varying vec2 p; void main(){ float d=max(length(p-at.xy)-.93,0.);
        vec2 q=vec2(p.x<0.?p.x/1.22:p.x/1.05,p.y/1.12); float in_=1.-smoothstep(.93,.99,p.x<0.?pow(pow(abs(q.x),2.4)+pow(abs(q.y),2.4),.4167):max(abs(q.y),q.x*.9));
        float a=(exp(-d*15.)*.6+exp(-d*5.)*.22)*exp(-at.z*14.)*in_; gl_FragColor=vec4(.12,.05,.02,a); }`,
    }));
    this.shade.position.y = BLADE + 0.002;
    this.shade.renderOrder = -4;
    this.group.add(this.shade);
    this.update();
  }

  /** Where the middle of the blade is, on the table. */
  get x() { return Math.cos(PEEL_ANGLE) * this.s.away; }
  get z() { return Math.sin(PEEL_ANGLE) * this.s.away; }

  update() {
    const { s, group } = this;
    group.visible = s.visible > 0;
    if (!group.visible) return;
    group.position.set(this.x, s.y, this.z);
    group.rotation.set(0, -PEEL_ANGLE, s.tilt);
    const p = this.owner?.s;
    if (!p) { this.u.at.value.set(9, 0, 9); return; }
    // the pizza in the frame of the blade
    const dx = p.x - this.x; const dz = p.z - this.z; const c = Math.cos(PEEL_ANGLE); const n = Math.sin(PEEL_ANGLE);
    this.u.at.value.set(c * dx + n * dz, -n * dx + c * dz, Math.max(0, p.y - s.y - BLADE));
  }

  dispose() { this.group.removeFromParent(); this.shade.geometry.dispose(); this.shade.material.dispose(); }
}
