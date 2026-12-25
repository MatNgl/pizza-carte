// Brave (iOS) peint la bande de l'heure avec la couleur d'avant le dernier changement : on confirme donc plusieurs fois,
// en variant le bleu d'un cran, pour que la couleur « d'avant » soit déjà la bonne.
let teinteHaut = ''; let rappels = [];
export function peindreHaut(c) {
  if (c === teinteHaut) return; teinteHaut = c;
  const voisin = `#${(parseInt(c.slice(1), 16) ^ 1).toString(16).padStart(6, '0')}`;
  const poser = (k) => {
    document.querySelectorAll('meta[name=theme-color]').forEach((m) => m.remove());
    const m = document.createElement('meta'); m.name = 'theme-color'; m.content = k; document.head.append(m);
    document.documentElement.style.backgroundColor = document.body.style.backgroundColor = k;
  };
  rappels.forEach(clearTimeout); poser(c);
  rappels = [[120, voisin], [420, c], [1300, voisin]].map(([ms, k]) => setTimeout(poser, ms, k));
}
