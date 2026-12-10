import test from 'node:test';
import assert from 'node:assert/strict';

import {
  ExtracteurTremblement,
  GrilleTuringSpectrale,
  SystemeTactile,
  PHI,
} from '../src/lumiere/tactile.js';
import { hauteurModalePourY, hauteurMitoseMiroir } from '../src/son/aeronef.js';
import { gammeMode } from '../src/solfege.js';

test('tactile : ExtracteurTremblement distingue mouvement lent (0,35 Hz) et tremblement fin (6,5 Hz)', () => {
  const dt = 1 / 60;

  // 1. Mouvement lent intentionnel (0,35 Hz, grande amplitude ±0,22)
  const extLent = new ExtracteurTremblement();
  extLent.reinitialiser(0.5, 0.5);
  let maxTrembLent = 0;
  for (let i = 1; i <= 240; i++) {
    const t = i * dt;
    const nx = 0.5 + 0.22 * Math.sin(2 * Math.PI * 0.35 * t);
    const ny = 0.5 + 0.14 * Math.cos(2 * Math.PI * 0.35 * t);
    const r = extLent.mettreAJour(nx, ny, dt);
    if (i > 40 && r.tremblement > maxTrembLent) maxTrembLent = r.tremblement;
  }
  assert.ok(
    maxTrembLent < 0.1,
    `Un geste lent 0,35 Hz ne doit pas déclencher de tremblement (< 0.1), obtenu ${maxTrembLent.toFixed(4)}`
  );

  // 2. Tremblement fin à 6,5 Hz (±0,015 autour de 0,5)
  const extTremb = new ExtracteurTremblement();
  extTremb.reinitialiser(0.5, 0.5);
  let maxTrembFin = 0;
  let maxDeriveNy = 0;
  for (let i = 1; i <= 180; i++) {
    const t = i * dt;
    const nx = 0.5 + 0.015 * Math.sin(2 * Math.PI * 6.5 * t);
    const ny = 0.5 + 0.015 * Math.cos(2 * Math.PI * 6.5 * t);
    const r = extTremb.mettreAJour(nx, ny, dt);
    if (i > 30) {
      if (r.tremblement > maxTrembFin) maxTrembFin = r.tremblement;
      const errY = Math.abs(r.nyLisse - 0.5);
      if (errY > maxDeriveNy) maxDeriveNy = errY;
    }
  }
  assert.ok(
    maxTrembFin > 0.35,
    `Un tremblement 6,5 Hz ±0,015 doit dépasser 0.35, obtenu ${maxTrembFin.toFixed(4)}`
  );
  assert.ok(
    maxDeriveNy < 0.008,
    `La position intentionnelle lissée nyLisse doit rester stable (±0.008), dérive ${maxDeriveNy.toFixed(4)}`
  );
});

test('tactile : geste 1 — caresse laminaire vs rebrousse-poil (Kolmogorov)', () => {
  const dt = 1 / 60;
  const sys = new SystemeTactile();

  // Descente dans le sens de la pluie (ny augmente => vy monde négatif = aligné avec flux {0, -1})
  sys.pointerDown(1, 0.5, 0.12, 0);
  let etat = null;
  for (let i = 1; i <= 75; i++) {
    const t = i * dt;
    const ny = 0.12 + (i / 75) * 0.72;
    sys.pointerMove(1, 0.5, ny, t);
    etat = sys.pas(dt, t, { vx: 0, vy: -1 });
  }
  assert.ok(etat.laminarite > 0.45, `Attendu laminarite > 0.45, obtenu ${etat.laminarite.toFixed(3)}`);
  assert.ok(etat.turbulence < 0.1, `Attendu turbulence < 0.1 en caresse, obtenu ${etat.turbulence.toFixed(3)}`);
  assert.equal(etat.gesteDominant, 'caresse');
  sys.pointerUp(1, 0.76);

  // Remontée à contre-courant de la pluie (rebrousse-poil)
  sys.reinitialiser();
  sys.pointerDown(2, 0.5, 0.88, 1.0);
  for (let i = 1; i <= 75; i++) {
    const t = 1.0 + i * dt;
    const ny = 0.88 - (i / 75) * 0.72;
    sys.pointerMove(2, 0.5, ny, t);
    etat = sys.pas(dt, t, { vx: 0, vy: -1 });
  }
  assert.ok(etat.turbulence > 0.45, `Attendu turbulence > 0.45 à contre-courant, obtenu ${etat.turbulence.toFixed(3)}`);
  assert.ok(etat.laminarite < 0.1, `Attendu laminarite < 0.1 à contre-courant, obtenu ${etat.laminarite.toFixed(3)}`);
  assert.equal(etat.gesteDominant, 'turbulence');
});

