// L'accordage (MoteurSon.preparer) mesuré en Node : la plus longue tâche, vue par un pouls qui bat dès que la main
// revient à la boucle d'événements. Un faux contexte audio suffit : la fonderie synthétise ses tampons en JavaScript.

import test from 'node:test';
import assert from 'node:assert/strict';
import { MoteurSon } from '../src/son/moteur.js';
import { compiler } from '../src/langue/compile.js';

function fauxContexte(sampleRate = 44100) {
  const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const noeud = () => new Proxy({ connect() {}, disconnect() {} }, { get: (o, k) => (k in o ? o[k] : (o[k] = param())) });
  return {
    sampleRate,
    currentTime: 0,
    destination: noeud(),
    createGain: noeud,
    createBiquadFilter: noeud,
    createDynamicsCompressor: noeud,
    createConvolver: noeud,
    createStereoPanner: noeud,
    createBufferSource: noeud,
    createBuffer: (n, l, sr) => ({ numberOfChannels: n, length: l, sampleRate: sr, copyToChannel() {}, getChannelData: () => new Float32Array(l) }),
  };
}

// Ce que voit un pouls qui bat dès que la main revient à la boucle d'événements, pendant « travail » : combien de fois
// il a battu (chaque battement est une cession), et l'écart le plus grand entre deux battements (la plus longue tâche).
async function pouls(travail) {
  let dernier = performance.now();
  let max = 0;
  let battements = 0;
  const minuterie = setInterval(() => {
    const t = performance.now();
    max = Math.max(max, t - dernier);
    dernier = t;
    battements++;
  }, 0);
  const t0 = performance.now();
  try {
    await travail();
  } finally {
    clearInterval(minuterie); // un travail qui rejette ne doit pas laisser battre le pouls : le test ne finirait plus
  }
  const total = performance.now() - t0;
  max = Math.max(max, performance.now() - dernier);
  return { max, total, battements };
}

// Une pièce dense : cent vingt tampons distincts (verre, corde, cloche, pluie), une attaque toutes les demi-secondes.
const NOTES = ['do', 'ré', 'mi', 'fa', 'sol', 'la', 'si'];
const LIGNES = Array.from({ length: 120 }, (_, i) => {
  const note = `${NOTES[i % 7]}${3 + (i % 3)}`;
  const organe = ['verre', 'corde', 'cloche', 'pluie'][i % 4];
  if (organe === 'pluie') return `à ${i * 0.5}s pluie densité 0.3 durée ${2 + (i % 5)}s hauteur ${note}`;
  return `à ${i * 0.5}s ${organe} ${note} durée ${1 + (i % 4)}s force ${0.3 + (i % 5) / 10}`;
});
const DENSE = compiler(`titre « dense »\ntempo 60\nespace sec\n${LIGNES.join('\n')}\n`).evenements;

test('l’accordage en temps réel cède : sur une pièce dense, la main revient sans cesse ; hors ligne, une seule tâche, comme avant', async () => {
  // Ni seuil de temps ni rapport de durées : ils dépendent de la charge de la machine (une pause d'ordonnancement
  // faisait rougir la suite sans défaut). Ce qui se compte : les cessions. Les 50 ms se mesurent dans le vrai
  // navigateur (la fumée, et la mesure du Studio).
  assert.equal(DENSE.length, 120);
  const accorder = async (ceder) => {
    const moteur = new MoteurSon(fauxContexte()); // la réponse impulsionnelle de l'espace se calcule ici, hors mesure
    const mesure = await pouls(() => moteur.preparer(DENSE, { ceder }));
    return { ...mesure, tampons: moteur.cache.taille };
  };
  // Hors ligne (« ceder: false ») : rien ne change, toute la préparation tient dans une tâche — le pouls ne bat pas
  // pendant qu'elle dure.
  const horsLigne = await accorder(false);
  assert.ok(horsLigne.battements <= 1, `hors ligne : ${horsLigne.battements} cessions en ${horsLigne.total.toFixed(0)} ms`);
  // En temps réel : la préparation, découpée en tranches de quelques millisecondes, rend la main tout du long.
  const direct = await accorder(true);
  assert.ok(direct.battements >= 3, `en temps réel : ${direct.battements} cessions en ${direct.total.toFixed(0)} ms (plus longue tâche ${direct.max.toFixed(1)} ms)`);
  // Autant de tampons fondus dans les deux cas.
  assert.equal(direct.tampons, horsLigne.tampons);
  assert.ok(direct.tampons >= 100);
});
