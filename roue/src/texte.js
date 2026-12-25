// Le texte vit sur la même progression que la pizza : aucune durée ici, tout est fonction de p. Une vague traverse chaque
// ligne ; l'ancien mot s'efface derrière sa pizza avant que le nouveau n'arrive avec la sienne. Le geste dépend du style.
import { CARTE, N, modulo } from './carte.js';
import { doux } from './styles/commun.js';

const borne = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const majuscule = (t) => t[0].toUpperCase() + t.slice(1);
export const prixEcrit = (v) => `${(v % 1 ? v.toFixed(2) : String(v)).replace('.', ',')}\u00A0€`;
export const listeEcrite = (r) => r.ingredients.join(', ');

export function creerTexte(racine, style, { reduit }) {
  const zones = { nom: racine.querySelector('.noms'), ing: racine.querySelector('.garnitures'), prix: racine.querySelector('.prix') };
  const repere = racine.querySelector('.repere'); for (const e of [...Object.values(zones), repere]) e.textContent = '';
  racine.style.cssText = '';
  const cree = (parent, classe) => { const e = document.createElement('div'); e.className = classe; parent.append(e); return e; };
  const span = (parent, t, classe) => { const e = document.createElement('span'); e.textContent = t; if (classe) e.className = classe; parent.append(e); return e; };
  const enBoite = (parent, t) => { const boite = span(parent, '', 'mot'); return { el: span(boite, t), boite, x: 0 }; };
  const lamelles = !!style.liste;
  const lignes = CARTE.map((r) => {
    const l = {};
    for (const [z, texte] of [['nom', r.nom], ['prix', prixEcrit(r.prix)]]) {
      const el = cree(zones[z], 'ligne'); l[z] = { el, signes: [...texte].map((c) => (lamelles ? enBoite(el, c) : { el: span(el, c), x: 0 })) };
    }
    const el = cree(zones.ing, 'ligne');
    if (style.liste) l.ing = { el, signes: r.ingredients.map((m, i) => { const s = enBoite(cree(el, 'rang'), majuscule(m)); s.fixe = i / 5; return s; }) };
    else { const mots = listeEcrite(r).split(' '); l.ing = { el, signes: mots.map((m, i) => { const s = enBoite(el, m); if (i < mots.length - 1) el.append(' '); return s; }) }; }
    return l;
  });
  let trajet = 400, diametre = 40;

  /** Mesure tout une fois par changement de taille ; ensuite rien ne bouge que des transformations. */
  function mesurer(g) {
    const fixe = (k, v) => racine.style.setProperty(k, `${v}px`);
    for (const l of lignes) for (const z in l) for (const s of l[z].signes) s.el.style.transform = '';
    const largeur = (l) => { const s = l.nom.signes; const a = s[0].boite ?? s[0].el, b = s[s.length - 1].boite ?? s[s.length - 1].el; return b.offsetLeft + b.offsetWidth - a.offsetLeft; };
    fixe('--nom-l', g.nomL); const dispo = g.nomL; let corps = Math.floor(g.nomMax); fixe('--nom', corps);
    if (g.parNom) { // chaque nom prend le corps que sa longueur permet
      let max = 0;
      for (const l of lignes) { l.nom.el.style.fontSize = ''; const c = Math.min(corps, Math.floor((corps * dispo) / largeur(l) * 10) / 10); l.nom.el.style.fontSize = `${c}px`; max = Math.max(max, c); }
      corps = max; fixe('--nom', corps);
    } else { // même corps pour tous, la largeur des lettres s'adapte
      const etroit = g.etroit ?? 62.5;
      for (const l of lignes) { l.nom.el.style.fontSize = ''; l.nom.el.style.fontStretch = `${etroit}%`; }
      const pire = Math.max(...lignes.map(largeur)); if (pire > dispo) corps = Math.floor((corps * dispo) / pire * 10) / 10;
      fixe('--nom', corps);
      for (const l of lignes) {
        let bas = etroit, haut = g.etirement;
        for (let i = 0; i < 9; i++) { const m = i ? (bas + haut) / 2 : haut; l.nom.el.style.fontStretch = `${m}%`; if (largeur(l) <= dispo) { bas = m; if (!i) break; } else haut = m; }
        l.nom.el.style.fontStretch = `${bas}%`;
      }
    }
    fixe('--prix', g.prix);
    const lp = Math.ceil(Math.max(...lignes.map((l) => l.prix.el.scrollWidth - 20)));
    fixe('--ing-l', g.ingL ?? Math.floor(g.largeur - lp - g.gouttiere));
    for (const l of lignes) l.ing.el.style.width = g.ingL ? '' : `${Math.floor(g.largeur - (l.prix.el.scrollWidth - 20) - g.gouttiere)}px`; // chaque liste prend la place que son prix lui laisse
    const zi = zones.ing; let trouve = 0; // les ingrédients : par paliers, jamais sous 13 px
    const tient = () => Math.max(...lignes.map((l) => Math.round(l.ing.el.offsetHeight / (parseFloat(zi.style.fontSize) * 1.32)))) <= g.lignes
      && lignes.every((l) => l.ing.el.scrollWidth <= l.ing.el.clientWidth + 1);
    for (const taille of g.paliers) { for (const chasse of [96, 86, 76]) { zi.style.fontSize = `${taille}px`; zi.style.fontStretch = `${chasse}%`; if (tient()) { trouve = taille; break; } } if (trouve) break; }
    if (!trouve) zi.style.fontSize = '13px';
    const hi = Math.max(...lignes.map((l) => l.ing.el.offsetHeight));
    const place = g.placer({ corps, hi, prix: g.prix, lp });
    fixe('--ing-h', hi); for (const k in place) fixe(k, place[k]);
    for (const l of lignes) for (const z in l) {
      const zone = zones[z].getBoundingClientRect(); const S = l[z].signes; const B = S.map((s) => (s.boite ?? s.el).getBoundingClientRect());
      const a = z === 'ing' ? zone.left : B[0].left, L = z === 'ing' ? zone.width : B[B.length - 1].right - a;
      S.forEach((s, i) => { s.x = s.fixe ?? borne((B[i].left + B[i].width / 2 - a) / L); });
    }
    trajet = zones.nom.getBoundingClientRect().width * 1.12 + 40; diametre = corps * 0.62;
    return { corps, taille: trouve || 13, hi, nomHaut: zones.nom.getBoundingClientRect().top };
  }

  let montrees = [];
  /** p : où en est la roue. lever : 0..1, la première apparition du texte. */
  function poser(p, lever = 1) {
    const k0 = Math.floor(p + 1e-6); const f = Math.max(0, p - k0); const i0 = modulo(k0); const i1 = f > 1e-5 ? modulo(k0 + 1) : -1;
    for (const i of montrees) if (i !== i0 && i !== i1) for (const z in lignes[i]) lignes[i][z].el.classList.remove('la');
    montrees = i1 < 0 ? [i0] : [i0, i1];
    for (const i of montrees) for (const z in zones) {
      const l = lignes[i][z]; const [geste, a, b, w] = style.lettres[z]; const arrive = i === i1; let vu = false;
      if (reduit) { const o = (arrive ? doux(f * 2 - 1) : doux(1 - f * 2)) * lever; for (const s of l.signes) s.el.style.opacity = o; vu = o > 0.001; }
      else if (geste === 'roule') { // les lettres sont des roues : angle = distance / rayon
        const c = arrive ? 1 - f : -f; const depart = 1 - doux(lever); vu = true;
        for (const s of l.signes) { const x = (c + depart) * trajet * (1 + 0.8 * (c + depart > 0 ? s.x : 1 - s.x)); s.el.style.transform = Math.abs(x) < 0.01 ? 'none' : `translateX(${x.toFixed(2)}px) rotate(${(x / (diametre / 2)).toFixed(4)}rad)`; }
      } else {
        const F = borne((f - a) / (b - a)); const retard = z === 'nom' ? 0 : z === 'ing' ? 0.12 : 0.24;
        for (const s of l.signes) {
          const local = borne((F - (1 - s.x) * (1 - w)) / w);
          let t = arrive ? 1 - doux(local * 2 - 1) : doux(local * 2); // l'ancien a disparu avant que le nouveau se lève
          if (lever < 1) t = Math.max(t, 1 - doux(borne((lever - s.x * 0.45 - retard) / 0.3)));
          if (t < 0.999) vu = true;
          s.el.style.transform = t === 0 ? 'none' : geste(t, arrive ? 1 : -1);
        }
      }
      l.el.classList.toggle('la', vu);
    }
  }

  /** z : 0 = fiche, 1 = vue entière. Tout descend avec la fiche ; il ne reste que le nom. */
  const degager = (z, chute, nom) => {
    for (const e of [zones.nom, zones.ing, zones.prix, repere]) { e.style.transform = z ? `translateY(${(z * (e === zones.nom ? nom : chute)).toFixed(2)}px)` : ''; if (e !== zones.nom) e.style.opacity = z ? Math.max(0, 1 - 2.4 * z).toFixed(3) : ''; }
  };

  const points = CARTE.map(() => { const e = document.createElement('i'); repere.append(e); return e; });
  const reperer = (p, lever = 1) => points.forEach((e, i) => { // seulement la famille où l'on est
    const ici = CARTE[modulo(Math.round(p))].famille === CARTE[i].famille; if (e.hidden === ici) e.hidden = !ici; if (!ici) return;
    let d = Math.abs((((p - i) % N) + N) % N); d = Math.min(d, N - d); const k = Math.max(0, 1 - d);
    e.style.setProperty('--ici', k.toFixed(3)); e.style.opacity = ((0.6 + 0.4 * k) * lever).toFixed(3);
  });
  return { mesurer, poser, reperer, degager, lignes };
}
