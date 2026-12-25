// Lumière de table : une grande fenêtre en haut à gauche, un réflecteur en bas à droite. Elle ne tourne jamais.
import * as THREE from 'three';

/** Pièce miniature dont on tire les reflets. Unités libres ; y vers le haut, z vers le bas de l'écran. */
function studio() {
  const s = new THREE.Scene();
  const degrade = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, toneMapped: false,
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; void main(){ vec3 n = normalize(d);
      float haut = smoothstep(-.35, 1., n.y); float cote = dot(n, normalize(vec3(-.7, .35, -.6))) * .5 + .5;
      vec3 c = mix(vec3(.16, .13, .12), vec3(.52, .52, .56), haut) * mix(.45, 1.35, cote * cote);
      gl_FragColor = vec4(c, 1.); }`,
  });
  s.add(new THREE.Mesh(new THREE.SphereGeometry(30, 32, 16), degrade));
  const panneau = (l, h, x, y, z, couleur, force) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(l, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(couleur).multiplyScalar(force), side: THREE.DoubleSide, toneMapped: false }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) panneau(2.6, 2.6, -5.4 + dx * 1.45, 8.2, -5.0 + dz * 1.45, '#fffaf0', 15); // fenêtre à quatre carreaux
  panneau(9, 3, 8, 5, 7, '#ffdfb8', 1.6);   // réflecteur
  panneau(2, 9, 10, 4, -4, '#fff0dc', 2.4); // liseré
  return s;
}

export function creerLumiere(renderer, scene, { ombre }) {
  const s = studio();
  let env = null;
  const cuire = () => { const pmrem = new THREE.PMREMGenerator(renderer); env = pmrem.fromScene(s, 0.02, 0.1, 60); pmrem.dispose(); scene.environment = env.texture; }; // neuf à chaque fois : après une panne, rien d'ancien ne sert
  cuire();
  scene.environmentIntensity = 0.62;

  const cle = new THREE.DirectionalLight('#fff4e4', 2.7);
  cle.position.set(-3.6, 5.4, -3.4);
  cle.castShadow = true;
  cle.shadow.mapSize.setScalar(ombre);
  cle.shadow.bias = -0.0005; cle.shadow.normalBias = 0.006; cle.shadow.radius = 8; // un bord doux, au même coût
  const rebond = new THREE.DirectionalLight('#ffd9b4', 0.35);
  rebond.position.set(4, 3, 4);
  scene.add(cle, cle.target, rebond); cle.shadow.camera.up.set(0, 0, -1); // la carte d'ombre s'aligne sur la rangée : sinon elle coupe l'ombre des voisines
  /** Zone couverte par l'ombre : ce que l'écran montre, rien de plus. */
  const couvrir = (demi) => {
    const c = cle.shadow.camera; const h = 1.05 + 0.26 * demi;
    c.left = -demi; c.right = demi; c.top = h; c.bottom = -h; c.near = 4; c.far = 11;
    c.updateProjectionMatrix();
  };
  couvrir(1.4);
  /** Force et chaleur changent d'un style à l'autre ; la direction, jamais. */
  const regler = (r) => { scene.environmentIntensity = r.env; cle.intensity = r.cle; cle.color.set(r.teinte); rebond.intensity = r.rebond; };
  /** Après une réinitialisation de la carte graphique : reflets et carte d'ombre refaits de zéro. */
  const renaitre = () => { cle.shadow.map = null; cuire(); };
  return { cle, rebond, couvrir, renaitre, regler };
}
