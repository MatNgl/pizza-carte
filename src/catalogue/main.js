import '@fontsource-variable/anybody/wdth.css';
import '@fontsource/forum/latin-400.css';
import '@fontsource/limelight/latin-400.css';
import '@fontsource/bagel-fat-one/latin-400.css';
import '@fontsource-variable/hanken-grotesk/wght.css';
import './catalogue.css';

const root = document.documentElement, calm = matchMedia('(prefers-reduced-motion: reduce)'), panel = document.querySelector('.bands');

// Le style choisi prend tout l’écran, puis sa page s’ouvre : on y entre plutôt qu’on n’y saute.
panel.addEventListener('click', (e) => {
  const a = e.target.closest('.band');
  if (!a || calm.matches || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
  e.preventDefault();
  a.classList.add('is-chosen'); panel.classList.add('is-leaving');
  setTimeout(() => { location.href = a.href; }, 560);
});
// retour arrière : la page peut revenir telle qu’on l’a laissée
addEventListener('pageshow', () => { panel.classList.remove('is-leaving'); panel.querySelector('.is-chosen')?.classList.remove('is-chosen'); });
requestAnimationFrame(() => root.classList.add('is-on'));
