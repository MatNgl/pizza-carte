// Pistes d'animation, en « unités de récit » u : 0 veille, 1 allumage, 2 entrée, 3 cuisson, 4 salle, 5 pied de page.
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;

// interpolation cubique monotone par composante : ni dépassement ni à-coups
export function track(keys) {
  const n = keys.length, xs = keys.map((k) => k[0]), dim = keys[0].length - 1;
  const ms = [];
  for (let d = 1; d <= dim; d++) {
    const dl = [], m = [];
    for (let i = 0; i < n - 1; i++) dl.push((keys[i + 1][d] - keys[i][d]) / (xs[i + 1] - xs[i]));
    m[0] = 0; m[n - 1] = 0;
    for (let i = 1; i < n - 1; i++) {
      if (dl[i - 1] * dl[i] <= 0) m[i] = 0;
      else { const a = xs[i] - xs[i - 1], b = xs[i + 1] - xs[i], w1 = 2 * b + a, w2 = b + 2 * a; m[i] = (w1 + w2) / (w1 / dl[i - 1] + w2 / dl[i]); }
    }
    ms.push(m);
  }
  const out = new Array(dim);
  return (x) => {
    let i = 0; x = clamp(x, xs[0], xs[n - 1]); while (i < n - 2 && x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i], t = (x - xs[i]) / h, t2 = t * t, t3 = t2 * t;
    for (let d = 0; d < dim; d++) out[d] = (2 * t3 - 3 * t2 + 1) * keys[i][d + 1] + (t3 - 2 * t2 + t) * h * ms[d][i] + (3 * t2 - 2 * t3) * keys[i + 1][d + 1] + (t3 - t2) * h * ms[d][i + 1];
    return dim === 1 ? out[0] : out;
  };
}

// [u, px,py,pz, tx,ty,tz, fov, décalage optique x, y]
export const CAM = {
  wide: track([
    [0, .7, 1.05, 14.4, 0, 1.2, 5, 32, .30, -.02],
    [1, .8, 1.05, 12.6, -.1, 1.15, 4, 32, .28, 0],
    [1.95, .7, 1.1, 9.4, -.5, 1.1, 0, 35, .16, 0],
    [2.5, .75, 1.2, 5.6, -1.0, 1.15, -1, 44, .05, 0],
    [2.85, 1.2, 1.0, 3.1, -1.25, 1.45, -1.1, 54, -.28, 0],
    [3.02, 1.35, 1.05, 3.0, -1.1, 1.35, -1.0, 54, -.26, 0],
    [3.25, 1.1, 1.38, 3.75, -.35, .60, .2, 50, -.10, .0],
    [3.88, .85, 1.45, 3.9, -.3, .55, .2, 50, -.12, .0],
    [4.15, 1.0, 1.35, 7.2, -.2, .9, 1.5, 42, -.18, 0],
    [4.55, 1.3, 1.5, 12.6, 0, 1.05, 4, 34, -.36, .02],
    [5, 1.5, 1.55, 14.4, 0, 1.1, 4.5, 34, -.36, .12],
  ]),
  tall: track([
    [0, .5, 1.15, 17.6, 0, 1.2, 5, 50, 0, .20],
    [1, .6, 1.15, 15.4, 0, 1.15, 4, 50, 0, .16],
    [1.95, .6, 1.15, 11.4, -.35, 1.1, 0, 50, 0, .08],
    [2.5, .6, 1.2, 5.9, -1.1, 1.15, -1, 58, 0, .04],
    [2.85, .9, .95, 3.4, -1.45, 1.35, -1.1, 68, 0, .12],
    [3.02, .95, .95, 3.5, -1.4, 1.3, -1.0, 68, 0, .12],
    [3.25, 1.1, 1.42, 4.75, -.45, .62, .2, 62, 0, .08],
    [3.88, 1.0, 1.42, 4.8, -.4, .6, .3, 62, 0, .08],
    [4.15, .8, 1.35, 9.4, -.2, .9, 1.5, 54, 0, .20],
    [4.55, .8, 1.5, 16.4, 0, 1.05, 4, 50, 0, .42],
    [5, .8, 1.5, 17.4, 0, 1.05, 4.5, 50, 0, .55],
  ]),
};

export const STATE = {
  flame: track([[0, 0], [.55, 0], [.72, .10], [1, .20], [1.45, .50], [2, .84], [2.6, 1], [3, 1], [3.25, .72], [3.9, .72], [4.2, .85], [4.55, .55], [4.9, .10], [5, 0]]),
  ember: track([[0, .62], [.6, .66], [1.2, .85], [2, 1], [4.4, 1], [5, .66]]),
  exposure: track([[0, 2.3], [.6, 2.0], [1, 1.35], [1.6, 1.0], [2.6, .92], [3.1, .88], [3.9, .92], [4.3, 1.0], [4.7, 1.2], [5, 2.1]]),
  temp: track([[1, 20], [1.4, 90], [2, 240], [2.45, 330], [2.8, 450], [5, 450]]),
  burn: track([[0, 0], [2.3, 0], [2.95, 1], [5, 1]]),
  match: track([[.38, 0], [.62, 1], [.80, 1], [1.05, 0]]),
};
export const COOK = [3.22, 3.86];           // la pizza touche la pierre -> sort
export const cookSeconds = (u) => clamp((u - COOK[0]) / (COOK[1] - COOK[0])) * 90;
