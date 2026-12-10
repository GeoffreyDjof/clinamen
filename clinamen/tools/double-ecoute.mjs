// Décodeur de la double écoute (langue 2, « chiffre ») — la pierre de Rosette du dialecte.
//
// Un spectre chiffré désaccorde chacun de ses partiels (sauf le premier, qui sert de diapason) de +delta ou −delta
// cents pendant une trame : un bit par partiel et par trame. Ce module relit ces bits DANS LE SON SEUL
// (canal gauche, dont les partiels ne portent pas de micro-battement), à partir de ce que la partition déclare :
// instant, fondamentale, nombre de partiels, étirement, trame.
//
// Usage en module : decoderMessage(pcmGauche, sampleRate, message) → { bits, justes, total, tauxErreur, valeurs }
// Rien ici n'est secret : ce fichier est publié avec l'instrument.

// Le segment [i0, i0+n) sous une fenêtre de Hann : calculé une fois, toutes les mesures d'une trame s'y font.
function fenetrer(x, i0, n) {
  const segment = new Float64Array(n);
  for (let i = 0; i < n; i++) segment[i] = (x[i0 + i] || 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)));
  return segment;
}

// Puissance du segment à la fréquence f : corrélation avec une exponentielle complexe, échantillon par échantillon.
// (Pas de décimation : sans filtre, elle repliait des partiels aigus sur la raie mesurée — à 48 kHz, le septième et
// le neuvième partiel d'un spectre de 250 Hz tombaient exactement sur son diapason.)
function puissanceA(segment, sampleRate, f) {
  const w = (2 * Math.PI * f) / sampleRate;
  const dc = Math.cos(w);
  const ds = Math.sin(w);
  let c = 1;
  let s = 0;
  let re = 0;
  let im = 0;
  for (let i = 0; i < segment.length; i++) {
    const v = segment[i];
    re += v * c;
    im -= v * s;
    const nc = c * dc - s * ds;
    s = c * ds + s * dc;
    c = nc;
  }
  return re * re + im * im;
}

// Le sommet d'une grille de fréquences, affiné par interpolation parabolique.
function sommet(segment, sampleRate, debut, fin, pas) {
  const points = [];
  let iMax = 0;
  for (let f = debut, idx = 0; f <= fin; f += pas, idx++) {
    const p = puissanceA(segment, sampleRate, f);
    points.push([f, p]);
    if (p > points[iMax][1]) iMax = idx;
  }
  if (points.length === 0) return null;
  if (iMax > 0 && iMax < points.length - 1) {
    const a = points[iMax - 1][1];
    const b = points[iMax][1];
    const c2 = points[iMax + 1][1];
    const denom = a - 2 * b + c2;
    if (denom !== 0) return { hz: points[iMax][0] + ((0.5 * (a - c2)) / denom) * pas, grille: points[iMax][0], puissance: b };
  }
  return { hz: points[iMax][0], grille: points[iMax][0], puissance: points[iMax][1] };
}

// Fréquence de la raie la plus forte autour de fNom (±1,2 %) : une grille large la situe, une grille fine la mesure.
// Le pas fin ne dépasse pas un huitième de la demi-largeur d'une raie (2·sr/n pour une fenêtre de Hann) : sans cela,
// dans l'aigu ou sur une longue trame, le sommet passait entre deux points de la grille.
function estimerSurSegment(segment, sampleRate, fNom, largeurRelative = 0.012) {
  const largeur = fNom * largeurRelative;
  const pas = Math.max(0.01, largeur / 48);
  const large = sommet(segment, sampleRate, fNom - largeur, fNom + largeur, pas);
  if (!large) return { hz: fNom, puissance: 0 };
  const fin = Math.min(pas / 4, sampleRate / segment.length / 4);
  return sommet(segment, sampleRate, large.grille - pas, large.grille + pas + fin / 2, fin) ?? large;
}

// Estime la fréquence d'un partiel autour de fNom dans [i0, i0+n) : { hz, puissance }.
export function estimerFrequence(x, sampleRate, i0, n, fNom, largeurRelative = 0.012) {
  const { hz, puissance } = estimerSurSegment(fenetrer(x, i0, n), sampleRate, fNom, largeurRelative);
  return { hz, puissance };
}

export function decoderMessage(gauche, sampleRate, message, { marge = 0.14 } = {}) {
  const { t, dur, fondamentale, partiels, etirement = 1, trame, bits: attendus } = message;
  const nbTrames = Math.floor((dur - 0.25) / trame);
  const lus = [];
  let justes = 0;
  let total = 0;
  for (let j = 0; j < nbTrames; j++) {
    const i0 = Math.floor((t + j * trame + marge * trame) * sampleRate);
    const n = Math.floor(trame * (1 - 2 * marge) * sampleRate);
    if (i0 + n > gauche.length) break;
    const segment = fenetrer(gauche, i0, n);
    const { hz: diapason, puissance } = estimerSurSegment(segment, sampleRate, fondamentale);
    // Pas de diapason (silence, ou fondamentale impossible) : la trame ne dit rien, on ne lui fait rien dire.
    if (!(puissance > 0)) continue;
    for (let k = 2; k <= partiels; k++) {
      const nominal = diapason * Math.pow(k, etirement);
      if (nominal > sampleRate * 0.4) break;
      const mesure = estimerSurSegment(segment, sampleRate, nominal).hz;
      const bit = mesure > nominal ? '1' : '0';
      const rang = (j * (partiels - 1) + (k - 2)) % attendus.length;
      lus.push({ rang, bit, cents: 1200 * Math.log2(mesure / nominal) });
      if (bit === attendus[rang]) justes++;
      total++;
    }
  }
  // Le message est répété tant que dure le spectre : vote à la majorité, bit par bit.
  const votes = Array.from({ length: attendus.length }, () => [0, 0]);
  for (const l of lus) votes[l.rang][l.bit === '1' ? 1 : 0]++;
  const majorite = votes.map(([z, u]) => (u + z === 0 ? '?' : u > z ? '1' : '0')).join('');
  const valeurs = [];
  for (let i = 0; i + 8 <= majorite.length; i += 8) {
    const octet = majorite.slice(i, i + 8);
    valeurs.push(octet.includes('?') ? undefined : octet[0] === '0' ? null : parseInt(octet.slice(1), 2));
  }
  const bitsJustesApresVote = [...majorite].filter((b, i) => b === attendus[i]).length;
  return {
    total,
    justes,
    tauxErreur: total > 0 ? 1 - justes / total : 1,
    majorite,
    bitsJustesApresVote,
    longueur: attendus.length,
    valeurs,
    centsMoyen: lus.length ? lus.reduce((s, l) => s + Math.abs(l.cents), 0) / lus.length : 0,
  };
}

export function valeursAttendues(bits) {
  const v = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) v.push(bits[i] === '0' ? null : parseInt(bits.slice(i + 1, i + 8), 2));
  return v;
}
