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
