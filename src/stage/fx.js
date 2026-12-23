// Ground shadow, steam and flour. Everything outputs premultiplied alpha so it
// composites correctly over whatever CSS colour is behind the canvas.
import * as THREE from 'three';
import { rng, TAU, tileNoise } from './util.js';

const PREMUL = {
  transparent: true, depthWrite: false, toneMapped: false,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};

export function noiseTexture() {
  const N = 128; const ch = [1, 2, 3, 4].map((i) => tileNoise(N, i < 3 ? 4 : 8, 4, 'fx' + i));
  const d = new Uint8Array(N * N * 4);
  for (let i = 0; i < N * N; i++) for (let k = 0; k < 4; k++) d[i * 4 + k] = 255 * ch[k][i];
  const t = new THREE.DataTexture(d, N, N);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** Shadow catcher computed from the shapes themselves: no shadow map, no noise, any softness. */
export class Ground {
  static MAX = 4;
  constructor() {
    const M = Ground.MAX;
    this.u = {
      uTint: { value: new THREE.Color('#200500') },
      uL: { value: new THREE.Vector2(0.5, 0.5) },          // shadow offset per unit of height
      uDisc: { value: Array.from({ length: M }, () => new THREE.Vector4(0, 0, 0, 0)) },   // x z height strength
      uRad: { value: new Float32Array(M) },
      uBox: { value: Array.from({ length: M }, () => new THREE.Vector4(0, 0, 0, 0)) },    // x z yaw strength
      uHalf: { value: new THREE.Vector3(1.1, 1.1, 0.3) },
    };
    this.material = new THREE.ShaderMaterial({
      ...PREMUL, uniforms: this.u,
      vertexShader: 'varying vec2 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xz; gl_Position=projectionMatrix*viewMatrix*p; }',
      fragmentShader: /* glsl */`
        uniform vec3 uTint; uniform vec2 uL; uniform vec4 uDisc[${M}]; uniform float uRad[${M}]; uniform vec4 uBox[${M}]; uniform vec3 uHalf; varying vec2 w;
        float soft(float d,float r){ return 1.-smoothstep(-r,r,d); }
        float boxd(vec2 p){ vec2 q=abs(p)-uHalf.xy+.03; return length(max(q,0.))+min(max(q.x,q.y),0.)-.03; }
        void main(){
          float keep=1.;
          for(int i=0;i<${M};i++){
            vec4 d=uDisc[i];
            if(d.w>0.){
              float R=uRad[i]; float h=d.z;
              float direct=0.;
              for(int k=0;k<3;k++){ float t=(float(k)+.5)/3.; direct=max(direct,soft(length(w-d.xy+uL*(h+.15*t))-R,.03+h*.38+.09*t)*(1.-.28*t)); }
              float e=max(length(w-d.xy)-(R-.07),0.);
              float contact=exp(-e*(13./(1.+h*7.)))*exp(-h*3.2)*soft(length(w-d.xy)-R-.5,.5);
              float ambient=soft(length(w-d.xy)-R*.98,.55+h*.4)*exp(-h*1.1);
              keep*=1.-d.w*(1.-(1.-direct*.50/(1.+h*1.1))*(1.-contact*.55)*(1.-ambient*.26));
            }
            vec4 b=uBox[i];
            if(b.w>0.){
              float c=cos(b.z),s=sin(b.z); vec2 p=w-b.xy; float direct=0.;
              for(int k=0;k<4;k++){ float t=(float(k)+.5)/4.; vec2 q=p+uL*uHalf.z*t; q=vec2(c*q.x-s*q.y,s*q.x+c*q.y); direct=max(direct,soft(boxd(q),.02+.13*t)*(1.-.2*t)); }
              vec2 q=vec2(c*p.x-s*p.y,s*p.x+c*p.y); float e=boxd(q);
              keep*=1.-b.w*(1.-(1.-direct*.5)*(1.-exp(-max(e,0.)*11.)*.5)*(1.-soft(e,.6)*.24));
            }
          }
          float a=(1.-keep)*(1.-smoothstep(3.,5.5,length(w)));
          gl_FragColor=vec4(uTint*a,a);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), this.material);
    this.mesh.position.y = -0.002;
    this.mesh.renderOrder = -10;
    this.mesh.frustumCulled = false;
  }
  setLight(key) { const p = key.position; this.u.uL.value.set(p.x / p.y, p.z / p.y); }
  update(actors) {
    const { uDisc, uRad, uBox, uHalf } = this.u;
    for (let i = 0; i < Ground.MAX; i++) {
      const a = actors[i]; const s = a?.s;
      const on = a && s.visible > 0.001;
      uDisc.value[i].set(s?.x ?? 0, s?.z ?? 0, Math.max(0, s?.y ?? 0), on ? s.ground * Math.min(1, s.visible) * (1 - s.inBox) : 0);
      uRad.value[i] = 1.0 * (s?.scale ?? 1);
      const box = a?.box; const bon = box && s.boxVisible > 0.001;
      uBox.value[i].set(s?.boxX ?? 0, s?.boxZ ?? 0, bon ? box.group.rotation.y : 0, bon ? s.boxVisible : 0);
      if (bon) uHalf.value.set(box.width / 2, box.depth / 2, box.height);
    }
  }
  dispose() { this.mesh.geometry.dispose(); this.material.dispose(); }
}

const billboard = /* glsl */`
  vec3 right=vec3(viewMatrix[0][0],viewMatrix[1][0],viewMatrix[2][0]);`;

export class Steam {
  constructor(noise, count = 7) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.instanceCount = count;
    const r = rng('steam'); const a = []; const b = [];
    for (let i = 0; i < count; i++) {
      const an = (i / count) * TAU * 2.4; const d = 0.12 + 0.5 * Math.sqrt((i + 0.5) / count);
      a.push(Math.cos(an) * d, Math.sin(an) * d, 0.5 + r() * 0.25, 1.15 + r() * 0.75);
      b.push(r() * 7, r() * 7, 0.8 + r() * 0.5, r());
    }
    g.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(a), 4));
    g.setAttribute('b', new THREE.InstancedBufferAttribute(new Float32Array(b), 4));
    this.u = { uTime: { value: 0 }, uAmount: { value: 0 }, uNoise: { value: noise }, uAt: { value: new THREE.Vector3() }, uLit: { value: new THREE.Color('#fff6ea') } };
    this.material = new THREE.ShaderMaterial({
      ...PREMUL, uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 a; attribute vec4 b; uniform vec3 uAt; varying vec2 q; varying vec4 vb;
        void main(){ ${billboard}
          q=position.xy; vb=b; vec3 p=uAt+vec3(a.x,.06,a.y)+right*position.x*a.z*(.55+.6*position.y)+vec3(0.,position.y*a.w,0.);
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: /* glsl */`uniform float uTime,uAmount; uniform sampler2D uNoise; uniform vec3 uLit; varying vec2 q; varying vec4 vb;
        void main(){
          float t=uTime*vb.z; float y=q.y;
          // two octaves of a rising flow bend the coordinates before the density is read
          vec2 n1=texture2D(uNoise,vec2(q.x*.13+vb.x,y*.22-t*.045)).rg-.5;
          vec2 n2=texture2D(uNoise,vec2(q.x*.3+n1.y*.5+vb.y,y*.5-t*.10)).gr-.5;
          float x=q.x+(n1.x*2.6+n2.x*1.1)*pow(y,.75)+sin(y*4.-t*.7+vb.x)*.10*y;
          float sheet=texture2D(uNoise,vec2(x*.42+vb.y,y*.24-t*.085)).b;
          float fine=texture2D(uNoise,vec2(x*1.05+n2.y*.6,y*.5-t*.15+vb.x)).a;
          float ridge=1.-abs(sheet*2.-1.); ridge=pow(clamp(ridge,0.,1.),5.);   // thin folded veils
          float body=smoothstep(.42,.78,sheet*.65+fine*.45);
          float d=(ridge*.75+body*.5)*(.45+fine*.9);
          float env=smoothstep(0.,.22,y)*(1.-smoothstep(.38,.98,y+n2.y*.3))*(1.-smoothstep(.35,.95,abs(x*.8)))*(1.-smoothstep(.72,1.,abs(q.x)));
          float life=.6+.4*sin(t*.55+vb.w*6.28);
          float al=clamp(d*env*life*uAmount*.42,0.,.7);
          // lit from the back left; the thick parts shade themselves a little
          float lit=clamp(.72+n2.x*1.3+(.5-fine)*.5,0.,1.);
          vec3 c=mix(vec3(.70,.70,.73),uLit,lit);
          gl_FragColor=vec4(c*al,al); }`,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 20;
  }
  update(time, amount, at) {
    this.mesh.visible = amount > 0.004;
    this.u.uTime.value = time; this.u.uAmount.value = amount; this.u.uAt.value.copy(at);
  }
  dispose() { this.mesh.geometry.dispose(); this.material.dispose(); }
}

/** Puff of flour pushed out by the landing base. age is in seconds, < 0 = off. */
export class Flour {
  constructor(noise, puffs = 40, grains = 70) {
    const n = puffs + grains; const r = rng('flour'); const a = []; const b = [];
    for (let i = 0; i < n; i++) {
      const grain = i >= puffs;
      const an = (i / (grain ? grains : puffs)) * TAU * (grain ? 7 : 1) + r() * 0.4;
      a.push(an, 0.86 + r() * 0.14, grain ? 0.35 + r() * 1.1 : 0.3 + r() * 0.75, grain ? 0.4 + r() * 1.3 : 0.12 + r() * 0.34);
      b.push(r() * 5, r() * 5, grain ? 0.004 + r() * 0.008 : 0.16 + r() * 0.2, grain ? 1 : 0);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
    g.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(a), 4));
    g.setAttribute('b', new THREE.InstancedBufferAttribute(new Float32Array(b), 4));
    this.u = { uAge: { value: 0 }, uNoise: { value: noise } };
    this.material = new THREE.ShaderMaterial({
      ...PREMUL, uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 a; attribute vec4 b; uniform float uAge; varying vec2 q; varying vec4 vb; varying float vA;
        void main(){ q=position.xy; vb=b; float t=uAge; ${billboard}
          vec3 up=vec3(viewMatrix[0][1],viewMatrix[1][1],viewMatrix[2][1]);
          float push=1.-exp(-t*mix(4.2,3.,b.w)); float r=a.y+a.z*push*mix(.62,1.,b.w);
          float y=b.w>.5 ? max(.004,a.w*t-2.6*t*t) : .02+a.w*(1.-exp(-t*2.6));
          float s=b.z*(b.w>.5 ? 1. : .5+1.5*push);
          float life=b.w>.5 ? 1.-smoothstep(.55,1.15,t) : exp(-t*2.5)*smoothstep(0.,.07,t);
          vA=life; vec3 p=vec3(cos(a.x)*r,y,sin(a.x)*r)+(right*position.x*1.5+up*position.y)*s;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float uAge; uniform sampler2D uNoise; varying vec2 q; varying vec4 vb; varying float vA;
        void main(){ float r=length(q); float al;
          if(vb.w>.5) al=(1.-smoothstep(.5,1.,r))*vA*.8;
          else { float n=texture2D(uNoise,q*.16+vb.xy-vec2(0.,uAge*.06)).r; float m=texture2D(uNoise,q*.4+vb.yx).a;
            al=smoothstep(.36,.8,n*.75+m*.4+(1.-r)*.32)*(1.-smoothstep(.35,1.,r))*vA*.5; }
          gl_FragColor=vec4(vec3(.99,.965,.92)*al,al); }`,
    });
    this.mesh = new THREE.Mesh(g, this.material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 15; this.mesh.visible = false;
  }
  update(age) { this.mesh.visible = age > 0 && age < 1.9; this.u.uAge.value = Math.max(0, age); }
  dispose() { this.mesh.geometry.dispose(); this.material.dispose(); }
}

/** Last draw of the frame: multiplies the whole image, alpha included (reduced-motion crossfade). */
export class Fade {
  constructor() {
    this.material = new THREE.ShaderMaterial({
      uniforms: { a: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.SrcAlphaFactor,
      vertexShader: 'void main(){ gl_Position=vec4(position.xy*2.,0.,1.); }', fragmentShader: 'uniform float a; void main(){ gl_FragColor=vec4(0.,0.,0.,a); }',
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1000; this.mesh.visible = false;
  }
  set(v) { this.mesh.visible = v < 0.999; this.material.uniforms.a.value = v; }
  dispose() { this.mesh.geometry.dispose(); this.material.dispose(); }
}
