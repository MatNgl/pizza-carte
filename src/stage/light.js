// Lighting: a small room HDRI (window light) with two soft boxes added, a warm
// key light for the shadows, a rim light, and the page colour bounced from below.
import * as THREE from 'three';

export class Lighting {
  constructor(renderer, scene, { shadowSize, look = {} }) {
    this.renderer = renderer; this.scene = scene; this.look = look;
    this.key = new THREE.DirectionalLight(look.keyColor ?? '#fff7ee', look.key ?? 3.1);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(shadowSize, shadowSize);
    this.key.shadow.radius = 2.2;
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.005;
    this.rim = new THREE.DirectionalLight(look.rimColor ?? '#ffe4c8', look.rim ?? 0.8);
    this.rim.position.set(2.6, 1.5, -3);
    this.bounce = new THREE.HemisphereLight('#000000', '#b8321f', look.bounce ?? 0.6);
    scene.add(this.key, this.key.target, this.rim, this.bounce);
    this.setSide(0, 1.45);
  }

  /** side 0: light from the back left (table). 1: from the left (open box: the lid must not shade). */
  setSide(side, extent) {
    const az = THREE.MathUtils.lerp(-2.45, -1.35, side); // angle around Y, 0 = towards the viewer
    const el = 0.86;
    this.key.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(6);
    const c = this.key.shadow.camera;
    if (this.extent !== extent) {
      this.extent = extent;
      c.left = c.bottom = -extent; c.right = c.top = extent; c.near = 1; c.far = 11;
      c.updateProjectionMatrix();
    }
  }

  async load(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error('environment: HTTP ' + res.status);
    this.image = await createImageBitmap(await res.blob(), { colorSpaceConversion: 'none' });
    this.build();
  }

  build() {
    const room = new THREE.Scene();
    const tex = new THREE.Texture(this.image);
    tex.flipY = false; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.wrapS = THREE.RepeatWrapping; tex.needsUpdate = true;
    // public/hdri/*.webp stores (radiance / 16) ^ (1/4)
    const sky = new THREE.Mesh(new THREE.SphereGeometry(20, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: { t: { value: tex }, turn: { value: 0.03 } },
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform sampler2D t; uniform float turn; varying vec3 d; void main(){ vec3 n=normalize(d);
        vec2 uv=vec2(atan(n.z,n.x)/6.2831853+.5+turn, .5-asin(clamp(n.y,-1.,1.))/3.14159265);
        vec3 c=textureLod(t,uv,0.).rgb; c*=c; c*=c; gl_FragColor=vec4(c*16.*vec3(1.,.985,.96),1.); }`,
    }));
    room.add(sky);
    const panel = (w, h, x, y, z, color, k) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide, toneMapped: false }));
      m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
    };
    panel(5.5, 3.6, -4.2, 8.6, -7.6, '#fffaf2', 26); // window, back left, at the mirror angle of the camera: glossy streaks
    panel(1.6, 7, 8, 4, -6, '#ffdcb8', 6);     // strip, back right
    panel(9, 9, 2, 12, 5, '#fff6ea', 0.9);     // weak overhead fill
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const rt = pmrem.fromScene(room, 0, 0.1, 60);
    this.env?.dispose();
    this.env = rt;
    this.scene.environment = rt.texture;
    this.scene.environmentIntensity = this.look.env ?? 0.5;
    pmrem.dispose(); tex.dispose();
    room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  }

  dispose() { this.env?.dispose(); this.key.dispose(); this.rim.dispose(); this.bounce.dispose(); this.image?.close?.(); }
}
