// Ground shadow, steam and flour. Everything outputs premultiplied alpha so it
// composites correctly over whatever CSS colour is behind the canvas.
import * as THREE from 'three';
import { SOURCE } from './light.js';
import { rng, TAU, tileNoise } from './util.js';

const PREMUL = {
  transparent: true, depthWrite: false, toneMapped: false,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
};

export function noiseTexture() {
  const N = 128; const ch = [1, 2, 3, 4].map((i) => tileNoise(N, i < 3 ? 4 : 8, i < 3 ? 2 : 4, 'fx' + i));
  // Half floats: with 8 bits the wisps show the quantisation steps as kinks.
  const d = new Uint16Array(N * N * 4);
  for (let i = 0; i < N * N; i++) for (let k = 0; k < 4; k++) d[i * 4 + k] = THREE.DataUtils.toHalfFloat(ch[k][i]);
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** Outline of a pizza, dough on the table. foot: radius that touches ; cast: height, radius, opacity of what stops the light. */
const PIZZA = { foot: 0.93, wide: 1, stem: 0, cast: [[0.03, 0.96, 1], [0.08, 1, 1], [0.12, 1, 1], [0.12, 1, 1], [0.12, 1, 1]] };
/** Shadow catcher computed from the shapes themselves: no shadow map, no noise, any softness.
 *  Same window as light.js: the blur grows with the distance (SOURCE), the foot is dark, the far end is light. */
export class Ground {
  static MAX = 4; static CAST = 5;
  constructor() {
    const M = Ground.MAX; const N = Ground.CAST;
    this.u = {
      uTint: { value: new THREE.Color('#200500') },
      uL: { value: new THREE.Vector2(0.5, 0.5) },          // shadow offset per unit of height
      uDisc: { value: Array.from({ length: M }, () => new THREE.Vector4(0, 0, 0, 0)) },   // x z height strength
      uFoot: { value: Array.from({ length: M }, () => new THREE.Vector4(1, 1, 0, 2)) },   // radius on the table, widest radius, height of a stem, how far the shadow goes
      uCast: { value: Array.from({ length: M * N }, () => new THREE.Vector3(0, 0, 0)) },  // height, radius, opacity
      uDrink: { value: Array.from({ length: M }, () => new THREE.Vector3(0, 0, 0)) },     // light that goes through a drink
      uBox: { value: Array.from({ length: M }, () => new THREE.Vector4(0, 0, 0, 0)) },    // x z yaw strength
      uHalf: { value: new THREE.Vector3(1.1, 1.1, 0.3) },
      uPeel: { value: new THREE.Vector4(0, 0, 0, 0) },     // x z yaw strength
      uPeelY: { value: 0 },
      uEdge: { value: 99 },                                // radius of the table: nothing is cast beyond
    };
    this.material = new THREE.ShaderMaterial({
      ...PREMUL, transparent: false, uniforms: this.u, // drawn first: a tilted pizza dipping under the table must not be shaded
      vertexShader: 'varying vec2 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xz; gl_Position=projectionMatrix*viewMatrix*p; }',
      fragmentShader: /* glsl */`
        uniform vec3 uTint; uniform vec2 uL; uniform vec4 uDisc[${M}]; uniform vec4 uFoot[${M}]; uniform vec3 uCast[${M * N}]; uniform vec3 uDrink[${M}]; uniform vec4 uBox[${M}]; uniform vec3 uHalf; uniform vec4 uPeel; uniform float uPeelY; uniform float uEdge; varying vec2 w;
        float soft(float d,float r){ return 1.-smoothstep(-r,r,d); }
        float boxd(vec2 p){ vec2 q=abs(p)-uHalf.xy+.03; return length(max(q,0.))+min(max(q.x,q.y),0.)-.03; }
        float peeld(vec2 q){ vec2 a=abs(q-vec2(-.12,0.))-vec2(1.1,1.12)+.55; vec2 h=abs(q-vec2(3.3,0.))-vec2(2.03,.17);
          return min(length(max(a,0.))+min(max(a.x,a.y),0.)-.55,max(h.x,h.y)); }
        void main(){
          float keep=1.; vec3 glow=vec3(0.);
          if(uPeel.w>0.){
            float c=cos(uPeel.z),s=sin(uPeel.z); vec2 p=w-uPeel.xy; float h=uPeelY; vec2 q=p+uL*(h+.04);
            float direct=soft(peeld(vec2(c*q.x-s*q.y,s*q.x+c*q.y)),.03+h*.4); float e=max(peeld(vec2(c*p.x-s*p.y,s*p.x+c*p.y)),0.);
            keep*=1.-uPeel.w*(1.-(1.-direct*.42/(1.+h))*(1.-exp(-e*(16./(1.+h*7.)))*exp(-h*3.)*.45)*(1.-soft(e,.45+h*.4)*.18));
          }
          for(int i=0;i<${M};i++){
            vec4 d=uDisc[i];
            if(d.w>0.&&length(w-d.xy)<uFoot[i].w+d.z*2.){
              float h=d.z; vec4 f=uFoot[i]; vec2 p=w-d.xy; float l=length(p);
              float direct=0.; float through=0.;
              for(int k=0;k<${N};k++){ // half the width of the window, seen along the ray that comes down to the table
                vec3 c=uCast[i*${N}+k]; float y=h+c.x; float v=soft(length(p+uL*y)-c.y,.03+y*${(SOURCE / 2 / Math.sin(0.86) * 1.35).toFixed(3)});
                direct=max(direct,v*c.z*mix(.44,.30,smoothstep(0.,.75,y))); through=max(through,v*c.z);
              }
              if(f.z>0.){ float t=clamp(dot(-p,uL)/(dot(uL,uL)*f.z),0.,1.); direct=max(direct,soft(length(p+uL*f.z*t)-.022,.015+.10*t)*mix(.5,.2,t)); }
              float e=max(l-f.x,0.); // from the foot: very dark where it touches, lighter as the gap opens
              float broad=smoothstep(.75,.95,f.x/f.y); // a board or a dough touches the table up to its edge: a thin line, fainter on the side of the light
              float contact=exp(-e*(mix(8.,15.,broad)/(1.+h*7.)))*exp(-h*3.2)*(1.-broad*.6*(.5+.5*dot(p,uL)/max(l*length(uL),1e-4)));
              float ambient=soft(l-f.y*.98,.42+h*.4)*exp(-h*1.1);
              if(f.z>0.){ contact=exp(-abs(l-f.x)*26.)*exp(-h*3.2)*.5; ambient*=.35; } // the foot of a glass is clear and thin
              float dark=d.w*(1.-(1.-direct)*(1.-contact*.66)*(1.-ambient*.22));
              keep*=1.-dark; glow+=uDrink[i]*through*through*d.w;
            }
            vec4 b=uBox[i];
            if(b.w>0.){
              float c=cos(b.z),s=sin(b.z); vec2 p=w-b.xy; float direct=0.;
              for(int k=0;k<4;k++){ float t=(float(k)+.5)/4.; vec2 q=p+uL*uHalf.z*t; q=vec2(c*q.x-s*q.y,s*q.x+c*q.y); direct=max(direct,soft(boxd(q),.02+.13*t)*(1.-.2*t)); }
              vec2 q=vec2(c*p.x-s*p.y,s*p.x+c*p.y); float e=boxd(q);
              keep*=1.-b.w*(1.-(1.-direct*.5)*(1.-exp(-max(e,0.)*11.)*.5)*(1.-soft(e,.6)*.24));
            }
          }
          float a=(1.-keep)*(1.-smoothstep(3.,5.5,length(w)))*(1.-smoothstep(uEdge-.012,uEdge,length(w)));
          a+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.007*step(.002,a); // no banding on flat colours
          a=max(a,0.); gl_FragColor=vec4(uTint*a+glow*a,a);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), this.material);
    this.mesh.position.y = -0.002;
    this.mesh.renderOrder = -10;
    this.mesh.frustumCulled = false;
  }
  setLight(key) { const p = key.position; this.u.uL.value.set(p.x / p.y, p.z / p.y); }
  update(actors, peel, tint) {
    const on = peel?.s.visible > 0;
    this.u.uPeel.value.set(on ? peel.x : 0, on ? peel.z : 0, on ? peel.group.rotation.y : 0, on ? 1 : 0);
    this.u.uPeelY.value = on ? Math.max(0, peel.s.y) : 0;
    const { uDisc, uFoot, uCast, uDrink, uBox, uHalf } = this.u;
    for (let i = 0; i < Ground.MAX; i++) {
      const a = actors[i]; const s = a?.s;
      const on = a && s.visible > 0.001;
      uDisc.value[i].set(s?.x ?? 0, s?.z ?? 0, Math.max(0, s?.y ?? 0), on ? s.ground * Math.min(1, s.visible) * (1 - s.inBox) : 0);
      if (a) {
        const o = a.bundle.base.outline ?? PIZZA; const k = s.scale;
        uFoot.value[i].set(o.foot * k, o.wide * k, o.stem * k, (o.wide + 0.9 + o.cast.at(-1)[0] * 1.2) * k);
        o.cast.forEach(([y, r, c], j) => uCast.value[i * Ground.CAST + j].set(y * k, r * k, c));
        const c = a.pizza.through ? (a.through ??= new THREE.Color(a.pizza.through).convertLinearToSRGB()) : null;
        const m = 0.3 * Math.min(1, 2.2 * Math.sqrt(0.3 * tint.r + 0.6 * tint.g + 0.1 * tint.b)); // a dark table sends little back
        uDrink.value[i].set((c?.r ?? 0) * m, (c?.g ?? 0) * m, (c?.b ?? 0) * m);
      }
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
      // spread across the pizza, mostly over its far half so the food stays clear
      const k = (i + 0.5) / count;
      a.push((((i * 0.618) % 1) - 0.5) * 1.25, -0.62 + 0.55 * k * r(), 0.42 + r() * 0.22, 1.0 + r() * 0.6);
      b.push(r() * 7, r() * 7, 0.8 + r() * 0.5, r());
    }
    g.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(a), 4));
    g.setAttribute('b', new THREE.InstancedBufferAttribute(new Float32Array(b), 4));
    this.u = { uTime: { value: 0 }, uAmount: { value: 0 }, uNoise: { value: noise }, uAt: { value: new THREE.Vector3() }, uLit: { value: new THREE.Color('#fff6ea') } };
    this.material = new THREE.ShaderMaterial({
      ...PREMUL, uniforms: this.u, side: THREE.DoubleSide,
      vertexShader: `attribute vec4 a; attribute vec4 b; uniform vec3 uAt; varying vec3 vq; varying vec4 vb;
        void main(){ ${billboard}
          float spread=.55+.6*position.y; vq=vec3(position.x*spread,position.y,spread); vb=b; vec3 p=uAt+vec3(a.x,.06,a.y)+right*position.x*a.z*spread+vec3(0.,position.y*a.w,0.);
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: /* glsl */`uniform float uTime,uAmount; uniform sampler2D uNoise; uniform vec3 uLit; varying vec3 vq; varying vec4 vb;
        // A sheet of vapour seen edge on: one crisp side, one that trails off.
        float veil(float x,float w,float side){ x*=side; return smoothstep(-.8*w,.5*w,x)*exp(-max(x,0.)/w); }
        void main(){
          vec2 q=vec2(vq.x/vq.z,vq.y); // the sprite widens upwards: undo it per pixel
          float t=uTime*vb.z; float y=q.y;
          // rising flow, two octaves, the second carried by the first
          vec2 n1=texture2D(uNoise,vec2(q.x*.07+vb.x,y*.20-t*.050)).rg-.5;
          vec2 n2=texture2D(uNoise,vec2(q.x*.22+n1.y*.4+vb.y,y*.42-t*.105)).gr-.5;
          // the path itself is a sum of travelling waves: always smooth, never kinked
          float bend=pow(y+.02,.8)*(.30*sin(y*2.3-t*.50+vb.x*2.)+.15*sin(y*4.9-t*.92+vb.y*2.)+.05*sin(y*9.5-t*1.7+vb.x*5.))+n1.x*.5*y;
          float w=.05+.22*y*y+.10*y;
          float s1=vb.w<.5?1.:-1.;
          float a=veil(q.x+bend+.10,w,s1);
          float b=veil(q.x+bend*1.3+.18*y*sin(y*3.1-t*.4+vb.y)-.16,w*.8,-s1);
          float fine=texture2D(uNoise,vec2((q.x+bend)*.8+vb.y,y*.45-t*.13)).a;
          float d=(a+b*.7)*smoothstep(.22,.72,fine+.12);
          float env=smoothstep(.02,.3,y)*(1.-smoothstep(.45,1.,y+n2.y*.35))*(1.-smoothstep(.7,1.,abs(q.x)));
          float life=.55+.45*sin(t*.5+vb.w*6.28);
          float al=clamp(d*env*life*uAmount*.5,0.,.6);
          float lit=clamp(.8+n2.x*1.2-b*.25,0.,1.);
          vec3 c=mix(vec3(.72,.72,.75),uLit,lit);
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
  constructor(noise, puffs = 84, grains = 70) {
    const n = puffs + grains; const r = rng('flour'); const a = []; const b = [];
    for (let i = 0; i < n; i++) {
      const grain = i >= puffs;
      const an = (i / (grain ? grains : puffs)) * TAU * (grain ? 7 : 1) + r() * 0.4;
      a.push(an, grain ? 0.95 : 1.03 + r() * 0.05, grain ? 0.12 + r() * 0.42 : 0.04 + r() * 0.17, grain ? 0.3 + r() * 0.8 : 0.02 + r() * 0.07);
      b.push(r() * 5, r() * 5, grain ? 0.003 + r() * 0.006 : 0.05 + r() * 0.075, grain ? 1 : 0);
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
          float life=b.w>.5 ? 1.-smoothstep(.55,1.15,t) : exp(-t*3.4)*smoothstep(0.,.06,t);
          vA=life; vec3 p=vec3(cos(a.x)*r,y,sin(a.x)*r)+(right*position.x*1.5+up*position.y)*s;
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: `uniform float uAge; uniform sampler2D uNoise; varying vec2 q; varying vec4 vb; varying float vA;
        void main(){ float r=length(q); float al;
          if(vb.w>.5) al=(1.-smoothstep(.5,1.,r))*vA*.8;
          else { float n=texture2D(uNoise,q*.12+vb.xy-vec2(0.,uAge*.06)).r; float m=texture2D(uNoise,q*.3+vb.yx).a;
            al=smoothstep(.38,1.05,n*.45+m*.6+(1.-r)*.35)*(1.-smoothstep(.2,1.,r))*vA*.6; }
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
