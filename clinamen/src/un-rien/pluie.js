// La lumière d'« Un rien » : un canevas 2D, des traits. Une colonne par possible ; son épaisseur est son poids ; le
// tremblement de la pluie entière est la température ; les points creux, dans le vide, sont le poids du silence.
// Ivoire sur noir, or pour l'écart : rien ne se colore tant que rien ne dévie.

import { creerPRNG } from '../hasard.js';

const FOND = '#050508';
const IVOIRE = '#ede6d6';
const OR = '#e5c687';

const TRAITS_PAR_COLONNE = 7;
const POINTS_DE_SILENCE_MAX = 60;
const TAU = Math.PI * 2;

export function creerPluie(canvas, { colonnes, reduit = false }) {
  const c = canvas.getContext('2d');
  // Le hasard du dessin a sa propre graine : il ne décide d'aucun son.
  const hasard = creerPRNG('un rien — la pluie');
  let largeur = 1;
  let hauteur = 1;

  const traits = [];
  for (let col = 0; col < colonnes; col++) {
    for (let k = 0; k < TRAITS_PAR_COLONNE; k++) {
      traits.push({
        col,
        y: (k + hasard.next()) / TRAITS_PAR_COLONNE,
        long: hasard.entre(0.035, 0.085),
        vitesse: hasard.entre(0.1, 0.19),
        phase: hasard.entre(0, TAU),
        frequence: hasard.entre(9, 17),
      });
    }
  }
  // Un point creux par unité de poids du silence, chacun dans un vide (entre deux colonnes, ou au bord).
  const points = [];
  for (let k = 0; k < POINTS_DE_SILENCE_MAX; k++) {
    points.push({ vide: (k * 7 + 3) % (colonnes + 1), y: hasard.next(), vitesse: hasard.entre(0.07, 0.13) });
  }
  const ecarts = [];
  const murmures = [];
  const ronds = [];

  const pas = () => largeur / colonnes;
  const xDe = (col) => (col + 0.5) * pas();

  function redimensionner() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    largeur = Math.max(1, canvas.clientWidth);
    hauteur = Math.max(1, canvas.clientHeight);
    canvas.width = Math.round(largeur * dpr);
    canvas.height = Math.round(hauteur * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Un trait s'écarte de sa colonne et rencontre sa voisine : la diagonale dorée, et le point où ils se touchent.
  function ecarter(col, y = null, sens = 0) {
    let versOu = sens || (hasard.next() < 0.5 ? -1 : 1);
    if (col + versOu < 0 || col + versOu >= colonnes) versOu = -versOu;
    const y0 = y ?? hasard.entre(0.18, 0.7) * hauteur;
    ecarts.push({ x0: xDe(col), y0, x1: xDe(col + versOu), y1: y0 + Math.min(pas() * 1.25, 80), age: 0 });
    if (ecarts.length > 80) ecarts.shift();
  }

  // Un possible non tiré murmure : un point ivoire sur sa colonne.
  function murmurer(col) {
    murmures.push({ x: xDe(col), y: hasard.entre(0.18, 0.78) * hauteur, age: 0 });
    if (murmures.length > 120) murmures.shift();
  }

  // Le silence, touché ou tiré : un rond creux dans le vide.
  function taire(x = null, y = null) {
    ronds.push({ x: x ?? hasard.entier(1, colonnes - 1) * pas(), y: y ?? hasard.entre(0.18, 0.78) * hauteur, age: 0 });
    if (ronds.length > 60) ronds.shift();
  }

  function dessiner({ poids, silence, temperature }, dt) {
    const p = pas();
    c.globalAlpha = 1;
    c.fillStyle = FOND;
    c.fillRect(0, 0, largeur, hauteur);

    // À température zéro la pluie est presque figée ; à un et au-delà elle tombe à son allure.
    const allure = reduit ? 0.25 : 0.12 + 0.88 * Math.min(1, temperature);
    const tremblement = reduit ? 0 : p * (0.012 * temperature + 0.03 * Math.max(0, temperature - 1));
    const t = performance.now() / 1000;

    c.lineCap = 'round';
    c.strokeStyle = IVOIRE;
    for (let col = 0; col < colonnes; col++) {
      const lourd = poids[col] || 0;
      c.globalAlpha = lourd > 0 ? Math.min(0.95, 0.58 + 0.07 * lourd) : 0.24;
      c.lineWidth = Math.min(p * 0.42, lourd > 0 ? 1 + 1.15 * Math.sqrt(lourd) : 1);
      c.beginPath();
      for (let k = 0; k < TRAITS_PAR_COLONNE; k++) {
        const trait = traits[col * TRAITS_PAR_COLONNE + k];
        trait.y += trait.vitesse * allure * dt;
        if (trait.y - trait.long > 1) trait.y -= 1 + trait.long;
        const x = xDe(col) + tremblement * Math.sin(t * trait.frequence + trait.phase);
        c.moveTo(x, (trait.y - trait.long) * hauteur);
        c.lineTo(x, trait.y * hauteur);
      }
      c.stroke();
    }

    // Le poids du silence : des points creux dans le vide.
    c.globalAlpha = 0.5;
    c.lineWidth = 1;
    c.beginPath();
    const nbPoints = Math.min(POINTS_DE_SILENCE_MAX, silence);
    for (let k = 0; k < nbPoints; k++) {
      const point = points[k];
      point.y += point.vitesse * allure * dt;
      if (point.y > 1.02) point.y -= 1.04;
      const x = Math.min(largeur - 4, Math.max(4, point.vide * p));
      c.moveTo(x + 2.2, point.y * hauteur);
      c.arc(x, point.y * hauteur, 2.2, 0, TAU);
    }
    c.stroke();

    // Les murmures du halo.
    c.fillStyle = IVOIRE;
    for (let i = murmures.length - 1; i >= 0; i--) {
      const m = murmures[i];
      m.age += dt;
      if (m.age > 0.7) { murmures.splice(i, 1); continue; }
      c.globalAlpha = 0.5 * (1 - m.age / 0.7);
      c.beginPath();
      c.arc(m.x, m.y, 1.8, 0, TAU);
      c.fill();
    }

    // Le silence, touché ou tiré.
    c.strokeStyle = IVOIRE;
    c.lineWidth = 1;
    for (let i = ronds.length - 1; i >= 0; i--) {
      const r = ronds[i];
      r.age += dt;
      if (r.age > 1) { ronds.splice(i, 1); continue; }
      c.globalAlpha = 0.7 * (1 - r.age);
      c.beginPath();
      c.arc(r.x, r.y, 4 + 14 * r.age, 0, TAU);
      c.stroke();
    }

    // Les écarts : la diagonale dorée, le point de la rencontre, son onde.
    c.strokeStyle = OR;
    c.fillStyle = OR;
    for (let i = ecarts.length - 1; i >= 0; i--) {
      const e = ecarts[i];
      e.age += dt;
      if (e.age > 1.6) { ecarts.splice(i, 1); continue; }
      const avance = Math.min(1, e.age / 0.09);
      const vie = 1 - e.age / 1.6;
      const x = e.x0 + (e.x1 - e.x0) * avance;
      const y = e.y0 + (e.y1 - e.y0) * avance;
      c.globalAlpha = Math.min(1, 0.25 + vie);
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(e.x0, e.y0);
      c.lineTo(x, y);
      c.stroke();
      if (avance >= 1) {
        c.beginPath();
        c.arc(e.x1, e.y1, 3, 0, TAU);
        c.fill();
        c.globalAlpha = 0.6 * vie * vie;
        c.lineWidth = 1;
        c.beginPath();
        c.arc(e.x1, e.y1, 3 + 26 * (1 - vie), 0, TAU);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
  }

  redimensionner();
  return { redimensionner, dessiner, ecarter, murmurer, taire, largeur: () => largeur, xDe };
}
