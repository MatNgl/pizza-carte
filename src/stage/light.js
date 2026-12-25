// Lighting: a small room HDRI (window light) with two soft boxes added, a warm
// key light for the shadows, a rim light, and the page colour bounced from below.
import * as THREE from 'three';

// ---- Window shadow ---------------------------------------------------------
// The key light is a window, not a point: a round source SOURCE wide (diameter / distance). Two shadow maps are drawn from it: the lit faces
// (what is in the shadow) and the hidden faces (where the food ends above the plate, so how far it is from the point that receives its shadow).
// That distance drives everything: at the foot the shadow is sharp and dark, further away it widens, lightens and warms up.
// No noise pattern: the samples are fixed, nothing shimmers when the product turns. Uses THREE.BasicShadowMap (raw depths).
export const SOURCE = 0.24;
const NEAR = 1, FAR = 11, RANGE = FAR - NEAR;
const windowShadow = (search, blur) => /* glsl */`
  vec3 windowContact = vec3( 1.0 ); // what is left of the light of the room next to the food
  vec2 windowSample( int i, int n ) {
    float r = sqrt( ( float( i ) + 0.5 ) / float( n ) ), t = float( i ) * 2.399963229728653;
    return vec2( cos( t ), sin( t ) ) * r;
  }
  // share of light at uv for a point at depth z: four texels compared, then interpolated
  float windowCompare( sampler2D map, vec2 size, vec2 uv, float z ) {
    vec2 p = uv * size - 0.5, f = fract( p ); ivec2 i = ivec2( floor( p ) ), m = ivec2( size ) - 1;
    vec4 d = vec4( texelFetch( map, clamp( i, ivec2( 0 ), m ), 0 ).r, texelFetch( map, clamp( i + ivec2( 1, 0 ), ivec2( 0 ), m ), 0 ).r,
      texelFetch( map, clamp( i + ivec2( 0, 1 ), ivec2( 0 ), m ), 0 ).r, texelFetch( map, clamp( i + 1, ivec2( 0 ), m ), 0 ).r );
    vec4 s = step( vec4( z ), d );
    return mix( mix( s.x, s.y, f.x ), mix( s.z, s.w, f.x ), f.y );
  }
  // n, l: normal of the receiving surface and direction of the light, in view space. radius = SOURCE / 2 * depth range / width of the map
  vec3 windowShadow( sampler2D map, vec2 size, float intensity, float bias, float radius, vec4 coord, vec3 n, vec3 l ) {
    coord.xyz /= coord.w;
    if ( radius == 0.0 || coord.x <= 0.0 || coord.x >= 1.0 || coord.y <= 0.0 || coord.y >= 1.0 || coord.z > 1.0 ) return vec3( 1.0 );
    if ( dot( n, l ) < - 0.02 ) return vec3( 0.0 ); // turned away from the window
    // depth of the receiving plane around the point: a tilted plate must not shade itself under a wide blur
    vec3 ax = normalize( cross( normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ), l ) ), ay = cross( l, ax );
    vec2 slope = vec2( dot( n, ax ), dot( n, ay ) ) / max( dot( n, l ), 0.2 ) * ( ${(SOURCE / 2).toFixed(4)} / radius );
    float z = coord.z + bias, reach = radius * 0.036, sum = 0.0, all = 0.0;
    for ( int i = 0; i < ${search}; i ++ ) {
      vec2 q = windowSample( i, ${search} ), o = q * reach;
      float at = z + dot( slope, o ), top = at - texture2D( map, coord.xy + o ).r, end = top;
      #if NUM_DIR_LIGHT_SHADOWS > 1
        end = at - texture2D( directionalShadowMap[ 1 ], coord.xy + o ).r;
        if ( end < - 0.0008 ) end = top; // no hidden face there
      #endif
      end = clamp( end, 0.0, top );
      // the nearest food counts most
      float w = smoothstep( 0.0, 0.0006, top ) * ( 1.02 - dot( q, q ) ) / ( ( end + 0.0025 ) * ( end + 0.0025 ) );
      sum += w * end; all += w;
    }
    if ( all < 0.0001 ) return vec3( 1.0 );
    float gap = sum / all, blur = clamp( radius * gap, 1.3 / size.x, reach ), lit = 0.0;
    for ( int i = 0; i < ${blur}; i ++ ) { vec2 o = windowSample( i, ${blur} ) * blur; lit += windowCompare( map, size, coord.xy + o, z + dot( slope, o ) ); }
    float shade = ( 1.0 - lit / float( ${blur} ) ) * intensity, away = gap * ${RANGE.toFixed(1)};
    // next to the food, the food hides the room too (nothing to add on a side that already turns away from the window)
    windowContact = 1.0 - shade * smoothstep( 0.12, 0.55, dot( n, l ) ) * ( 0.10 + 0.42 * exp( - away / 0.075 ) ) * vec3( 0.88, 1.0, 1.12 );
    // further away, the room and the warm light that comes back from the plate fill the shadow
    return mix( vec3( 1.0 ), vec3( 0.40, 0.32, 0.22 ) * smoothstep( 0.02, 0.40, away ), shade );
  }
  // for THREE.ShadowMaterial, on a horizontal ground
  float getShadow( sampler2D map, vec2 size, float intensity, float bias, float radius, vec4 coord ) {
    #if NUM_DIR_LIGHTS > 0
      return windowShadow( map, size, intensity, bias, radius, coord, normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ), directionalLights[ 0 ].direction ).g;
    #else
      return 1.0;
    #endif
  }
`;
let installed = false;
/** three.js builds its lit materials from these texts; only the branch of BasicShadowMap is changed. */
function install(search, blur) {
  if (installed) return;
  const C = THREE.ShaderChunk, line = C.lights_fragment_begin.split('\n').find((l) => l.includes('getShadow( directionalShadowMap[ i ]')), at = C.shadowmap_pars_fragment.lastIndexOf('float getShadow( sampler2D shadowMap');
  const soft = line?.replace('getShadow(', 'windowShadow(').replace(/vDirectionalShadowCoord\[ i \] \) : 1\.0;/, 'vDirectionalShadowCoord[ i ], nonPerturbedNormal, directLight.direction ) : vec3( 1.0 );');
  if (at < 0 || !soft?.endsWith('vec3( 1.0 );')) { console.warn('light.js: this version of three.js has other shadow shaders, the window shadow is off'); return; }
  const basic = '#if ! defined( SHADOWMAP_TYPE_PCF ) && ! defined( SHADOWMAP_TYPE_VSM )';
  C.shadowmap_pars_fragment = C.shadowmap_pars_fragment.slice(0, at) + windowShadow(search, blur) + C.shadowmap_pars_fragment.slice(at).replace('getShadow(', 'hardShadow(');
  C.lights_fragment_begin = C.lights_fragment_begin.replace(line, () => `${basic}\n${soft}\n#else\n${line}\n#endif`);
  // WINDOW_CONTACT: how much a material takes of it, see materials.js. Only the materials that define it get this code: the others (MeshBasicMaterial...) have no shadow map to read.
  C.aomap_fragment += `\n#if defined( WINDOW_CONTACT ) && defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\n${basic}\n  { vec3 c = mix( vec3( 1.0 ), windowContact, WINDOW_CONTACT ); reflectedLight.indirectDiffuse *= c; reflectedLight.indirectSpecular *= c; }\n#endif\n#endif\n`;
  installed = true;
}

