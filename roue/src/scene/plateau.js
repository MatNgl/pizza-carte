// Le plateau de la vue détaillée : le dessin de l'assiette, posé à plat sous la pizza, et l'ombre que la pizza y jette. Deux places : la pizza qui part et celle qui arrive.
import * as THREE from 'three';
const GARDES = 3; // dessins gardés en mémoire : la pizza et ses voisines
export function creerPlateau(scene, renderer) {
  const forme = new THREE.CircleGeometry(1.5, 128), images = new Map(); let visible = true;
  const places = [0, 1].map(() => {
    const groupe = new THREE.Group();
    const dessin = new THREE.Mesh(forme, new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false, depthWrite: false })); dessin.renderOrder = -2;
    const ombre = new THREE.Mesh(forme, new THREE.ShadowMaterial({ opacity: 0.34, transparent: true, depthWrite: false })); ombre.receiveShadow = true; ombre.renderOrder = -1;
    dessin.rotation.x = ombre.rotation.x = -Math.PI / 2; dessin.position.y = ombre.position.y = -0.012; groupe.add(dessin); scene.add(groupe, ombre); return { groupe, dessin, ombre };
  });
  return {
    /** Le dessin est prêt à servir : rien à faire pendant un geste. */
    async preparer(adresse) {
      const deja = images.get(adresse); if (deja) { images.delete(adresse); images.set(adresse, deja); return; }
      const im = new Image(); im.src = adresse; await im.decode(); if (images.has(adresse)) return; const c = document.createElement('canvas'); c.width = c.height = 1024; c.getContext('2d').drawImage(im, 0, 0, 1024, 1024);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; renderer.initTexture(t); images.set(adresse, t);
      for (const [a, vieux] of images) { if (images.size <= GARDES) break; if (places.some((p) => p.dessin.material.map === vieux)) continue; images.delete(a); vieux.dispose(); }
    },
    pret: (adresse) => images.has(adresse),
    /** Panne graphique : les anciens dessins n'existent plus, il n'y a rien à rendre. */
    oublier() { images.clear(); for (const p of places) p.dessin.material.map = null; },
    /** Sans l'assiette, pour une photo. */
    montrer(oui) { visible = oui; for (const p of places) p.groupe.visible = p.ombre.visible = oui && p.la; },
    /** liste : [{ adresse, x (en rayons), angle }], deux au plus. */
    poser(liste) {
      places.forEach((p, i) => {
        const v = liste[i]; p.la = !!v; p.groupe.visible = p.ombre.visible = visible && p.la; if (!v) return;
        p.groupe.position.x = p.ombre.position.x = v.x; p.groupe.rotation.y = v.angle; const t = images.get(v.adresse) ?? null, m = p.dessin.material; if (m.map !== t) { if (!m.map !== !t) m.needsUpdate = true; m.map = t; } p.dessin.visible = !!t;
      });
    },
  };
}