test('tactile : gestes 2 & 3 — chaleur Boltzmann, puits de gravité et fronde harmonique', () => {
  const dt = 1 / 60;
  const sys = new SystemeTactile();
  sys.pointerDown(1, 0.48, 0.52, 0);

  // Après 0,65 s immobile : chaleur active, gravité pas encore déclenchée (< 0,85 s)
  let etat = null;
  for (let i = 1; i <= 39; i++) {
    etat = sys.pas(dt, i * dt);
  }
  assert.ok(etat.chaleur > 0.2, `Chaleur Boltzmann attendue > 0.2 à 0,65 s, obtenu ${etat.chaleur.toFixed(3)}`);
  assert.ok(etat.masseGravite < 0.05, `Gravité ne doit pas encore être active à 0,65 s, obtenu ${etat.masseGravite.toFixed(3)}`);

  // Poursuivre jusqu'à 2,1 s : le puits de gravité se creuse
  for (let i = 40; i <= 126; i++) {
    etat = sys.pas(dt, i * dt);
  }
  assert.ok(etat.masseGravite >= 0.45, `Masse gravitationnelle attendue >= 0.45 à 2,1 s, obtenu ${etat.masseGravite.toFixed(3)}`);
  assert.equal(etat.puits.actif, true);
  assert.equal(etat.gesteDominant, 'gravite');

  // Relâcher déclenche une fronde one-shot
  sys.pointerUp(1, 127 * dt);
  const etatFronde = sys.pas(dt, 127 * dt);
  assert.ok(etatFronde.fronde, 'Le relâchement d’un puits de gravité doit émettre une fronde');
  assert.ok(etatFronde.fronde.force >= 0.32);

  // Pas suivant : la fronde one-shot est consommée
  const etatApres = sys.pas(dt, 128 * dt);
  assert.equal(etatApres.fronde, null);
});

test('tactile : une main qui tremble au repos reste capable de chauffer et former un puits', () => {
  const dt = 1 / 60;
  const sys = new SystemeTactile();
  sys.pointerDown(1, 0.5, 0.5, 0);
  let etat = null;
  for (let i = 1; i <= 120; i++) {
    const t = i * dt;
    const nx = 0.5 + 0.015 * Math.sin(2 * Math.PI * 6.5 * t);
    const ny = 0.5 + 0.015 * Math.cos(2 * Math.PI * 6.5 * t);
    sys.pointerMove(1, nx, ny, t);
    etat = sys.pas(dt, t);
  }
  assert.ok(etat.tremblement > 0.35, `Tremblement attendu > 0.35, obtenu ${etat.tremblement.toFixed(3)}`);
  assert.ok(etat.chaleur > 0.5, `Chaleur attendue > 0.5 malgré tremblement, obtenu ${etat.chaleur.toFixed(3)}`);
  assert.ok(etat.masseGravite > 0.35, `Puits attendu > 0.35 malgré tremblement, obtenu ${etat.masseGravite.toFixed(3)}`);
});

