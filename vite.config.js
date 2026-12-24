import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { existsSync } from 'node:fs';

const page = (f) => resolve(import.meta.dirname, f);
const pages = { carte: 'index.html', restaurant: 'restaurant.html', avancement: 'avancement.html', brace: 'brace-viva.html', nerofumo: 'nerofumo.html', corso: 'corso.html', giro: 'giro.html', commande: 'commande.html' };

// base relative : le site fonctionne sous https://<user>.github.io/<repo>/
export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    rollupOptions: {
      input: Object.fromEntries(
        Object.entries(pages).filter(([, f]) => existsSync(page(f))).map(([k, f]) => [k, page(f)]),
      ),
    },
  },
});
