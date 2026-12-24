// A round table under the pizza (style « Corso »), with its own soft shadow on whatever is behind the page.
import * as THREE from 'three';

export class Table {
  constructor(prop) {
    this.group = new THREE.Group();
    this.top = prop.scene; this.group.add(this.top); // turns with the pizza; the shadow stays where the light puts it
    const box = new THREE.Box3().setFromObject(prop.scene);
    this.radius = box.max.x - 0.03;
    // Drawn before everything and without depth: a tilted pizza may dip under the top.
    prop.scene.traverse((o) => { if (o.isMesh) { o.frustumCulled = false; o.renderOrder = -20; o.material.depthWrite = false; } });
    this.shade = new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      transparent: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false, depthTest: false, toneMapped: false,
      uniforms: { R: { value: this.radius } },
      vertexShader: 'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `uniform float R; varying vec2 p; void main(){ float d=length(p-vec2(.16,.2)); float a=.42*(1.-smoothstep(R*.8,R*1.34,d));
        a+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.007*step(.002,a); a=max(a,0.); gl_FragColor=vec4(vec3(.01,.03,.02)*a,a); }`,
    }));
    this.shade.position.y = -0.35; this.shade.renderOrder = -30; this.shade.frustumCulled = false;
    this.group.add(this.shade);
  }
  dispose() { this.group.removeFromParent(); this.shade.geometry.dispose(); this.shade.material.dispose(); }
}