test('tactile : geste 4 — fente / mitose contrapuntique sur balayage rapide et anti-rebond', () => {
  const dt = 1 / 60;
  const sys = new SystemeTactile();
  sys.pointerDown(1, 0.18, 0.5, 0);

  let fenteCapturee = null;
  for (let i = 1; i <= 14; i++) {
    const t = i * dt;
    const nx = 0.18 + (i / 14) * 0.56; // dist 0.56 en 0.23 s (~2.4 u/s)
    sys.pointerMove(1, nx, 0.52, t);
    const etat = sys.pas(dt, t);
    if (etat.fente?.nouvelle) fenteCapturee = etat.fente;
  }
  sys.pointerUp(1, 15 * dt);

  assert.ok(fenteCapturee, 'Un balayage vif >= 0.30 en < 0.42 s doit déclencher une mitose');
  const normPerp = Math.hypot(fenteCapturee.nxPerp, fenteCapturee.nyPerp);
  assert.ok(Math.abs(normPerp - 1) < 1e-4, `Normale de fente unitaire attendue, obtenu ${normPerp}`);
  assert.ok(fenteCapturee.force >= 0.4);

  // Anti-rebond 0,45 s : un second balayage immédiat à t = 0.30 s ne doit pas re-déclencher
  sys.pointerDown(2, 0.2, 0.5, 0.30);
  let secondeNouvelle = false;
  for (let i = 1; i <= 10; i++) {
    const t = 0.30 + i * dt;
    sys.pointerMove(2, 0.2 + (i / 10) * 0.5, 0.5, t);
    const etat = sys.pas(dt, t);
    if (etat.fente?.nouvelle) secondeNouvelle = true;
  }
  assert.equal(secondeNouvelle, false, 'L’anti-rebond 0,45 s doit empêcher une double mitose immédiate');
});

test('tactile : geste 5 — dilatation spectrale α et torsion (2 doigts + molette)', () => {
  const dt = 1 / 60;
  const sys = new SystemeTactile({ alphaInitial: 1.0 });

  // Deux doigts s'écartent et pivotent de 30°
  sys.pointerDown(1, 0.4, 0.5, 0);
  sys.pointerDown(2, 0.6, 0.5, 0);
  const etat1 = sys.pas(dt, dt);
  assert.equal(etat1.nbPointeurs, 2);

  // Écartement ×1,75 et rotation
  sys.pointerMove(1, 0.33, 0.56, 2 * dt);
  sys.pointerMove(2, 0.67, 0.44, 2 * dt);
  const etat2 = sys.pas(dt, 2 * dt);
  assert.ok(etat2.alpha > 1.35 && etat2.alpha <= 1.95, `α attendu dilaté > 1.35, obtenu ${etat2.alpha.toFixed(3)}`);
  assert.ok(Math.abs(etat2.torsion) > 0.1, `Torsion attendue non nulle, obtenu ${etat2.torsion.toFixed(3)}`);
  assert.equal(etat2.gesteDominant, 'dilatation');

  // Molette vers le bas réduit α en restant dans [0.65, 1.95]
  const alphaAvant = sys.alpha;
  sys.molette(120);
  assert.ok(sys.alpha < alphaAvant && sys.alpha >= 0.65);

  // Vérification aimantation douce près de φ
  const sysPhi = new SystemeTactile({ alphaInitial: PHI - 0.01 });
  sysPhi.molette(-0.1);
  assert.ok(Math.abs(sysPhi.alpha - PHI) < 0.015);
});

test('turing : GrilleTuringSpectrale stable sur 300 pas sans NaN et couplée en barycentre', () => {
  const grille = new GrilleTuringSpectrale();
  grille.deposerCatalyseur(0.22, 0.5, 0.12, 0.9);

  for (let i = 0; i < 300; i++) {
    grille.pas(1 / 60);
  }

  for (let i = 0; i < grille.taille; i++) {
    assert.ok(Number.isFinite(grille.u[i]) && grille.u[i] >= 0 && grille.u[i] <= 1, `u[${i}] hors bornes`);
    assert.ok(Number.isFinite(grille.v[i]) && grille.v[i] >= 0 && grille.v[i] <= 1, `v[${i}] hors bornes`);
  }

  const prof = grille.profilSpectral(16);
  assert.equal(prof.poids.length, 16);
  assert.ok(prof.activiteMoyenne > 0.02, `Activité moyenne trop faible : ${prof.activiteMoyenne}`);
  assert.ok(prof.rugositeChimique > 0.01, `Rugosité chimique trop faible : ${prof.rugositeChimique}`);
  for (let k = 0; k < 16; k++) {
    assert.ok(Number.isFinite(prof.poids[k]) && prof.poids[k] >= 0.05 && prof.poids[k] <= 1.0);
  }

  // Comparer dépôt à gauche vs dépôt à droite sur une grille vierge
  const gGauche = new GrilleTuringSpectrale();
  gGauche.u.fill(1); gGauche.v.fill(0);
  gGauche.deposerCatalyseur(0.18, 0.5, 0.1, 0.9);
  for (let i = 0; i < 25; i++) gGauche.pas(1 / 60);

  const gDroite = new GrilleTuringSpectrale();
  gDroite.u.fill(1); gDroite.v.fill(0);
  gDroite.deposerCatalyseur(0.82, 0.5, 0.1, 0.9);
  for (let i = 0; i < 25; i++) gDroite.pas(1 / 60);

  assert.ok(
    gGauche.profilSpectral(16).barycentreX < gDroite.profilSpectral(16).barycentreX - 0.3,
    'Le barycentre spectral doit suivre la position du catalyseur déposé'
  );
});

