# Pizza Carte : la carte d'un restaurant en 3D

Prototype pour montrer à des restaurateurs ce qu'on peut faire de leur carte : des plats modélisés dans Blender, onze styles présentés dans trois collections, et la commande en ligne dans chacun. Les restaurants sont **fictifs**.

| Collection | L'idée | Styles | Dossier |
|---|---|---|---|
| **En scène** | Un plat à la fois, en grand | Brace Viva, Nerofumo, Corso, Giro | racine du projet, `src/` |
| **La roue** | Les pizzas roulent d'un écran à l'autre | Controra, Ruzzola, Lido, Lume, Nebbia, Tovaglia, Flipper | `roue/index.html` ([README](roue/README.md)) |
| **Vue de haut** | Les pizzas défilent, vues de haut | les sept mêmes | `roue/catalogue.html` |

Sous chaque collection, l'accueil propose « Carte » (la carte au restaurant) ou « Commande » (la commande en ligne). Le choix passe d'une collection à l'autre par l'adresse : `#carte` ou `#commande`.

**En commun** : les prix (`src/commun/prix.js`) et le panier (`src/commun/panier.js`). Un plat ajouté dans un style se retrouve dans les dix autres, au même prix.

**Séparé** : En scène d'un côté, La roue et Vue de haut de l'autre, ont chacun leur moteur 3D et ses modèles. La roue garde plusieurs pizzas en mémoire, donc un format plus léger (KTX2) ; En scène n'en montre qu'une, en webp. Une page ne charge jamais que son moteur.

**En ligne : https://matngl.github.io/pizza-carte/**

## Lancer le site

```bash
npm ci
npm run dev        # En scène, en développement
npm run dev:roue   # La roue, en développement
npm run build      # les deux, dans dist/ (La roue dans dist/roue/)
```

Chaque envoi sur `main` met le site en ligne (GitHub Actions).

## Modifier la carte

Prix : `src/commun/prix.js`, pour tout le site. Textes et couleurs d'En scène : `src/data/pizzas.js` et `src/data/carte.js` ; de La roue : `roue/src/carte.js`. La recette (nom, pâte, ingrédients) vient de la banque, par `aliments.json` : elle ne se corrige que là-bas.

## Les modèles 3D

Ils viennent de la banque [blender-aliments](https://github.com/MatNgl/blender-aliments) : on les modifie là-bas, jamais ici. `aliments.json` dit lesquels sont utilisés, et dans quelle version.

```bash
node ../blender-aliments/outils/prendre.mjs . --verifie   # ce qui a changé dans la banque
node ../blender-aliments/outils/prendre.mjs .             # mettre à jour En scène
node ../blender-aliments/outils/prendre.mjs ./roue        # mettre à jour La roue
```

Un modèle ou une image remplacés changent d'adresse tout seuls. La construction s'arrête si un fichier attendu par une recette manque. Après une mise à jour, `scripts/decors.sh` refait les images propres au site : cartons, table de Corso, et aperçus des liens partagés (`scripts/partage.html`, une image par page).

Chaque pizza a une référence et cinq alternatives. Le visiteur en voit une, tirée à son arrivée (`src/data/versions.js`) ; les images fixes et la commande montrent la référence.

 La page `banque/` est une copie en ligne de celle de la banque, pour consulter tous les modèles.

## En scène

`index.html` présente ses quatre styles, une bande chacun, et mène aux deux autres collections. Tous partagent les mêmes pizzas, la même scène 3D et la même carte (`src/data/pizzas.js`).

| Style | Page | Ce qui le distingue |
|---|---|---|
| Brace Viva | `brace-viva.html` | Une couleur par pizza, lettres géantes, ingrédients qui tombent |
| Nerofumo | `nerofumo.html` | Noir sobre ; la pelle apporte la pizza, puis son nom apparaît |
| Corso | `corso.html` | Table de terrazzo sur les pavés, plaque émaillée ; même service à la pelle |
| Giro | `giro.html` | La carte est une roue que l'on tourne du pouce |

- Chaque style a trois vues : la pizza seule, la vue classique, la carte entière. Un geste n'avance jamais que d'une vue.
- Nouveau style « à la pelle » : une feuille CSS et quelques lignes dans `src/vetrina/` (modèle : `nerofumo.js`), une page HTML, une entrée dans `vite.config.js`, une bande dans `index.html`.
- La scène accepte `change` (`drop`, `serve`, `swing`), `look` (lumière, ombre) et `props` (pelle, carton, table).

## Au nom d'un restaurant

`demo.html` met les onze styles au nom d'un vrai restaurant : nom, adresse, couleur, plats servis et prix. Rien n'est enregistré en ligne, tout est dans le lien (`?resto=Chez+Marco&couleur=17463a&prix=regina.12&sans=spritz`). Sans ces mots dans l'adresse, les styles restent ceux d'origine.

- `src/commun/resto.js` lit l'adresse, décline la couleur (toujours lisible, quelle qu'elle soit) et la fait suivre de page en page.
- `src/commun/carton.js` imprime le nom sur le couvercle du carton, dans les lettres du style.
- La couleur habille les en-têtes, les boutons et les fonds. Les couleurs propres à chaque plat ne changent pas.

## Sur ma table

Sur téléphone, ce bouton ouvre `table.html` : la caméra s'affiche dans la page et le plat se pose sur la table. Rien à télécharger, rien n'est enregistré ni envoyé.

- `src/table/suivi.js` retrouve la place du téléphone : le gyroscope pour la rotation, une centaine de détails de la table suivis dans l'image pour le reste. L'iPhone ne donne pas sa réalité augmentée aux sites, d'où ce calcul maison.
- Les premières secondes, téléphone en mouvement, mesurent ce que voit l'objectif, le retard de l'image et la distance à la table (par l'accéléromètre). La taille est alors la vraie, à quelques centièmes près en simulation ; sans capteur, la page dit « Taille approximative » et deux doigts la règlent.
- Sur une table toute lisse, seul le gyroscope tient le plat : la page le dit.
- Les modèles sont dans `public/ar` : après une mise à jour de la banque, les refaire avec `scripts/ar.sh [id...]`. C'est le plat de la carte, pas la pizza que le client compose.
- Pour voir le bouton sur ordinateur : `?table=1`.

## La commande en ligne

L'onglet « Commande » de l'accueil ouvre `commande.html#<style>`. La flèche et le nom du style ramènent à l'accueil. Même parcours dans les quatre styles (`src/commande/`).

- Toutes les familles de `src/data/carte.js` s'y trouvent, avec des onglets dans l'en-tête et un seul panier.
- Carte, fiche en 3D (retirer un ingrédient l'enlève de la pizza), panier, livraison ou à emporter, coordonnées, confirmation.
- Prix, frais et délais : `src/commun/prix.js`.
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

Dans la commande, « Personnaliser » retire ou ajoute des ingrédients. Tout vient de la banque (`"perso": true` dans `aliments.json`) : les quatre suppléments de chaque pizza, leur place, l’endroit où les autres pièces se posent quand un ingrédient part, et une ombre par ingrédient. Les prix sont dans `src/commun/prix.js`, les noms courts dans `src/commande/choix.js`.

- Dans la scène : `compose({ without, plus })` change la pizza (le dernier appel gagne), `photo(côté)` la photographie de dessus pour le panier. Après une panne graphique, la composition revient.

