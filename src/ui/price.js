// Prix à rouleaux : seuls les chiffres qui changent tournent.
import { euros, h } from './format.js';

export function createPrice(cls = '') {
  const read = h('span', { class: 'vh' });
  const face = h('span', { class: 'price__face', 'aria-hidden': 'true' });
  const el = h('span', { class: `price ${cls}` }, read, face);
  let text = '';
  const cell = (c) => h('span', { class: 'price__cell' }, h('span', { class: 'price__now' }, c));
  return {
    el,
    set(value, { roll = false, delay = 0 } = {}) {
      const next = euros(value);
      if (next === text) return;
      const same = roll && next.length === text.length;
      read.textContent = next;
      if (!same) face.replaceChildren(...[...next].map(cell));
      else [...next].forEach((c, i) => {
        if (c === text[i]) return;
        const box = face.children[i];
        const now = box.querySelector('.price__now:not(.is-out)');
        box.querySelectorAll('.is-out').forEach((n) => n.remove());
        const dir = c < text[i] ? 1 : -1; // le prix baisse : les chiffres descendent
        const inc = h('span', { class: 'price__now' }, c);
        now.classList.add('is-out');
        box.append(inc);
        const o = { duration: 620, delay, easing: 'cubic-bezier(.2,1.25,.35,1)', fill: 'both' };
        now.animate([{ transform: 'none' }, { transform: `translateY(${dir * 110}%)` }], o).onfinish = () => now.remove();
        inc.animate([{ transform: `translateY(${-dir * 110}%)` }, { transform: 'none' }], o);
      });
      text = next;
    },
  };
}
