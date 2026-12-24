import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const page = (f) => resolve(import.meta.dirname, f);
const pages = { carte: 'index.html', restaurant: 'restaurant.html', avancement: 'avancement.html', brace: 'brace-viva.html', nerofumo: 'nerofumo.html', corso: 'corso.html', giro: 'giro.html', commande: 'commande.html' };

// empreinte de chaque image fixe : son adresse change dès que le fichier change
const pub = (f) => page(`public/${f}`);
const images = Object.fromEntries(['img', 'img/dessus', 'img/cartons', 'partage'].flatMap((d) => readdirSync(pub(d)).filter((f) => /\.(webp|jpg)$/.test(f)).map((f) => `${d}/${f}`))
  .map((f) => [f, createHash('sha1').update(readFileSync(pub(f))).digest('hex').slice(0, 8)]));

// la recette vient de la banque : on refuse de construire un site auquel il manquerait un modèle, une pose ou une image
const banque = {
  name: 'banque',
  buildStart() {
    const { recettes } = JSON.parse(readFileSync(page('aliments.json')));
    const attendus = Object.entries(recettes).flatMap(([id, r]) => [`img/${id}.webp`, `img/dessus/${id}.webp`, `img/dessus/${id}-s.webp`,
      ...(r.dish ? [`models/plats/${r.dish}.glb`] : [`models/base/${r.base}.glb`, `models/layouts/${id}.json`, ...r.ing.filter((i) => i.model).map((i) => `models/toppings/${i.model}.glb`)])]);
    const manque = [...new Set(attendus)].filter((f) => !existsSync(pub(f)));
    if (manque.length) this.error(`aliments.json attend des fichiers absents de public : ${manque.join(', ')}`);
  },
  // une image d’aperçu qui change prend une nouvelle adresse : les messageries gardent l’ancienne en mémoire
  transformIndexHtml: (html) => html.replace(/(\.\/|\/pizza-carte\/)((?:img|partage)\/[\w/-]+\.(?:webp|jpg))/g, (tout, base, f) => (images[f] ? `${base}${f}?v=${images[f]}` : tout)),
};

// base relative : le site fonctionne sous https://<user>.github.io/<repo>/
export default defineConfig({
  base: './',
  plugins: [banque],
  define: { __IMAGES__: JSON.stringify(images) },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: Object.fromEntries(
        Object.entries(pages).filter(([, f]) => existsSync(page(f))).map(([k, f]) => [k, page(f)]),
      ),
    },
  },
});
