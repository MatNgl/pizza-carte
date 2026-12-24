import '@fontsource/limelight/latin-400.css';
import '@fontsource-variable/josefin-sans/wght.css';
import './base.css';
import './corso.css';
import { h } from '../ui/format.js';
import { startStyle } from './app.js';

startStyle({
  name: 'Corso', tagline: 'Pizzeria di città',
  fonts: ["400 40px 'Limelight'", "400 16px 'Josefin Sans Variable'"],
  ground: h('div', { class: 'ground', 'aria-hidden': 'true' }),
  // la fin d’après-midi : un soleil chaud, une table de terrazzo cerclée de laiton
  stage: { change: 'serve', props: { table: 'table_corso', box: 'box_corso' }, look: { tint: '#7d5a3c', keyColor: '#fff1d8', bounce: 0.35, fill: 0.78 } },
  wide: ({ menu, info, brand, H }) => ({ left: menu.offsetLeft + menu.offsetWidth, right: 0, top: brand.offsetHeight + 14, bottom: info.offsetHeight + H * 0.03 }),
});
