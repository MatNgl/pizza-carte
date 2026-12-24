# Brace Viva : la carte en 3D

Site vitrine d'une pizzeria au feu de bois **fictive** : huit pizzas modélisées dans Blender, à regarder sur place ou en carton à emporter.

**En ligne : https://matngl.github.io/pizza-carte/**

## Lancer le site

```bash
npm ci
npm run dev      # développement
npm run build    # version finale dans dist/
```

Chaque envoi sur `main` met le site en ligne (GitHub Actions).

## Modifier la carte

Noms, prix, ingrédients et couleurs : `src/data/pizzas.js`.

## Refaire les pizzas dans Blender

```bash
scripts/atelier/installer.sh                                  # installe Blender et décode les modèles
/home/user/bl/venv/bin/python blender/assemble.py regina      # repose les ingrédients d'une pizza
/home/user/bl/venv/bin/python blender/assemble.py regina --still   # et recalcule son image de secours
```

- `blender/base.py` : pâtes ; `veg.py` : légumes et herbes ; `deli.py` : viandes et fromages ; `box.py` : carton.
- `src/stage/` : moteur 3D (three.js) ; `src/ui/` : interface.
- `docs/CONTRACT.md` : conventions de travail et budgets de poids.

## Le catalogue de styles

`index.html` présente quatre styles, une bande chacun. Tous partagent les mêmes pizzas, la même scène 3D et la même carte (`src/data/pizzas.js`).

| Style | Page | Ce qui le distingue |
|---|---|---|
| Brace Viva | `brace-viva.html` | Une couleur par pizza, lettres géantes, ingrédients qui tombent |
| Nerofumo | `nerofumo.html` | Noir sobre ; la pelle apporte la pizza, puis son nom apparaît |
| Corso | `corso.html` | Table de terrazzo sur les pavés, plaque émaillée ; même service à la pelle |
| Giro | `giro.html` | La carte est une roue que l'on tourne du pouce |

- Chaque style a trois vues : la pizza seule, la vue classique, la carte entière. Un geste n'avance jamais que d'une vue.
- Nouveau style « à la pelle » : une feuille CSS et quelques lignes dans `src/vetrina/` (modèle : `nerofumo.js`), une page HTML, une entrée dans `vite.config.js`, une bande dans `index.html`.
- La scène accepte `change` (`drop`, `serve`, `swing`), `look` (lumière, ombre) et `props` (pelle, carton, table).
- Accessoires Blender : `blender/peel.py noir`, `blender/table.py`, `blender/box.py nerofumo|corso|giro`. Vues du dessus : `scripts/dessus.cjs` puis `blender/dessus_webp.py`.

## La commande en ligne

L'onglet « La commande » de l'accueil ouvre `commande.html#<style>` : même parcours dans les quatre styles (`src/commande/`).

- Carte, fiche en 3D (retirer un ingrédient l'enlève de la pizza), panier, livraison ou à emporter, coordonnées, confirmation.
- Prix, frais et délais : `src/commande/cart.js` (`DELIVERY`, `PICKUP`) et `TAKEAWAY_DISCOUNT` dans `src/data/pizzas.js`.
- Prototype : rien n'est envoyé. Le panier est gardé sur l'appareil, les coordonnées jamais.
- Images des cartons : `scripts/cartons.cjs` puis `blender/cartons_webp.py`.

## Les familles de la carte (Brace Viva)

`src/data/carte.js` range les produits par famille. Une famille vide ne s'affiche pas ; une carte d'une seule famille n'a ni écran de familles ni bouton pour en changer.

- **Pizza** : une pâte et des garnitures, dans `pizzas.js`.
- **Plat** : un seul modèle, `public/models/plats/<dish>.glb` (Y vers le haut, dessous à y = 0, centré, 1 unité = 16 cm). Il est servi à l'assiette : ni pelle, ni carton, ni couches.
- Images d'un plat : `scripts/dessus.cjs` puis `blender/dessus_webp.py` (vues du dessus), et avec `'&incline'` puis `blender/fixe_webp.py` (appareils sans 3D).
