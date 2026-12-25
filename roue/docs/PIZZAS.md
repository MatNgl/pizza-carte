# Refaire, modifier ou ajouter une pizza

Les modèles 3D ne sont pas fabriqués ici. Ils viennent de la banque [`blender-aliments`](https://github.com/MatNgl/blender-aliments) : on modifie **dans la banque**, puis le site copie la version qu'il veut. Ne jamais retoucher à la main `public/models` ni `public/contact`.

## Mettre à jour depuis la banque

Les deux dépôts côte à côte, `npm install` fait dans la banque :

```sh
cd blender-aliments
node outils/prendre.mjs ../pizza-carte/roue --verifie   # ce qui a changé
node outils/prendre.mjs ../pizza-carte/roue             # copie, et convertit les modèles en KTX2
cd ../pizza-carte/roue && bash scripts/images.sh diavola   # refait les images des pizzas concernées
```

`aliments.json` note ce que le site a pris, dans quelle version, la recette de chaque pizza (clé `recettes`, écrite par la commande) et l'empreinte de chaque fichier. L'empreinte entre dans l'adresse (`?v=`) : un visiteur reçoit tout de suite la nouvelle version.

## La recette vient de la banque

`src/carte.js` ne recopie rien : le nom, la pâte et les garnitures sont lus dans `recettes`. Le site n'ajoute que les détails et `ecrits`, la façon de lire chaque ingrédient, rangée par identifiant (`capre: 'câpres'`).

La construction s'arrête si un fichier attendu manque dans `public/`, si une garniture de la recette n'est pas écrite dans `ecrits`, ou si `ecrits` parle d'un ingrédient qui n'y est plus. Le message dit quoi corriger.

## Modifier une pizza

Dans la banque : le modèle dans `blender/`, ou la disposition dans `blender/recettes.json`. Son README donne la marche à suivre. Les pizzas sont communes à tous les sites : la référence s'appelle `regina`, ses alternatives `regina_2` à `regina_6`.

Pour comparer plusieurs dispositions avant de choisir :

```sh
P=/home/user/bl/venv/bin/python   # l'atelier de la banque
for s in 3 5 8; do $P ../blender-aliments/blender/assemble.py tonno --seed $s --no-contact --out /tmp/t$s; done
npm run dev:roue &   # puis
node scripts/poses.cjs planche.png tonno /tmp/t3 /tmp/t5 /tmp/t8
```

## Une référence et ses alternatives

Le site reconnaît seul les alternatives prises dans la banque : pour la pose `regina`, ce sont `regina_2`, `regina_3`… La 3D en tire une par visite. Les images et la commande montrent toujours la référence. Pour en voir une précise : `?version=1` (la référence), jusqu'à `?version=6`.

## La pizza à la carte

Les pizzas listées dans `supplements` d'`aliments.json` proposent « Personnaliser ». La banque fournit la place des suppléments, l'assise des pièces quand un ingrédient manque et l'ombre de chacun (`models/perso`, `contact/perso`), pour chaque version. Le site donne aux suppléments leur nom et leur prix : `SUPPLEMENTS` dans `src/carte.js`.

Pour en ouvrir une autre : dans la banque, l'ajouter à `PLUS` dans `src/data/recettes.js`, lancer `blender/personnaliser.py` pour ses six versions, puis `prendre.mjs`. Rien à changer dans le site.

## Ajouter une pizza

1. **Dans la banque** : la recette dans `src/data/pizzas.js` et `blender/recettes.json`, puis la pose, le catalogue et la version.
2. **La prendre** : `node outils/prendre.mjs ../pizza-carte/roue ma_pizza`.
3. **La carte**, dans `src/carte.js` : une ligne avec l'identifiant de la pizza, `ecrits` et les détails. Son prix va dans `src/commun/prix.js`, à la racine.
4. **Les couleurs** : une ligne par style, dans les sept fichiers de `src/styles/`.
5. `bash scripts/images.sh ma_pizza`, puis les contrôles du README.

L'ordre de `src/carte.js` est celui de la roue et du catalogue.

## Pourquoi du KTX2

La banque est en webp. Ce site montre plusieurs pizzas à la fois et en garde plusieurs en mémoire : en KTX2, les huit pizzas tiennent dans environ 79 Mo de mémoire graphique, contre à peu près quatre fois plus en webp. Les tailles de textures sont celles de `prendre.mjs`, sauf la spianata (1536 px), notée dans `aliments.json`.
