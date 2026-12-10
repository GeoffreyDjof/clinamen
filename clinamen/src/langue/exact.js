// Fonctions transcendantes exactes au bit entre moteurs JavaScript.
//
// Math.pow, Math.exp et Math.log sont laissées à la bibliothèque de chaque moteur : V8 et JavaScriptCore
// rendent parfois des résultats qui diffèrent du dernier bit (440·2^(−6,93/12) vaut 294,8545636329287 Hz
// sous l'un et …288 sous l'autre). Pour qu'une partition en langue 2 donne exactement les mêmes événements
// partout, tout ce que le noyau calcule passe par ces fonctions, qui n'emploient que + − × ÷ dans un ordre fixe :
// IEEE-754 garantit alors le même résultat dans tous les moteurs. Précision relative de l'ordre de 1e-15 dans le
// domaine musical (quelques ulp de Math.pow sur la tessiture MIDI) ; hors de là elle se relâche — exp2(3) vaut
// 7,999999999999998, exp déborde un peu avant 709,78 — sans que cela décide de rien : ce qui compte ici est
// l'identité des bits d'un moteur à l'autre, que défend la table d'or de tests/exact.test.mjs.

const LN2 = 0.6931471805599453;
const INV_LN2 = 1.4426950408889634;
// ln 2 en deux morceaux (réduction de Cody et Waite) : n·LN2_HAUT est exact pour |n| < 2048, ce qui garde
// toute la précision quand l'argument est grand.
const LN2_HAUT = 0.6931471803691238;
const LN2_BAS = 1.9082149292705877e-10;

// ln(x) pour x > 0 : x = m·2^k avec m dans [√½, √2), puis ln(m) = 2·atanh((m−1)/(m+1)) par série.
export function ln(x) {
  if (!(x > 0)) return x === 0 ? -Infinity : NaN;
  if (x === Infinity) return Infinity;
  let m = x;
  let k = 0;
  while (m >= 1.4142135623730951) {
    m *= 0.5;
    k++;
  }
  while (m < 0.7071067811865476) {
    m *= 2;
    k--;
  }
  const z = (m - 1) / (m + 1); // |z| < 0,1716
  const z2 = z * z;
  // Horner sur Σ z^(2j) / (2j+1), 15 termes : reste < 1e-22
  let s = 1 / 29;
  for (let d = 27; d >= 1; d -= 2) s = s * z2 + 1 / d;
  return k * LN2_HAUT + (2 * z * s + k * LN2_BAS);
}

// exp(y) : y = n·ln2 + r avec |r| ≤ ln2/2, exp(r) par série de Taylor (Horner, 18 termes), puis ×2^n exact.
export function exp(y) {
  if (y !== y) return NaN;
  if (y > 709.78) return Infinity;
  if (y < -745.2) return 0;
  const n = Math.round(y * INV_LN2);
  const r = y - n * LN2_HAUT - n * LN2_BAS;
  let s = 1;
  for (let d = 18; d >= 1; d--) s = 1 + (r / d) * s;
  // Multiplication par 2^n, exacte (par doublements successifs)
  let p = 1;
  let b = n < 0 ? 0.5 : 2;
  let e = Math.abs(n);
  while (e > 0) {
    if (e & 1) p *= b;
    b *= b;
    e >>= 1;
  }
  return s * p;
}

export function exp2(x) {
  return exp(x * LN2);
}

export function log2(x) {
  return ln(x) * INV_LN2;
}

// x^y pour x > 0 (et les cas triviaux).
export function puissance(x, y) {
  if (y === 0) return 1;
  if (x === 0) return y > 0 ? 0 : Infinity;
  if (x === 1 || y === 1) return x;
  return exp(y * ln(x));
}

// Hauteur MIDI (fractionnaire) → Hz, la4 = 440 Hz = MIDI 69.
export function midiVersHzExact(midi) {
  return 440 * exp2((midi - 69) / 12);
}

export function hzVersMidiExact(hz) {
  return 69 + 12 * log2(hz / 440);
}

// Tirage de Boltzmann : probabilités ∝ poids^(1/T). T = 0, et lui seul : tout le poids sur le plus lourd (premier en
// cas d'égalité). Calcul en logarithmes (stable quand T est petit : à T minuscule, les plus lourds à égalité se partagent tout), normalisé.
export function boltzmann(poids, temperature) {
  const n = poids.length;
  const p = new Array(n).fill(0);
  if (n === 0) return p;
  let iMax = 0;
  for (let i = 1; i < n; i++) if (poids[i] > poids[iMax]) iMax = i;
  if (!(temperature > 0)) {
    p[iMax] = 1;
    return p;
  }
  const lMax = ln(poids[iMax]);
  let somme = 0;
  for (let i = 0; i < n; i++) {
    p[i] = poids[i] > 0 ? exp((ln(poids[i]) - lMax) / temperature) : 0;
    somme += p[i];
  }
  for (let i = 0; i < n; i++) p[i] /= somme;
  return p;
}

// Entropie de Shannon (bits) d'une distribution normalisée.
export function entropie(p) {
  let h = 0;
  for (const v of p) if (v > 0) h -= v * log2(v);
  return h;
}
