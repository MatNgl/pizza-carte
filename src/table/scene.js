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
  const tenu = new THREE.Group(), penche = new THREE.Quaternion(), tour = new THREE.Quaternion(), axe = new THREE.Vector3(), haut = new THREE.Vector3(0, 1, 0), boite = new THREE.Vector3(); plat.add(tenu); // le plat tourne autour de son milieu
  let regle = null;
  let image = null, source = null, pinceau = null, corps = null, sale = { L: 1, H: 1 };
  return {
    plat, camera, canvas,
    async charger(url) {
      const { scene: g } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(url); corps = g; const fines = Math.min(8, rendu.capabilities.getMaxAnisotropy());
      g.traverse((o) => { if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = !o.material.transparent; if (o.material.map) o.material.map.anisotropy = fines; if (o.material.transparent) o.material.depthWrite = false; }); const b = new THREE.Box3().setFromObject(g); b.getSize(boite); const c = b.getCenter(new THREE.Vector3()); g.position.set(-c.x, -c.y, -c.z); tenu.add(g); await rendu.compileAsync(scene, camera);
    },
    get corps() { return corps; }, get boite() { return boite; },
    /** cap : tourné sur lui-même ; pente : penché vers nous (l'axe suit la droite de l'écran) ; leve : au-dessus de la table, en mètres. */
    tenir({ cap, pente, axe: a, k, leve }) {
      const r = Math.max(boite.x, boite.z) / 2, s = Math.abs(Math.sin(pente)); tenu.quaternion.copy(penche.setFromAxisAngle(axe.set(a[0], 0, a[1]), pente)).multiply(tour.setFromAxisAngle(haut, cap)); tenu.scale.setScalar(k); tenu.position.y = leve + k * (r * s + boite.y / 2 * Math.abs(Math.cos(pente)));
    },
    /** Un mètre de couturière posé devant le plat : la preuve de sa taille. */
    mesurer(texte, encre = '#fff') {
      const l = Math.max(boite.x, boite.z), c = document.createElement('canvas'); c.width = 1024; c.height = 200; const x = c.getContext('2d'); x.strokeStyle = x.fillStyle = encre; x.shadowColor = 'rgb(0 0 0 / .75)'; x.shadowBlur = 9; x.lineWidth = 7; x.beginPath(); x.moveTo(8, 44); x.lineTo(1016, 44); x.moveTo(8, 12); x.lineTo(8, 76); x.moveTo(1016, 12); x.lineTo(1016, 76); x.stroke();
      const n = Math.round(l * 100); x.lineWidth = 3; for (let i = 1; i < n; i++) { const u = 8 + 1008 * i / n; x.beginPath(); x.moveTo(u, 44); x.lineTo(u, i % 5 ? 56 : 68); x.stroke(); } x.font = "700 84px 'Hanken Grotesk Variable', sans-serif"; x.textAlign = 'center'; x.fillText(texte, 512, 172);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; regle = new THREE.Mesh(new THREE.PlaneGeometry(l, l * 200 / 1024), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, opacity: 0 })); regle.rotation.order = 'YXZ'; plat.add(regle);
    },
    /** La règle se met entre nous et le plat, et s'efface peu à peu. */
    montrerRegle(opacite, face) { if (!regle) return; const m = regle.material; m.opacity += (opacite - m.opacity) * 0.12; regle.visible = m.opacity > 0.01; const d = Math.max(boite.x, boite.z) * 0.5 + 0.05; regle.position.set(Math.sin(face) * d, 0.002, Math.cos(face) * d); regle.rotation.set(-Math.PI / 2, face, 0); },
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
