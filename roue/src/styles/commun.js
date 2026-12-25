// Ce que les styles partagent : la place de la pizza et du verre. Le reste (couleurs, lettres, verre, lumière) leur appartient.
export const doux = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Rangée ajoutée au bas de la fiche (la commande y pose son bouton), en px. */
export const rangee = { haut: 0 };

export const estLarge = (W, H) => W / H > 1.15;

/** La scène : une pizza au centre, visible aux deux tiers au-dessus du verre, un morceau de la précédente et de la suivante sur les côtés. */
export function scene(W, H, { carte = null } = {}) {
  const large = estLarge(W, H); const borne = (v, a, b) => Math.min(b, Math.max(a, v));
  let rayon = large ? Math.min(H * 0.41, W * 0.3) : Math.min(W * 0.362, H * 0.25, 300);
  const mer = large ? Math.max(H * 0.5 - rayon / 3, 172 + rangee.haut) : borne(H * 0.41, 240, 430);
  if (rangee.haut && large) rayon = Math.min(rayon, (H - mer) / 1.38); // téléphone couché : le bouton prend de la place, la pizza lui en laisse
  const o = { W, H, large, cx: W / 2, rayon, horizon: Math.round(H - mer), marge: large ? Math.round(Math.max(24, W * 0.04)) : W < 350 ? 18 : Math.max(22, (W - 560) / 2), haut: large ? Math.round(H * 0.03) : 22, bas: large ? Math.round(H * 0.03) : 16, k: borne((W - 44) / 346, 0.8, 1.5) };
  o.cy = o.horizon - rayon / 3; o.largeur = W - 2 * o.marge; o.mer = H - o.horizon;
  if (carte) { const l = large ? Math.min(820, W * 0.62) : W - 20; const sous = large ? Math.round(H * 0.03) : 10; o.carte = [l, sous]; o.marge = large ? 38 : W < 350 ? 16 : 20; o.bas = 14; o.largeur = l - 2 * o.marge; o.mer -= sous; }
  o.bas += rangee.haut;
  return o;
}

/** La fiche, la même pour tous : le nom, les ingrédients dessous, le prix à droite. Seules les proportions et les lettres changent. */
export function fiche(o, { nom, prix, nomL = null, liste = false, prixL = 3.1, ...reste }) {
  const { large, k, mer, bas, largeur: L } = o; const rangs = liste ? 5 : large ? 2 : rangee.haut ? 4 : 3;
  const base = large ? Math.max(13, Math.min(22, Math.round(mer * (liste ? 0.05 : 0.066)))) : liste && mer < 262 ? 15 : Math.round(17 * (k > 1.1 ? k : 1));
  const libre = (mer - bas - 28 - rangs * base * 1.32) / 1.25;
  const tPrix = Math.round(large ? Math.min(mer * 0.3, L * 0.075) * prix[1] : prix[0] * k);
  o.texte = { largeur: L, nomL: large ? L - tPrix * prixL - 30 : L, nomMax: Math.min(libre, large ? mer * nom[1] : nom[0] * k), prix: tPrix, gouttiere: 16, lignes: liste ? 5 : large ? 2 : 4, ingL: large ? L * 0.56 : undefined,
    paliers: [22, 20, 19, 18, 17, 16, 15, 14, 13].filter((v) => v <= base), ...reste,
    placer: ({ corps, hi }) => {
      const bloc = large ? hi : Math.max(hi, tPrix); const reste = Math.max(0, mer - bas - 10 - corps * 1.2 - bloc); const g1 = Math.min(large ? 18 : 12, reste * 0.14); const g2 = Math.max(10, (reste - g1) * 0.5);
      return { '--ing-bas': Math.round(10 + g2 + bloc - hi), '--nom-bas': Math.round(10 + g2 + bloc + g1), '--prix-bas': Math.round(large ? 10 + g2 + bloc + g1 + corps * 0.26 - tPrix * 0.16 : 10 + g2 + bloc - tPrix * 0.98) };
    } };
  return o;
}

/** Vue entière (téléphone) : la fiche descend, il n'en dépasse que le nom ; la pizza remplit la largeur. haut : la place de la poignée, au-dessus du nom ; sol : la zone de sécurité du téléphone. */
export function entiere(o, { corps, haut: poignee, sol }) {
  const { W, H } = o; const reste = Math.round(poignee + corps * 1.2 + 12 + sol), haut = H - reste; const rayon = Math.min((W / 2 - 8) / 1.03, (haut - 40) / 2.1, 360);
  return { rayon, cy: Math.max(20 + rayon * 1.05, haut * 0.5), chute: haut - o.horizon };
}

// Les gestes des lettres. t : 0 = en place, 1 = parti. d : +1 pour l'arrivante, -1 pour la sortante.
export const GESTES = {
  sombre: (t, d) => `translateY(${(t * 118).toFixed(2)}%) rotate(${(d * t * 16).toFixed(2)}deg)`,                 // coule sous l'horizon
  monte: (t, d) => `translateY(${(d * t * 112).toFixed(2)}%)`,                                                      // rouleau de compteur
  plie: (t, d) => `scaleX(${(1 - t).toFixed(4)}) skewY(${(d * t * 28).toFixed(2)}deg)`,                             // se replie comme une toile
  ombre: (t, d) => `skewX(${(-d * t * 64).toFixed(2)}deg) scaleY(${(1 - t).toFixed(4)})`,                           // se couche et devient son ombre
  saute: (t, d) => `translateY(${(-t * 128).toFixed(2)}%) rotate(${(d * t * 55).toFixed(2)}deg)`,                  // sauté comme une pâte
  bascule: (t, d) => `perspective(420px) rotateX(${(d * t * 90).toFixed(2)}deg)`,                                     // une page de juke-box qui tourne
  lamelle: (t, d) => `translateX(${(d * t * 108).toFixed(2)}%)`,                                                    // glisse derrière une cannelure
};