export class Lighting {
  /** The light shadow, with a softened edge, is the one of every site and of the pictures. soft: true asks for the window shadow: never on a phone (page jerks, then black pizzas on an iPhone). fine: more samples for it. */
  constructor(renderer, scene, { shadowSize, look = {}, soft = false, fine = false }) {
    this.renderer = renderer; this.scene = scene; this.look = look; this.soft = soft;
    if (soft) install(fine ? 64 : 20, fine ? 160 : 32);
    renderer.shadowMap.type = soft ? THREE.BasicShadowMap : THREE.PCFShadowMap;
    this.key = new THREE.DirectionalLight(look.keyColor ?? '#fff7ee', look.key ?? 3.1);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(shadowSize, shadowSize);
    this.key.shadow.radius = 8;
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.005;
    this.rim = new THREE.DirectionalLight(look.rimColor ?? '#ffe4c8', look.rim ?? 0.8);
    this.rim.position.set(2.6, 1.5, -3);
    this.bounce = new THREE.HemisphereLight('#000000', '#b8321f', look.bounce ?? 0.6);
    scene.add(this.key, this.key.target, this.rim, this.bounce);
    if (soft) {
      // second map, same place, gives no light: the hidden faces. Radius 0 tells the shader to skip it.
      this.back = new THREE.DirectionalLight('#000000', 0); this.back.castShadow = true; this.back.shadow.mapSize.set(shadowSize, shadowSize); this.back.shadow.radius = 0;
      scene.add(this.back, this.back.target);
      const own = new WeakMap(), faces = (light, side) => {
        const { shadow } = light, update = shadow.updateMatrices;
        shadow.updateMatrices = (l) => {
          scene.traverse((o) => { if (o.castShadow && o.material) for (const m of [o.material].flat()) { if (!own.has(m)) own.set(m, m.shadowSide); m.shadowSide = own.get(m) ?? side(m); } });
          update.call(shadow, l);
        };
      };
      faces(this.key, (m) => m.side); faces(this.back, () => THREE.BackSide);
    }
    this.setSide(0, 1.45);
  }

  /** side 0: light from the back left (table). 1: from the left (open box: the lid must not shade). */
  setSide(side, extent) {
    const az = THREE.MathUtils.lerp(-2.45, -1.35, side); // angle around Y, 0 = towards the viewer
    const el = 0.86;
    this.key.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(6);
    this.back?.position.copy(this.key.position);
    if (this.extent !== extent) {
      this.extent = extent;
      for (const light of [this.key, this.back]) if (light) {
        const c = light.shadow.camera;
        c.left = c.bottom = -extent; c.right = c.top = extent; c.near = NEAR; c.far = FAR;
        c.updateProjectionMatrix();
      }
      if (this.soft) this.key.shadow.radius = SOURCE / 2 * RANGE / (2 * extent);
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

  dispose() { this.env?.dispose(); this.key.dispose(); this.back?.dispose(); this.rim.dispose(); this.bounce.dispose(); this.image?.close?.(); }
}
