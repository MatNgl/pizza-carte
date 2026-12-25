# La roue

Deux des trois collections de [pizza-carte](../README.md), reprise telle quelle de l'ancien projet `pizza-design` (commit `3945ac6`). La carte d'un restaurant italien fictif, en 3D. Deux présentations, chacune en sept styles.

| Page | Lien | Ce qu'on y fait |
|---|---|---|
| La roue | https://matngl.github.io/pizza-carte/roue/ | On glisse le doigt : les pizzas roulent d'un écran à l'autre |
| Vue de haut | https://matngl.github.io/pizza-carte/roue/catalogue.html | On fait défiler les pizzas vues de haut ; en toucher une l'ouvre en 3D, avec ses détails |

**Le mode commande** s'allume et s'éteint avec l'interrupteur en haut à droite, dans tous les styles des deux pages. Éteint : la carte du restaurant. Allumé : on ajoute au panier et on commande, sur place, à emporter ou en livraison.

## Les sept styles

| Style | Lien direct | L'idée | Le texte pendant le glissement |
|---|---|---|---|
| Controra | [#controra](https://matngl.github.io/pizza-carte/roue/#controra) | La pizza est un soleil sur l'horizon, le verre est la mer | Les lettres coulent puis se relèvent |
| Ruzzola | [#ruzzola](https://matngl.github.io/pizza-carte/roue/#ruzzola) | Les courbes sont la trajectoire de points fixés à la pizza | Les lettres du nom roulent comme des roues |
| Lido | [#lido](https://matngl.github.io/pizza-carte/roue/#lido) | Un parasol vu du ciel, dont la toile tourne avec la pizza | Les lettres se plient comme de la toile |
| Lume | [#lume](https://matngl.github.io/pizza-carte/roue/#lume) | Une seule lampe dans une pièce noire | Les lettres se couchent dans leur ombre |
| Nebbia | [#nebbia](https://matngl.github.io/pizza-carte/roue/#nebbia) | Fond pâle, verre cannelé, lettres fines | Les lettres glissent derrière les cannelures |
| Tovaglia | [#tovaglia](https://matngl.github.io/pizza-carte/roue/#tovaglia) | La trattoria italienne : nappe à carreaux, store tricolore, assiettes en majolique | Les lettres sautent comme une pâte qu'on lance |
| Flipper | [#flipper](https://matngl.github.io/pizza-carte/roue/#flipper) | Le diner américain des années 80 : banquettes en vinyle, damier, chrome et néon | Les lettres tournent comme les pages d'un juke-box |

Le nom du style marche aussi pour le catalogue, par exemple [catalogue.html#lido](https://matngl.github.io/pizza-carte/roue/catalogue.html#lido).

## La carte

Dix-sept produits en cinq familles : trois antipasti, deux pâtes, huit pizzas, deux desserts, deux boissons (`src/carte.js`). Les prix sont dans `src/commun/prix.js`, à la racine.

- **Le menu des familles** (`src/familles.js`) est le même dans la roue et la vue de haut. Avec une seule famille, il disparaît : c'est alors une pizzeria.
- **Un plat** est un seul modèle déjà dressé (`src/scene/plat.js`). Il roule comme une pizza, mais ne se compose pas.
- **Une boisson** est montrée de face, sur un rond de la couleur du style (`rond`, dans chaque style). Elle tourne sur elle-même au lieu de rouler.
- **Ajouter un plat** : le prendre dans la banque (`node outils/prendre.mjs ../pizza-carte/roue mon_plat`), l'ajouter à `PLATS` dans `src/carte.js` et à `PRIX`, lui donner ses couleurs dans les sept fichiers de `src/styles/`, puis faire ses images : `node roue/scripts/plats.cjs mon_plat`.

## Utilisation

**La roue**

- **Changer de pizza** : glisser au doigt ou à la souris, toucher ou cliquer une voisine, ou utiliser les flèches du clavier. La carte tourne en boucle.
- **Voir la pizza en entier** (sur téléphone) : toucher celle du centre. Un second toucher revient à la fiche.
- **Revenir à l'accueil** : la flèche en haut à gauche, ou le nom du restaurant.

**La vue de haut** (`catalogue.html`)

- Les pizzas sont des images fixes, toutes au même format. Toucher l'une d'elles l'ouvre en grand.
- En grand : glisser sur le côté pour la faire tourner, vers le haut ou le bas pour la pencher, deux doigts (ou la molette) pour zoomer. La flèche ou le geste « retour » ramène au catalogue.

**Le mode commande**

- « Ajouter » met la pizza au panier. Le sac ouvre le récapitulatif : quantités, mode, coordonnées, total. Le panier est le même dans la roue et le catalogue.
- Sur place demande le numéro de table, à emporter le nom, la livraison le nom et l'adresse. Chaque mode a son annonce et son suivi, de la commande reçue à la pizza servie, prête ou livrée.
- L'heure annoncée est toujours celle de la validation plus 30 minutes.
- Dans la vue 3D du catalogue, un glissement vif à gauche ou à droite fait rouler la pizza suivante ; un glissement posé la fait tourner, vers le haut ou le bas il la penche, à deux doigts on zoome.
- Sur téléphone, dans la roue comme dans le catalogue : toucher la pizza, ou tirer la fiche vers le bas, la montre en entier avec son nom ; on remonte la fiche pour retrouver les informations. On passe d'une pizza à l'autre dans les deux vues.
- **Personnaliser**, dans la roue comme dans la vue 3D du catalogue : quatre suppléments choisis pour chaque pizza, trois au maximum ; on retire ou on ajoute un ingrédient, la pizza change sous les yeux, et le panier garde sa vraie photo avec ce qui a changé (− olives noires, + basilic).
- C'est un prototype : rien n'est envoyé ni payé. Le panier reste dans le navigateur de l'appareil.

**Partout**

- Si le système demande moins d'animations, un fondu remplace le roulement. Sans 3D, des images fixes s'affichent.

## Développement

Site statique : Vite et three.js, avec un moteur écrit pour ce projet.

```sh
npm ci
npm run dev:roue                              # à la racine du projet : serveur de développement
npm run build                                 # les deux collections ; celle-ci dans dist/roue/
(cd dist/roue && python3 -m http.server 5191) # la relire pour les contrôles
```

Chaque envoi sur `main` publie le site sur GitHub Pages (`.github/workflows/pages.yml`, avec nouvelles tentatives en cas d'échec).

| Dossier ou fichier | Contenu |
|---|---|
| `src/roue.js` | le ressort et le geste : une seule valeur, `p`, pilote l'image, le texte et les couleurs |
| `src/scene/` | le moteur three.js : pizzas, plats, lumière fixe, fond |
| `src/familles.js` | le menu des familles |
| `src/styles/` | les sept univers, un fichier chacun |
| `src/style.css` | les lettres et le verre |
| `src/carte.js` | l'ordre, les détails et la façon d'écrire les ingrédients ; la recette vient d'`aliments.json`, les prix de `src/commun/prix.js`, à la racine |
| `public/img/partage-*.jpg` | l'aperçu quand on partage un lien, refait par `node roue/scripts/partage.cjs` (serveur de développement ouvert) |
| `src/sommaire.js` | l'accueil commun aux deux pages |
| `src/catalogue.js`, `src/assiettes.js` | le catalogue, sa vue 3D et les assiettes de chaque style |
| `src/versions.js` | la disposition de chaque pizza, tirée au hasard et gardée pendant la visite |
| `src/atelier.js`, `src/choix.js` | « Personnaliser » : retirer ou ajouter un ingrédient, son prix, et la clé sous laquelle le panier le compte |
| `src/panier.js` | le mode commande : interrupteur, panier, trois modes, suivi |
| `src/boutique.css` | ce que le catalogue et le mode commande ajoutent aux styles |
| `public/models`, `public/contact` | copiés de la banque de modèles, ne pas modifier ici |
| `aliments.json` | ce que le site a pris dans la banque : version, recettes, empreintes. Écrit par `prendre.mjs` |
| `scripts/` | `images.sh` refait les images des pizzas ; contrôles et captures |

**Refaire ou ajouter une pizza** : les modèles 3D viennent de la banque [blender-aliments](https://github.com/MatNgl/blender-aliments), partagée avec l'autre collection. La marche à suivre est dans [docs/PIZZAS.md](docs/PIZZAS.md).

## Contrôles

Ils demandent Playwright avec Chromium, et un serveur sur le port 5191 (voir plus haut). Chacun prend le nom d'un style en argument.

| Commande | Ce qu'elle vérifie |
|---|---|
| `node roue/scripts/epreuve.cjs lido gauche` | dix glissements (`gauche`, `droite` ou `interrompu`) : pas de patinage, texte accordé à la pizza |
| `node roue/scripts/parcours.cjs <dossier> lido` | toucher les voisines, agrandir, ranger, console sans erreur |
| `node roue/scripts/souris.cjs lido` | clic et glissement à la souris sur grand écran |
| `node roue/scripts/largeurs.cjs lido` | aucun texte coupé ni superposé, de 320 à 1920 px (`lido commande` avec le mode allumé) |
| `node roue/scripts/catalogue.cjs <dossier> lido` | même format partout, ouvrir, tourner, pencher, zoomer, revenir, toutes les largeurs |
| `node roue/scripts/commande.cjs <dossier> lido` | allumer, ajouter depuis les deux pages, totaux, les trois modes, champs oubliés, heure à + 30 min, rechargement, éteindre, toutes les largeurs |
| `node roue/scripts/pizzas.cjs tel 1` | chaque pizza en 3D se charge sans erreur ni fichier manquant (`tel` ou `ordi`, version 1 à 6) |
| `node roue/scripts/compositions.cjs parma 3` | une pizza dans une version : chaque ingrédient retiré, chaque supplément ajouté, tout retiré, à toutes les largeurs |
| `node roue/scripts/glisser.cjs lido` | passer d'une pizza à l'autre dans la vue 3D du catalogue : vite, à moitié, rattrapé, avant que la 3D soit prête, au clavier, sans 3D |
| `node roue/scripts/plein-roue.cjs lido` | la même chose dans la roue |
| `node roue/scripts/plein.cjs lido` | la pizza en entier dans le catalogue : tirer la fiche, la remonter, toucher la pizza, changer de pizza dans cette vue |
| `node roue/scripts/perso.cjs lido` | la pizza à la carte : retirer, ajouter, trois au maximum, prix, annuler, vraies photos au panier, rechargement, panne graphique |
| `node roue/scripts/perso-roue.cjs lido` | la même chose dans la roue, à toutes les largeurs |
| `node roue/scripts/familles.cjs lido` | le menu des familles, les plats et les boissons, dans la roue et la vue de haut, jusqu'à la commande |
| `node roue/scripts/perte.cjs roue` | la carte graphique est réinitialisée et la mémoire vidée, comme sur iPhone : la photo prend le relais, la 3D revient, rien n'est noir (`roue` ou `catalogue`) |
| `node roue/scripts/versions.cjs` | une version par visite, la même partout ; images et commande sur la référence |
| `node roue/scripts/contraste.cjs lido 390x673` | contraste des lettres mesuré sur l'image rendue |

## État du prototype

Vérifié dans un navigateur de test, dans les sept styles : les contrôles ci-dessus passent, avec un contraste d'au moins 4,5:1. Sur téléphone, seules la pizza courante et deux voisines de chaque côté restent en mémoire : environ 50 Mo de modèles, contre 79 Mo pour les huit sur ordinateur.

**Pas encore vérifié sur un vrai iPhone** : la fluidité, et la couleur de la bande de l'heure dans Brave.

**Limite connue** : le bord fondu du chèvre reste un peu dentelé.

**Idées pour la suite**, non réalisées :
1. Pincer pour zoomer sur les ingrédients, en vue entière.
2. Incliner légèrement la lumière quand on penche le téléphone.
3. Un lien direct par pizza, pour un QR code de table.
