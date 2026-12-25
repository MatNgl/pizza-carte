// L'image de la caméra et, par-dessus, le plat posé sur la table avec son ombre. Tout est dessiné dans le même canevas.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export function creerScene(canvas) {
  const rendu = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); rendu.toneMapping = THREE.NeutralToneMapping; rendu.shadowMap.enabled = true; rendu.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, 0.02, 12); scene.background = new THREE.Color('#0b0a09');
  const pmrem = new THREE.PMREMGenerator(rendu); scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture; pmrem.dispose(); scene.environmentIntensity = 0.75;
  const cle = new THREE.DirectionalLight('#fff3e2', 1.7); cle.castShadow = true; cle.shadow.mapSize.set(1024, 1024); cle.shadow.radius = 5; cle.shadow.bias = -0.0004; Object.assign(cle.shadow.camera, { left: -0.32, right: 0.32, top: 0.32, bottom: -0.32, near: 0.2, far: 1.6 }); scene.add(cle, cle.target);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.ShadowMaterial({ opacity: 0.36 })); table.rotation.x = -Math.PI / 2; table.receiveShadow = true; const plat = new THREE.Group(); plat.visible = false; plat.add(table); scene.add(plat);
  let image = null, source = null, pinceau = null, corps = null, sale = { L: 1, H: 1 };
  return {
    plat, camera, canvas,
    async charger(url) {
      const { scene: g } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url); corps = g; const fines = Math.min(8, rendu.capabilities.getMaxAnisotropy());
      g.traverse((o) => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = !o.material.transparent; if (o.material.map) o.material.map.anisotropy = fines; if (o.material.transparent) o.material.depthWrite = false; }); plat.add(g); await rendu.compileAsync(scene, camera);
    },
    get corps() { return corps; },
    taille(L, H) { sale = { L, H }; rendu.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); rendu.setSize(L, H, false); camera.aspect = L / H; },
    /** f : la focale dans l'image de la caméra (l x h), agrandie pour couvrir l'écran. */
    cadrer(f, l, h) { const k = Math.max(sale.L / l, sale.H / h); camera.fov = 2 * Math.atan(sale.H / 2 / (f * k)) * 180 / Math.PI; camera.updateProjectionMatrix();
      if (image) { const rx = sale.L / (l * k), ry = sale.H / (h * k); image.repeat.set(rx, ry); image.offset.set((1 - rx) / 2, (1 - ry) / 2); } },
    /** La vidéo passe par un canevas : l'image suivie et l'image montrée sont ainsi la même, et le plat ne flotte pas. */
    fond(video) { const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; pinceau = c.getContext('2d', { alpha: false }); source = video; image?.dispose(); image = new THREE.CanvasTexture(c); image.colorSpace = THREE.SRGBColorSpace; image.generateMipmaps = false; image.minFilter = THREE.LinearFilter; scene.background = image; },
    /** clarte : la lumière moyenne de la pièce, 0 à 255 ; le plat s'y accorde un peu. */
    dessiner({ q, p }, clarte = 130) {
      if (image) { pinceau.drawImage(source, 0, 0, pinceau.canvas.width, pinceau.canvas.height); image.needsUpdate = true; } camera.quaternion.set(...q); camera.position.set(...p); const c = plat.position; cle.position.set(c.x - 0.42, 0.75, c.z - 0.36); cle.target.position.copy(c);
      rendu.toneMappingExposure += (Math.min(1.12, Math.max(0.55, 0.5 + clarte / 230)) - rendu.toneMappingExposure) * 0.06; rendu.render(scene, camera);
    },
    jeter() { rendu.dispose(); rendu.forceContextLoss(); },
  };
}