test('aéronef : projection modale et contrepoint miroir garantissent zéro fausse note', () => {
  const modes = [
    { tonique: 2, nom: 'dorien' },
    { tonique: 9, nom: 'lydien' },
    { tonique: 4, nom: 'éolien' },
    { tonique: 7, nom: 'pentatonique' },
  ];

  for (const m of modes) {
    const gamme = new Set(gammeMode(m.tonique, m.nom, 45, 76));
    assert.ok(gamme.size >= 10);
    for (let i = 0; i <= 50; i++) {
      const ny = i / 50;
      const h = hauteurModalePourY(ny, m.tonique, m.nom, 45, 76);
      assert.ok(gamme.has(h.midi), `Note ${h.midi} hors gamme ${m.nom}`);
      assert.ok(Number.isFinite(h.hz) && h.hz > 80 && h.hz < 1200);

      const miroir = hauteurMitoseMiroir(h.midi, m.tonique, m.nom, 45, 76);
      assert.ok(gamme.has(miroir.midi), `Note miroir ${miroir.midi} hors gamme ${m.nom}`);
      assert.notEqual(miroir.midi, h.midi, `Le contrepoint miroir doit différer de la note principale (${h.midi})`);
    }
  }
});

test('une mitose de 0,32 en 0,40 s est reconnue même à vitesse constante', () => {
  const sys = new SystemeTactile();
  sys.pointerDown(1, 0.1, 0.5, 0);
  for (let i = 1; i <= 20; i++) sys.pointerMove(1, 0.1 + i * 0.016, 0.5, i * 0.02);
  assert.ok(sys.pas(0.02, 0.40).fente?.nouvelle);
});

test('la pince conserve sa hauteur quand le troisième doigt remplace le premier', () => {
  const sys = new SystemeTactile();
  sys.pointerDown(1, 0.1, 0.5, 0);
  sys.pointerDown(2, 0.5, 0.5, 0);
  sys.pointerMove(2, 0.65, 0.5, 0.1);
  const alpha = sys.alpha;
  sys.pointerDown(3, 0.7, 0.7, 0.2);
  sys.pointerUp(1, 0.3);
  sys.pointerMove(3, 0.7, 0.7, 0.4);
  assert.equal(sys.alpha, alpha);
  assert.equal(sys.torsion, 0);
});

test('les petits crans de molette produisent la même dilatation que leur somme', () => {
  const petits = new SystemeTactile();
  const grand = new SystemeTactile();
  for (let i = 0; i < 20; i++) petits.molette(-5);
  assert.ok(Math.abs(petits.alpha - grand.molette(-100)) < 1e-10);
  assert.ok(petits.alpha > 1.04);
});

test('un balayage garde la même force avec plusieurs mouvements par pas de scène', () => {
  function balayer(avecIntermediaires) {
    const sys = new SystemeTactile();
    sys.pointerDown(1, 0.1, 0.5, 0);
    for (let i = 1; i <= 4; i++) {
      const debutX = 0.1 + (i - 1) * 0.08;
      if (avecIntermediaires) sys.pointerMove(1, debutX + 0.05, 0.5, (i - 1) * 0.05);
      sys.pointerMove(1, debutX + 0.08, 0.5, i * 0.05);
    }
    const p = sys.pointeurs.get(1);
    return { vitesse: p.vx, distance: p.distParcourue, force: sys.pas(0.05, 0.20).fente.force };
  }

  assert.deepEqual(balayer(true), balayer(false));
});
