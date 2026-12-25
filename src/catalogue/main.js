import { ajuster, RESTO } from '../commun/resto.js';
import '@fontsource-variable/anybody/wdth.css';
import '@fontsource/forum/latin-400.css';
import '@fontsource/limelight/latin-400.css';
import '@fontsource/bagel-fat-one/latin-400.css';
import '@fontsource-variable/hanken-grotesk/wght.css';
import './catalogue.css';

// en démo, chaque bande porte le nom du restaurant dans les lettres du style, et le nom du style en petit
if (RESTO) for (const b of document.querySelectorAll('.band b')) {
  const small = document.createElement('small'), style = b.innerHTML.split('<small')[0].replace('<br>', ' '); small.textContent = style; b.replaceChildren(RESTO.nom, small);
  b.classList.add('nom'); ajuster(b, () => b.parentElement.clientWidth * (innerWidth < 700 ? 0.5 : 0.6), { haut: () => b.parentElement.clientHeight * 0.84, mini: 14 });
}
if (RESTO) { document.title = `La carte de ${RESTO.nom} | Pizza Carte`; document.querySelector('.demo span').textContent = 'Modifier cette démonstration'; }

const root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)');
const collections = [...document.querySelectorAll('.tabs a')], tabs = [...document.querySelectorAll('.uses a')], panels = tabs.map((t) => document.getElementById(t.getAttribute('aria-controls')));

// Sous les collections, deux usages : la carte au restaurant, et la commande en ligne. L’adresse retient lequel, et les autres collections s’ouvrent sur le même.
function pick(i, { focus = false, write = true } = {}) {
  if (panels[i].hidden) {
    root.classList.remove('is-on');
    panels.forEach((p, k) => { p.hidden = k !== i; });
    document.querySelector('main').scrollTop = 0; panels[i].getBoundingClientRect(); // les pizzas repartent du bord, puis entrent
    requestAnimationFrame(() => root.classList.add('is-on'));
  }
  tabs.forEach((t, k) => { t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1; });
  for (const c of collections) c.hash = tabs[i].hash;
  if (write) history.replaceState(null, '', tabs[i].hash);
  if (focus) tabs[i].focus();
}
tabs.forEach((t, i) => {
  t.addEventListener('click', (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); pick(i); });
  t.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); pick(1 - i, { focus: true }); } });
});
const fromHash = () => pick(location.hash === '#commande' ? 1 : 0, { write: false });
fromHash(); addEventListener('hashchange', fromHash);

// Le style choisi prend tout l’écran, puis sa page s’ouvre : on y entre plutôt qu’on n’y saute.
for (const p of panels) p.addEventListener('click', (e) => {
  const a = e.target.closest('.band');
  if (!a || calm.matches || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  e.preventDefault();
  a.classList.add('is-chosen'); p.classList.add('is-leaving');
  setTimeout(() => { location.href = a.href; }, 560);
});
// retour arrière : la page peut revenir telle qu’on l’a laissée
addEventListener('pageshow', () => { for (const p of panels) { p.classList.remove('is-leaving'); p.querySelector('.is-chosen')?.classList.remove('is-chosen'); } });
requestAnimationFrame(() => root.classList.add('is-on'));
