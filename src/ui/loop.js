import { PIZZAS } from '../data/pizzas.js';
const N = PIZZAS.length;
/** la carte est une boucle : n’importe quel entier donne une pizza */
export const loop = (i) => ((i % N) + N) % N;
/** écart au plus court entre deux rangs */
export const around = (d) => { const v = loop(d); return v > N / 2 ? v - N : v; };
