import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PLATS_SITE, SITE, SUPPLEMENTS } from './src/carte.js';

const ici = (f) => resolve(import.meta.dirname, f), pub = (f) => ici(`public/${f}`);

// La recette vient de la banque : on refuse de construire un site auquel il manquerait un modèle, une pose, une ombre ou une image, ou dont la carte ne dit plus ce qu'il y a sur la pizza.
const banque = {
  name: 'banque', apply: 'build', // pas en développement : c'est là qu'on fait les images qui manquent
  buildStart() {
    const { recettes, sorties, supplements = {} } = JSON.parse(readFileSync(ici('aliments.json'))); const mal = [], attendus = new Set(Object.keys(sorties)); // sorties : tout ce que la banque a fourni, alternatives comprises
    for (const { id, ecrits, noms = {} } of SITE) {
      const r = recettes[id]; if (!r) { mal.push(`${id} n'a pas de recette dans aliments.json`); continue; }
      for (const f of [`models/base/${r.base}.glb`, `models/layouts/${id}.json`, `contact/${id}.webp`, ...r.ing.filter((i) => i.model).map((i) => `models/toppings/${i.model}.glb`), `img/${id}.webp`, `img/ronde-${id}.webp`]) attendus.add(f);
      if (supplements[id]) for (const i of r.ing) if (i.model && !noms[i.id] && !ecrits[i.id]) mal.push(`${id} : « ${i.label} » n'a pas de nom à lui dans src/carte.js (noms.${i.id})`);
      const dits = Object.keys(ecrits).flatMap((k) => k.split(' '));
      for (const i of r.ing) if (i.model && !dits.includes(i.id)) mal.push(`${id} : « ${i.label} » est sur la pizza mais pas écrit dans src/carte.js (ecrits.${i.id})`);
      for (const k of dits) if (!r.ing.some((i) => i.id === k)) mal.push(`${id} : src/carte.js écrit « ${k} », absent de la recette`);
    }
    for (const { id } of PLATS_SITE) { const r = recettes[id]; if (!r?.dish) { mal.push(`${id} n'est pas un plat de la banque`); continue; } for (const f of [`models/plats/${r.dish}.glb`, `img/${id}.webp`, `img/ronde-${id}.webp`]) attendus.add(f); }
    for (const [id, l] of Object.entries(supplements)) for (const i of l) { if (!SUPPLEMENTS[i.id]) mal.push(`${id} : le supplément « ${i.label} » n'a pas de nom dans src/carte.js (SUPPLEMENTS.${i.id})`); attendus.add(`models/toppings/${i.model}.glb`); }
    const manque = [...attendus].filter((f) => !existsSync(pub(f))); if (manque.length) mal.push(`fichiers absents de public : ${manque.join(', ')}`);
    if (mal.length) this.error(`La carte et la banque ne s'accordent plus.\n- ${mal.join('\n- ')}`);
  },
};

// L'image d'aperçu d'un lien partagé : son adresse change avec elle, car les messageries gardent longtemps l'ancienne. La construction échoue si elle manque.
const partage = { name: 'partage', transformIndexHtml: (html) => html.replace(/(img\/partage-\w+\.jpg)/g, (f) => `${f}?v=${createHash('sha1').update(readFileSync(pub(f))).digest('hex').slice(0, 8)}`) };

// Chemins relatifs : le site vit sous https://<compte>.github.io/pizza-carte/roue/. Deux pages, la roue et le catalogue ; commande.html renvoie vers la roue.
export default defineConfig({ base: './', server: { fs: { allow: ['..'] } }, plugins: [banque, partage], build: { target: 'es2022', chunkSizeWarningLimit: 900, rollupOptions: { input: ['index.html', 'catalogue.html', 'commande.html'].map(ici) } } });
