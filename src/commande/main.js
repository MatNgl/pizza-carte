// La commande en ligne : la carte par familles, la fiche d’un produit en 3D, le panier, les coordonnées, la confirmation.
// Prototype : rien n’est envoyé, et les coordonnées ne sont jamais enregistrées.
import './commande.css';
import { FAMILIES, itemById, ITEMS } from '../data/carte.js';
import { fileUrl, photoUrl } from '../data/files.js';
import { heading, euros, h, ingredientLabels } from '../ui/format.js';
import { createPrice } from '../ui/price.js';
import { setTokens } from '../ui/palette.js';
import { envol } from '../ui/envol.js';
import { createCart } from './cart.js';
import { EMPORTER as PICKUP, LIVRAISON as DELIVERY, MAX } from '../commun/prix.js';
import { extras, MAX_PLUS, removable } from './choix.js';
import { SHOPS } from './shops.js';
import { MENTION, RESTO } from '../commun/resto.js';
import { surTable } from '../commun/table.js';
import '../commun/table.css';

const root = document.documentElement;
const shopId = root.dataset.shop, shop = SHOPS[shopId], cart = createCart(shopId);
const DOCKED = matchMedia('(min-width: 1000px)'), CALM = matchMedia('(prefers-reduced-motion: reduce)');
const calm = () => CALM.matches;
const corner = !!shop.corner; root.classList.toggle('is-corner', corner);
const docked = () => !corner && DOCKED.matches; // panier toujours ouvert à droite
const modal = () => !DOCKED.matches; // sur téléphone, le panier ouvert prend tout l’écran
const img = (id, small) => photoUrl(itemById(id), small);
const svg = (d, w = 2) => { const s = h('span', { class: 'ico', 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 24 24"><path d="${d}" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/></svg>`; return s; };
const PLUS = 'M12 5v14M5 12h14', MINUS = 'M5 12h14', CROSS = 'M6 6l12 12M18 6L6 18', CHECK = 'm5 12.5 4.5 4.5L19 7.5';
const many = (n) => `${n} article${n > 1 ? 's' : ''}`;
const minutes = ([a, b]) => `${a} à ${b} min`;
const lower = (s) => s[0].toLowerCase() + s.slice(1);

/* ---------- pièces communes ---------- */
function stepper(label, onChange) {
  const n = h('span', { class: 'qty__n', 'aria-live': 'polite' });
  const less = h('button', { type: 'button', class: 'qty__b', 'aria-label': `${label} : un de moins`, onclick: () => onChange(-1) }, svg(MINUS));
  const more = h('button', { type: 'button', class: 'qty__b', 'aria-label': `${label} : un de plus`, onclick: () => onChange(1) }, svg(PLUS));
  return { el: h('div', { class: 'qty' }, less, n, more), more, set(v, least = 0) { n.textContent = v; less.disabled = v <= least; more.disabled = v >= MAX; } };
}
function segmented() {
  const b = [['livraison', 'Livraison'], ['emporter', 'À emporter']].map(([id, t]) => h('button', { type: 'button', role: 'radio', class: 'seg__b', 'data-id': id, onclick: () => { cart.service = id; } }, t));
  const el = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': 'Mode de retrait' }, ...b);
  el.addEventListener('keydown', (e) => { if (!/^Arrow/.test(e.key)) return; e.preventDefault(); cart.service = cart.service === 'livraison' ? 'emporter' : 'livraison'; b.find((x) => x.dataset.id === cart.service).focus(); });
  return { el, set() { b.forEach((x) => { const on = x.dataset.id === cart.service; x.setAttribute('aria-checked', on); x.tabIndex = on ? 0 : -1; }); } };
}

/* ---------- la carte ---------- */
const seg = segmented(), promise = h('p', { class: 'service__info' });
const items = ITEMS.map((p) => {
  const price = createPrice('item__price'), pic = h('img', { class: 'item__img', src: img(p.id), alt: '', width: 720, height: 720, loading: 'lazy', decoding: 'async' });
  const open = h('button', { type: 'button', class: 'item__open', onclick: () => openProduct(p.id, null, pic) }, h('span', { class: 'vh' }, `Voir ${p.name} en détail`));
  const add = h('button', { type: 'button', class: 'add', 'aria-label': `Ajouter au panier : ${p.name}`, onclick: () => { fly(pic); cart.add(p.id); qty.more.focus({ preventScroll: true }); } }, svg(PLUS, 2.4));
  const qty = stepper(p.name, (d) => { if (d > 0) fly(pic); const l = cart.find(p.id); cart.setQty(p.id, (l?.qty ?? 0) + d); if (!cart.find(p.id)) add.focus({ preventScroll: true }); });
  const el = h('li', { class: p.face ? 'item item--face' : 'item' }, h('div', { class: 'item__pic' }, pic),
    h('div', { class: 'item__txt' }, h('h3', { class: 'item__name' }, p.name), h('p', { class: 'item__ings' }, ingredientLabels(p).join(', '))), open,
    h('div', { class: 'item__buy' }, price.el, add, qty.el));
  if (shopId === 'brace-viva') setTokens(el, p.id);
  return { p, el, price, add, qty };
});
const sections = FAMILIES.map((f) => {
  const el = h('section', { class: 'sec', 'aria-label': f.name }, h('h2', { class: 'sec__t' }, f.name), h('ol', { class: 'items', role: 'list' }, ...items.filter((i) => f.items.includes(i.p)).map((i) => i.el)));
  const chip = h('button', { type: 'button', class: 'chip', onclick: () => { const v = view(); v.el.scrollBy({ top: f === FAMILIES[0] ? -v.el.scrollTop : el.getBoundingClientRect().top - v.top, behavior: calm() ? 'auto' : 'smooth' }); } }, f.name);
  return { f, el, chip };
});
const chips = FAMILIES.length > 1 ? h('nav', { class: 'chips', 'aria-label': 'Familles de la carte' }, ...sections.map((s) => s.chip)) : null;
/** ce qui défile : la liste sur téléphone, la page sur grand écran (voir commande.css) ; top : où commence la partie visible */
const small = matchMedia('(max-width: 999px)');
const view = () => ({ el: small.matches ? menu : document.scrollingElement, top: top.getBoundingClientRect().bottom });
/** l’onglet suit la lecture */
function follow() {
  const v = view(), y = v.el.scrollTop, end = y + v.el.clientHeight >= v.el.scrollHeight - 4;
  const now = end && y > 0 ? sections.at(-1) : sections.findLast((s) => s.el.getBoundingClientRect().top <= v.top + innerHeight * 0.25) ?? sections[0];
  if (now.chip.hasAttribute('aria-current')) return;
  for (const s of sections) s.chip.removeAttribute('aria-current');
  now.chip.setAttribute('aria-current', 'true'); chips?.scrollTo({ left: now.chip.offsetLeft - (chips.clientWidth - now.chip.offsetWidth) / 2, behavior: calm() ? 'auto' : 'smooth' });
}
const top = h('header', { class: 'top' }, ...heading(shop.name, 'commande en ligne', { usage: 'commande', cls: 'top__name' }), chips);
const menu = h('main', { class: 'menu' }, h('div', { class: 'service' }, seg.el, promise), ...sections.map((s) => s.el),
  h('p', { class: 'fine' }, `${MENTION} Aucune commande n’est envoyée.`));

/* ---------- le panier : lignes, coordonnées, confirmation ---------- */
let step = 'panier', placed = null;
const lines = h('ul', { class: 'lines', role: 'list' }), sums = h('dl', { class: 'sums' });
const gauge = h('div', { class: 'gauge' }, h('p', {}), h('i', {}, h('b', {})));
const go = h('button', { type: 'button', class: 'cta', onclick: () => setStep('coordonnees') });
const empty = h('div', { class: 'empty' }, h('img', { src: fileUrl(`img/cartons/${shopId}-${RESTO ? 'ouvert' : 'ferme'}.webp`), alt: '', width: 420, height: 352, loading: 'lazy' }), h('p', { class: 'empty__t' }, 'Votre panier est vide'), h('p', {}, 'Touchez + à côté d’un plat, ou ouvrez-le pour le voir en 3D.'));
const title = h('h2', { class: 'basket__title', tabindex: '-1' });
const back = h('button', { type: 'button', class: 'round basket__back', 'aria-label': 'Revenir au panier', onclick: () => setStep('panier') }, svg('M15 5l-7 7 7 7'));
const shut = h('button', { type: 'button', class: 'round basket__shut', 'aria-label': 'Fermer le panier', onclick: () => closeLayer() }, svg(CROSS));
const body = h('div', { class: 'basket__body' });
const basket = h('aside', { class: 'basket', 'aria-label': 'Panier' }, h('div', { class: 'basket__head' }, back, title, shut), body);
const barN = h('b', { class: 'count' }), barT = h('span', { class: 'bar__t' });
const bar = h('button', { type: 'button', class: 'bar', onclick: () => openLayer('cart') },
  corner ? svg('M3 4h2.4l2.3 11h10.2l2.1-8H6.2M9.500 19.500h.01M16.500 19.500h.01', 2.2) : null, barN, h('span', { class: 'bar__l' }, corner ? 'Panier' : 'Voir le panier'), barT);

const field = (name, label, o = {}) => {
  const input = o.area ? h('textarea', { name, id: 'f-' + name, rows: 2, ...o.attrs }) : h('input', { name, id: 'f-' + name, type: 'text', ...o.attrs });
  const err = h('span', { class: 'field__err', id: `e-${name}`, role: 'alert' });
  input.setAttribute('aria-describedby', err.id);
  const check = () => { const v = input.validity; err.textContent = v.valid ? '' : v.valueMissing ? o.missing : o.wrong; input.setAttribute('aria-invalid', !v.valid); return v.valid; };
  input.addEventListener('blur', () => { if (input.value) check(); }); input.addEventListener('input', () => { if (err.textContent) check(); });
  return { el: h('div', { class: 'field' + (o.half ? ' field--half' : '') }, h('label', { for: input.id }, label), input, err), input, check };
};
const F = {
  nom: field('nom', 'Votre nom', { missing: 'Indiquez le nom pour la commande.', attrs: { autocomplete: 'name', required: true } }),
  tel: field('tel', 'Téléphone', { missing: 'Indiquez un numéro pour vous joindre.', wrong: 'Ce numéro semble incomplet.', attrs: { type: 'tel', inputmode: 'tel', autocomplete: 'tel', required: true, pattern: '[+]?[0-9 .\\-]{10,17}' } }),
  rue: field('rue', 'Adresse de livraison', { missing: 'Indiquez le numéro et la rue.', attrs: { autocomplete: 'street-address', required: true } }),
  ville: field('ville', 'Code postal et ville', { missing: 'Indiquez le code postal et la ville.', attrs: { autocomplete: 'postal-code', required: true } }),
  acces: field('acces', 'Étage, code, consigne (facultatif)', { attrs: { autocomplete: 'off' } }),
};
const when = h('select', { id: 'f-quand', name: 'quand' });
const place = h('p', { class: 'place' }), pay = h('p', { class: 'pay' }), send = h('button', { type: 'submit', class: 'cta' });
const form = h('form', { class: 'form', novalidate: true }, place, F.rue.el, F.ville.el, F.acces.el, F.nom.el, F.tel.el,
  h('div', { class: 'field' }, h('label', { for: when.id }, 'Heure souhaitée'), when), pay, send, h('p', { class: 'fine' }, 'Démonstration : rien n’est envoyé ni enregistré.'));
form.addEventListener('submit', (e) => {
  e.preventDefault();
  const asked = [...(cart.service === 'livraison' ? [F.rue, F.ville] : []), F.nom, F.tel], bad = asked.filter((f) => !f.check());
  if (bad.length) return bad[0].input.focus();
  const wait = (cart.service === 'livraison' ? DELIVERY : PICKUP).delai[1], at = new Date(Date.now() + wait * 6e4);
  placed = { who: F.nom.input.value.trim().split(/\s+/)[0], service: cart.service, address: [F.rue.input.value.trim(), F.ville.input.value.trim()].join(', '),
    hour: when.value || `${at.getHours()}h${String(at.getMinutes()).padStart(2, '0')}`, total: cart.total, lines: cart.lines.map((l) => ({ ...l })) };
  cart.clear(); form.reset(); setStep('confirmee');
});
{ // ce soir, de quart d’heure en quart d’heure
  const slot = (m) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
  when.append(h('option', { value: '' }), ...Array.from({ length: 14 }, (_, i) => slot(19 * 60 + i * 15)).map((t) => h('option', { value: t }, `Ce soir à ${t}`)));
}
function setStep(s) { step = s; paintBasket(); body.scrollTop = 0; if (docked() || layer === 'cart') title.focus({ preventScroll: true }); }
const lineEls = new Map();
function paintLines() {
  const keep = new Set();
  for (const l of cart.lines) {
    const key = cart.keyOf(l), p = itemById(l.id); keep.add(key);
    let v = lineEls.get(key);
    if (!v) {
      const price = createPrice('line__price'), qty = stepper(p.name, (d) => cart.setQty(key, (cart.find(key)?.qty ?? 0) + d));
      const name = (list, i) => lower(list.find((x) => x.id === i).short), out = l.without.map((i) => name(removable(p), i)), more = l.plus.map((i) => name(extras(p), i));
      const el = h('li', { class: 'line' }, h('img', { src: l.photo ?? img(p.id, true), alt: '', width: 192, height: 192 }),
        h('div', { class: 'line__txt' }, h('h3', {}, p.name), out.length + more.length ? h('p', { class: 'line__diff' }, h('span', { 'aria-hidden': 'true' }, [...out.map((t) => `\u2212\u00a0${t}`), ...more.map((t) => `+\u00a0${t}`)].join(', ')), h('span', { class: 'vh' }, [...out.map((t) => `sans ${t}`), ...more.map((t) => `avec ${t}`)].join(', '))) : null), price.el,
        h('button', { type: 'button', class: 'link', 'aria-label': `Modifier : ${p.name}`, onclick: () => openProduct(p.id, key, el.firstChild) }, 'Modifier'), qty.el);
      v = { el, price, qty }; lineEls.set(key, v); lines.append(el);
      if (!calm()) el.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    v.qty.set(l.qty); v.price.set(l.qty * cart.unit(l.id, l.plus), { roll: !calm() });
  }
  for (const [key, v] of lineEls) if (!keep.has(key)) {
    lineEls.delete(key);
    if (v.el.contains(document.activeElement)) title.focus({ preventScroll: true });
    if (calm()) v.el.remove(); else { v.el.inert = true; v.el.animate([{ height: v.el.offsetHeight + 'px', opacity: 1 }, { height: 0, paddingBlock: 0, opacity: 0 }], { duration: 260, easing: 'ease-in', fill: 'forwards' }).onfinish = () => v.el.remove(); }
  }
}
const sum = (a, b, cls) => h('div', { class: cls }, h('dt', {}, a), h('dd', {}, b));
function paintBasket() {
  const del = cart.service === 'livraison', n = cart.count;
  if (step === 'coordonnees' && !n) step = 'panier';
  if (step === 'confirmee' && n) step = 'panier'; // un nouvel article ouvre une nouvelle commande
  title.textContent = { panier: 'Votre panier', coordonnees: del ? 'Livraison' : 'À emporter', confirmee: 'C’est noté' }[step];
  back.hidden = step !== 'coordonnees'; basket.dataset.step = step;
  if (step === 'panier') {
    paintLines();
    const left = DELIVERY.offerteDes - cart.subtotal;
    gauge.hidden = !del; gauge.firstChild.textContent = left > 0 ? `Encore ${euros(left)} et la livraison est offerte` : 'Livraison offerte';
    gauge.style.setProperty('--fill', Math.min(1, cart.subtotal / DELIVERY.offerteDes));
    sums.replaceChildren(sum(many(n), euros(cart.subtotal)), ...(del ? [sum('Livraison', cart.fee ? euros(cart.fee) : 'Offerte')] : []), sum('Total', euros(cart.total), 'sums__total'));
    go.textContent = del ? 'Me faire livrer' : 'Choisir l’heure de retrait';
    const want = n ? [lines, gauge, sums, go] : [empty];
    if (want.some((x, i) => body.children[i] !== x) || body.children.length !== want.length) body.replaceChildren(...want);
  } else if (step === 'coordonnees') {
    for (const f of [F.rue, F.ville, F.acces]) f.el.hidden = !del;
    place.hidden = del; place.textContent = `Retrait chez ${[shop.name, shop.address].filter(Boolean).join(', ')}`;
    when.options[0].textContent = `Dès que possible (${minutes((del ? DELIVERY : PICKUP).delai)})`;
    pay.textContent = del ? 'Vous réglez au livreur, par carte ou en espèces.' : 'Vous réglez au comptoir, par carte ou en espèces.';
    send.textContent = `Commander · ${euros(cart.total)}`;
    if (body.firstChild !== form) body.replaceChildren(form);
  } else {
    const o = placed, d = o.service === 'livraison';
    const four = o.lines.every((l) => !itemById(l.id).dish);
    const stages = ['Commande reçue', ...(four ? ['Au four', 'En carton'] : ['En cuisine', 'Emballée']), d ? 'En route' : 'Prête au comptoir'];
    body.replaceChildren(h('div', { class: 'done' },
      h('img', { class: 'done__box', src: fileUrl(`img/cartons/${shopId}-${RESTO ? 'ouvert' : 'ferme'}.webp`), alt: '', width: 420, height: 352 }),
      h('p', { class: 'done__t' }, `Merci ${o.who} !`), h('p', {}, d ? `Livraison vers ${o.hour}, ${o.address}` : `À retirer vers ${[o.hour, shop.address].filter(Boolean).join(', ')}`),
      h('ol', { class: 'track', role: 'list' }, ...stages.map((t, i) => h('li', { class: i ? '' : 'is-on', 'aria-current': i ? null : 'step' }, t))),
      h('ul', { class: 'done__lines', role: 'list' }, ...o.lines.map((l) => h('li', {}, `${l.qty} × ${itemById(l.id).name}`))),
      h('dl', { class: 'sums' }, sum(d ? 'À régler au livreur' : 'À régler au comptoir', euros(o.total), 'sums__total')),
      h('p', { class: 'fine' }, 'Démonstration : aucune commande n’est vraiment en route.'),
      h('button', { type: 'button', class: 'cta', onclick: () => { setStep('panier'); if (layer) closeLayer(); } }, 'Revenir à la carte')));
  }
}

/* ---------- la fiche : le produit tout de suite, d’abord en image, puis en 3D au même endroit ---------- */
const canvas = h('canvas', { class: 'pz__scene', 'aria-hidden': 'true' }), pic = h('img', { alt: '' }), still = h('div', { class: 'pz__still', 'aria-hidden': 'true' }, pic);
const pzName = h('h2', { class: 'pz__name' }), pzIngs = h('p', { class: 'pz__ings' });
const pzOwn = h('div', { class: 'opts' }), pzMore = h('div', { class: 'opts' });
const pzOpen = h('button', { type: 'button', class: 'pz__open', 'aria-expanded': 'false', onclick: () => compose(!composing) }, 'Personnaliser');
const pzExtras = h('fieldset', {}, h('legend', {}, `Ajouter, ${MAX_PLUS} au maximum`), pzMore);
const pzMake = h('div', { class: 'pz__make', hidden: true }, h('fieldset', {}, h('legend', {}, 'Dans votre pizza'), pzOwn), pzExtras);
const pzQty = stepper('Quantité', (d) => { cur.qty = Math.max(1, Math.min(MAX, cur.qty + d)); paintProduct(); });
const pzAdd = h('button', { type: 'button', class: 'cta', onclick: () => confirmProduct() });
const pzClose = h('button', { type: 'button', class: 'round pz__close', 'aria-label': 'Fermer la fiche', onclick: () => closeLayer() }, svg(CROSS));
const table = surTable('./'); // en bas de la photo, au-dessus de la fiche
const sheet = h('div', { class: 'pz__sheet' }, h('div', { class: 'pz__head' }, pzName, pzOpen), pzIngs, pzMake, h('div', { class: 'pz__buy' }, pzQty.el, pzAdd));
const dialog = h('dialog', { class: 'pz', 'aria-label': 'Détail du produit' }, still, canvas, pzClose, table.el, sheet);
dialog.addEventListener('cancel', (e) => { e.preventDefault(); closeLayer(); });
let vol = null; // l’image du plat, en route de sa ligne vers la fiche
const load = () => import('../stage/index.js');
let cur = { id: ITEMS[0].id, qty: 1, without: new Set(), plus: new Set(), key: null, busy: false }, stage = null, flat = false, size = 0;
function insets() {
  const W = dialog.clientWidth, H = dialog.clientHeight; if (!W) return;
  const side = sheet.offsetWidth < W * 0.8, i = side ? { top: H * 0.1, right: sheet.offsetWidth + 10, bottom: H * 0.06, left: 10 } : { top: 34, right: 6, bottom: sheet.offsetHeight + 4, left: 6 };
  const w = W - i.left - i.right, hh = H - i.top - i.bottom, d = Math.min(w, hh) * 0.86;
  size = d; Object.assign(still.style, { width: d + 'px', height: d + 'px', left: i.left + (w - d) / 2 + 'px', top: i.top + (hh - d) / 2 + 'px' });
  stage?.setInsets(i); table.el.style.bottom = side ? '14px' : `${sheet.offsetHeight + 10}px`;
}
async function ensureStage(landed) {
  if (stage || flat) return;
  try {
    if (!document.createElement('canvas').getContext('webgl2')) throw new Error('WebGL absent');
    const [{ createPizzaStage }] = await Promise.all([load(), landed]); // la scène se prépare une fois le plat posé : le vol reste fluide
    if (stage) return;
    stage = createPizzaStage(canvas, { quality: 'auto', reducedMotion: calm(), change: 'quick', ...shop.stage });
    if (import.meta.env.DEV) window.__stage = stage;
    stage.on('error', (e) => { if (!e?.code || e.code === 'webgl' || e.code === 'init') { flat = true; stage = null; } dialog.classList.remove('is-3d'); });
    stage.on('phase', (e) => { if (e.phase === 'base' && e.id === cur.id) dialog.classList.add('is-3d'); });
    stage.on('settled', (e) => { if (e.id === cur.id) dialog.classList.add('is-3d'); });
    stage.pause();
  } catch { flat = true; }
}
function openProduct(id, key = null, image = null) {
  vol?.fly.cancel(); vol = null;
  const l = key && cart.find(key);
  if (image && !calm()) { const line = image.closest('li'); vol = { fly: envol(image, { band: line, src: l?.photo ?? img(id), top: line.closest('.menu') ? top.getBoundingClientRect().bottom : 0 }) }; }
  cur = { id, key: l ? key : null, qty: l?.qty ?? 1, without: new Set(l?.without ?? []), plus: new Set(l?.plus ?? []), busy: false };
  const p = itemById(id);
  dialog.dataset.pizza = id; dialog.classList.toggle('is-face', !!p.face); if (shopId === 'brace-viva') setTokens(dialog, id);
  table.montrer(id, p.name); pzName.textContent = p.name; pic.src = l?.photo ?? img(id); pzIngs.textContent = ingredientLabels(p).join(', ');
  const own = removable(p), more = extras(p); pzOpen.hidden = !own.length; pzExtras.hidden = !more.length; // un plat ou une boisson se prend tel quel
  pzOwn.replaceChildren(...own.map((x) => option(x))); pzMore.replaceChildren(...more.map((x) => option(x, true)));
  compose(cur.without.size + cur.plus.size > 0, false); // une ligne déjà personnalisée se rouvre sur ses choix
  paintProduct(); openLayer('product'); fitName();
}
/* « Personnaliser » : la liste des ingrédients laisse la place à deux groupes de boutons. On touche, la pizza et le prix changent. */
let composing = false;
function option(i, plus = false) {
  const set = plus ? cur.plus : cur.without, words = plus ? [`Ajouter ${lower(i.label)}, ${euros(i.price)}`] : [i.label];
  const b = h('button', { type: 'button', class: plus ? 'opt opt--plus' : 'opt', 'data-ing': i.id, 'aria-label': words[0], onclick: () => { if (!set.delete(i.id)) set.add(i.id); changed(); } },
    h('span', { class: 'opt__mark', 'aria-hidden': 'true' }, svg(CHECK, 2.6), svg(PLUS, 2.4)), h('span', { class: 'opt__name' }, i.short), plus ? h('span', { class: 'opt__price' }, `+${euros(i.price)}`) : null);
  return b;
}
const recipe = () => ({ without: [...cur.without], plus: [...cur.plus] });
function changed() { stage?.compose(recipe()); paintProduct(); }
function compose(on, back = true) {
  composing = on; pzMake.hidden = !on; pzIngs.hidden = on; dialog.classList.toggle('is-composing', on);
  pzOpen.textContent = on ? 'Annuler' : 'Personnaliser'; pzOpen.setAttribute('aria-expanded', on);
  if (!on && back) { cur.without.clear(); cur.plus.clear(); changed(); } // « Annuler » revient à la pizza de la carte
  if (on) stage?.compose({ ready: true }); // places et ombres arrivent pendant qu’on lit
  if (dialog.open) { sheet.scrollTop = 0; insets(); } paintProduct(); fitName();
}
/** Le nom et « Personnaliser » tiennent sur la même ligne, dans tous les styles : un nom long se fait plus petit. */
function fitName() {
  const s = pzName.style; s.fontSize = ''; const room = () => pzName.scrollWidth > pzName.clientWidth || pzName.offsetHeight > 2.3 * parseFloat(getComputedStyle(pzName).fontSize);
  for (let size = parseFloat(getComputedStyle(pzName).fontSize); pzName.clientWidth && size > 19 && room();) s.fontSize = `${(size -= 1)}px`;
}
function paintProduct() {
  pzQty.set(cur.qty, 1); pzAdd.textContent = `${cur.key ? 'Mettre à jour' : 'Ajouter'} · ${euros(cur.qty * cart.unit(cur.id, [...cur.plus]))}`;
  for (const b of pzOwn.children) b.setAttribute('aria-pressed', !cur.without.has(b.dataset.ing));
  for (const b of pzMore.children) { const on = cur.plus.has(b.dataset.ing); b.setAttribute('aria-pressed', on); b.disabled = !on && cur.plus.size >= MAX_PLUS; }
}
async function showProduct() {
  const mine = vol; dialog.classList.remove('is-3d'); for (const c of ['is-flying', 'with-flight']) dialog.classList.toggle(c, !!mine); // with-flight reste : sinon la fiche rejouerait son ouverture à l’arrivée du plat
  dialog.showModal(); insets(); sheet.scrollTop = 0;
  const { id } = cur, at = { x: still.offsetLeft + size / 2, y: still.offsetTop + size / 2 };
  let landed = null;
  if (mine) {
    const box = dialog.getBoundingClientRect();
    landed = mine.fly.go({ x: box.left + at.x, y: box.top + at.y, d: size, over: dialog }).then(async () => {
      if (vol !== mine) return;
      await pic.decode().catch(() => {}); if (vol !== mine) return;
      dialog.classList.remove('is-flying'); mine.fly.release(); vol = null; // la même image attend dans la fiche, puis la 3D
    });
  }
  await ensureStage(landed);
  if (!stage || layer !== 'product' || cur.id !== id) return;
  insets(); stage.resume(); await stage.clear(); await stage.compose(recipe()); stage.show(id, { mode: 'table', from: size, at, when: landed });
}
async function confirmProduct() {
  if (cur.busy) return;
  cur.busy = true;
  const { id, key, qty, without, plus } = cur, mine = cur, made = without.size + plus.size > 0;
  const photo = made && itemById(id).extras.length && stage && dialog.classList.contains('is-3d') ? await stage.photo(192) : null; // la vraie photo de la pizza composée
  if (cur !== mine || layer !== 'product') return; // fermée entre-temps
  const line = { without: [...without], plus: [...plus], ...(typeof photo === 'string' && photo.startsWith('data:image/') && { photo }) };
  if (key) cart.replace(key, qty, line);
  else { cart.add(id, qty, line); if (!under) fly(pic, line.photo); }
  closeLayer();
}

/* ---------- calques : le bouton retour du téléphone les referme ---------- */
let layer = null, under = null, from = null;
function openLayer(name) {
  if (name === 'cart' && docked()) return title.focus();
  if (layer === name) return;
  under = layer; history.pushState({ layer: name }, ''); apply(name);
}
function closeLayer() { if (layer) history.back(); }
function apply(name) {
  const was = layer; layer = name;
  if (name && !was) from = document.activeElement;
  root.classList.toggle('is-locked', name === 'product' || (name === 'cart' && modal()));
  if (was === 'product' && name !== 'product') { vol?.fly.cancel(); vol = null; dialog.close(); stage?.clear(); stage?.pause(); }
  const open = name === 'cart' && !docked();
  basket.classList.toggle('is-open', open); basket.inert = !open && !docked(); for (const el of [top, menu]) el.inert = open && modal();
  bar.inert = open; bar.classList.toggle('is-open', open); bar.setAttribute('aria-expanded', open);
  if (open) { if (step === 'confirmee' && was !== 'cart' && cart.count) step = 'panier'; paintBasket(); title.focus({ preventScroll: true }); }
  if (name === 'product') showProduct();
  if (!name && from?.isConnected) { from.focus({ preventScroll: true }); from = null; }
}
addEventListener('popstate', (e) => apply(e.state?.layer ?? null));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && layer === 'cart') closeLayer(); });
DOCKED.addEventListener('change', () => { if (layer === 'cart') closeLayer(); else apply(layer); });
addEventListener('hashchange', () => location.reload()); // un autre style
if (history.state?.layer) history.replaceState(null, '');

/* ---------- vers le panier ---------- */
function bump() { if (!calm()) barN.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.55)' }, { transform: 'scale(1)' }], { duration: 420, easing: 'cubic-bezier(.3,1.6,.5,1)' }); }
function fly(pic, src = null) {
  if (calm()) return;
  const a = pic.getBoundingClientRect(), t = (docked() || layer === 'cart' ? title : bar).getBoundingClientRect(), under = Math.max(0, t.bottom - innerHeight + 12); // barre encore rangée sous l’écran
  const ghost = pic.cloneNode(); ghost.className = 'ghost'; ghost.removeAttribute('loading'); if (src) ghost.src = src; document.body.append(ghost);
  Object.assign(ghost.style, { left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px' });
  const dx = t.left + Math.min(40, t.width / 2) - (a.left + a.width / 2), dy = t.top - under + t.height / 2 - (a.top + a.height / 2), k = 30 / a.width;
  ghost.animate([{ transform: 'none', easing: 'cubic-bezier(.3,0,.6,1)' }, { transform: `translate(${dx * 0.45}px,${Math.min(dy * 0.35, 0) - 50}px) scale(${(1 + k) / 2.2}) rotate(-120deg)`, offset: 0.45, easing: 'cubic-bezier(.5,0,.8,.6)' }, { transform: `translate(${dx}px,${dy}px) scale(${k}) rotate(-300deg)`, opacity: 0.9 }],
    { duration: 620 }).onfinish = () => { ghost.remove(); bump(); };
}

/* ---------- tout suit le panier ---------- */
let before = cart.service;
function paint() {
  const n = cart.count, del = cart.service === 'livraison', roll = cart.service !== before && !calm(); before = cart.service;
  seg.set(); promise.textContent = del ? `Chez vous en ${minutes(DELIVERY.delai)}. ${euros(DELIVERY.prix)}, offerte dès\u00a0${euros(DELIVERY.offerteDes)}.` : `Prête en ${minutes(PICKUP.delai)}, 1\u00a0€ de moins par pizza.`;
  for (const i of items) {
    i.price.set(cart.unit(i.p.id), { roll }); const l = cart.find(i.p.id);
    i.el.classList.toggle('is-in', !!l); i.add.hidden = !!l; i.qty.el.hidden = !l; if (l) i.qty.set(l.qty);
  }
  barN.textContent = n;
  barN.hidden = barT.hidden = corner && !n; bar.classList.toggle('is-on', n > 0 || corner); bar.setAttribute('aria-label', n ? `Voir le panier, ${many(n)}, ${euros(cart.total)}` : 'Panier vide'); barT.textContent = euros(cart.total); bar.tabIndex = n || corner ? 0 : -1;
  if (step === 'panier' || step === 'coordonnees' || n) paintBasket();
}
cart.onChange(paint);

const skin = await shop.skin();
await Promise.race([Promise.all(skin.fonts.map((f) => document.fonts.load(f))), new Promise((ok) => setTimeout(ok, 2000))]).catch(() => {});
document.title = `Commander chez ${shop.name}`;
document.getElementById('app').replaceWith(h('div', { class: 'app' }, top, menu, basket, bar), dialog);
paint(); paintBasket(); apply(null); new ResizeObserver(insets).observe(sheet); addEventListener('resize', () => { fitName(); insets(); });
requestAnimationFrame(() => root.classList.add('is-on'));
if (chips) { follow(); addEventListener('scroll', follow, { passive: true, capture: true }); addEventListener('resize', follow); }
// au calme, la scène se prépare et les modèles se téléchargent : la première fiche s’ouvre sans attendre
(window.requestIdleCallback ?? ((f) => setTimeout(f, 900)))(async () => { await ensureStage(); stage?.prefetch([...ITEMS].sort((a, b) => !!a.dish - !!b.dish).map((p) => p.id)); }, { timeout: 2500 });
if (!navigator.connection?.saveData) (window.requestIdleCallback ?? ((f) => setTimeout(f, 1500)))(() => load().catch(() => {})); // le moteur 3D est là avant la première fiche
