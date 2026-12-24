import '@fontsource/forum/latin-400.css';
import '@fontsource-variable/hanken-grotesk/wght.css';
import './base.css';
import './nerofumo.css';
import { h } from '../ui/format.js';
import { startStyle } from './app.js';

startStyle({
  name: 'Nerofumo', tagline: 'Pizzeria di notte',
  fonts: ["400 40px 'Forum'", "400 16px 'Hanken Grotesk Variable'"],
  ground: h('div', { class: 'ground', 'aria-hidden': 'true' }),
  // une seule lampe, plus chaude, au-dessus de la table ; presque rien autour
  stage: { change: 'serve', props: { peel: 'peel_noir', box: 'box_nerofumo' }, look: { tint: '#0b0a09', env: 0.4, key: 3.3, keyColor: '#fff0dc', rim: 1.0, bounce: 0.15, fill: 0.86 } },
  wide: ({ W, H, menu }) => ({ left: menu.offsetWidth, right: menu.offsetWidth, top: H * 0.07, bottom: H * 0.05 }),
});
