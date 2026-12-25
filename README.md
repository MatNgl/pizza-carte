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

Prix, textes et couleurs : `src/data/pizzas.js` et `src/data/carte.js`. La recette (nom, pâte, ingrédients) vient de la banque, par `aliments.json` : elle ne se corrige que là-bas.

## Les modèles 3D

Ils viennent de la banque [blender-aliments](https://github.com/MatNgl/blender-aliments) : on les modifie là-bas, jamais ici. `aliments.json` dit lesquels sont utilisés, et dans quelle version.

```bash
node ../blender-aliments/outils/prendre.mjs . --verifie   # ce qui a changé dans la banque
node ../blender-aliments/outils/prendre.mjs .             # mettre à jour
```

Un modèle ou une image remplacés changent d'adresse tout seuls. La construction s'arrête si un fichier attendu par une recette manque. Après une mise à jour, `scripts/decors.sh` refait les images propres au site : cartons, table de Corso, et aperçus des liens partagés (`scripts/partage.html`, une image par page).

Chaque pizza a une référence et cinq alternatives. Le visiteur en voit une, tirée à son arrivée (`src/data/versions.js`) ; les images fixes et la commande montrent la référence.

 La page `banque/` est une copie en ligne de celle de la banque, pour consulter tous les modèles.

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

## La commande en ligne

L'onglet « La commande » de l'accueil ouvre `commande.html#<style>` : même parcours dans les quatre styles (`src/commande/`).

- Toutes les familles de `src/data/carte.js` s'y trouvent, avec des onglets dans l'en-tête et un seul panier.
- Carte, fiche en 3D (retirer un ingrédient l'enlève de la pizza), panier, livraison ou à emporter, coordonnées, confirmation.
- Prix, frais et délais : `src/commande/cart.js` (`DELIVERY`, `PICKUP`) et `TAKEAWAY_DISCOUNT` dans `src/data/pizzas.js`.
- Prototype : rien n'est envoyé. Le panier est gardé sur l'appareil, les coordonnées jamais.
- Images des cartons : `scripts/decors.sh`.

## Les familles de la carte

`src/data/carte.js` range les produits par famille. Une famille vide ne s'affiche pas ; une carte d'une seule famille n'a ni écran de familles ni bouton pour en changer.

Chaque style ouvre sur ses familles, à sa façon : bandes de couleur (Brace Viva, `src/ui/families.js`), plats dans la pénombre (Nerofumo), plaques de rue (Corso), roue (Giro). Ces trois derniers partagent `src/vetrina/families.js` ; seule leur feuille de style change.

- **Pizza** : une pâte et des garnitures, dans `pizzas.js`.
- **Plat** : un seul modèle, `public/models/plats/<dish>.glb` (Y vers le haut, dessous à y = 0, centré, 1 unité = 16 cm). Il est servi à l'assiette : ni pelle, ni carton, ni couches.
- Photos des produits : elles viennent de la banque, avec les modèles (`"images": true` dans `aliments.json`).

## Les ombres

`src/stage/light.js` et `src/stage/materials.js` sont des copies de la banque (`src/light.js`, `src/materials.js`) : ne pas les modifier ici, et les recopier en même temps que les photos, sinon la photo et la 3D ne se confondent plus. L’ombre sur la table (`Ground`, dans `src/stage/fx.js`) appartient au site : elle suit la même fenêtre (`SOURCE`) et le profil réel de chaque plat, mesuré au chargement (`outline`, dans `src/stage/assets.js`).

L’ombre est la légère, celle de la banque par défaut. Ne jamais passer `soft: true` à `Lighting` : l’ombre douce fait saccader les téléphones, puis leur fait perdre la carte graphique.

Quand un téléphone manque de mémoire, il réinitialise sa carte graphique et vide les images déjà lues : la pâte devenait noire. `#recover`, dans `core.js`, relit alors tout, en plus léger, et remontre le même produit.

## Les boissons, de face

Vue de dessus, une boisson ne se reconnaît pas. Avec `face: true` dans `src/data/carte.js`, elle est montrée de face partout : `public/img/face`, photographiée par la scène du site (`scripts/face.cjs`, lancé par `scripts/decors.sh`) sous l’angle même où la 3D la présente (`FACE`, dans `src/stage/camera.js`). Après un changement de modèle de boisson, relancer `scripts/decors.sh` ; pour une nouvelle boisson, l’ajouter aussi à la liste dans ce script.

## La pizza à la carte

Dans la commande, « Personnaliser » retire ou ajoute des ingrédients. Tout vient de la banque (`"perso": true` dans `aliments.json`) : les quatre suppléments de chaque pizza, leur place, l’endroit où les autres pièces se posent quand un ingrédient part, et une ombre par ingrédient. Le site garde les prix et les noms courts (`src/commande/choix.js`).

- `A_LA_CARTE`, dans `src/data/pizzas.js`, dit quelles pizzas proposent des suppléments. Les autres gardent le retrait seul.
- Dans la scène : `compose({ without, plus })` change la pizza (le dernier appel gagne), `photo(côté)` la photographie de dessus pour le panier. Après une panne graphique, la composition revient.

