// Écran 1 : Ouverture — le vide parallèle avant le premier écart.
// Le premier geste déverrouille l'audio et déclenche une première cloche ré5 déviée + collision.

import { midiVersHz } from '../solfege.js';

export function monterOuverture(conteneur, app) {
  const el = document.createElement('section');
  el.className = 'ecran ouverture';
  el.setAttribute('aria-label', 'Ouverture');
  el.innerHTML = `
    <p class="ouverture-titre">CLINAMEN — machine à dévier</p>
    <p class="ouverture-phrase">Les atomes tombent dans le vide, parallèles.<br>Rien ne se rencontre.</p>
    <p class="ouverture-appel">Touchez pour dévier.</p>
  `;
  conteneur.appendChild(el);

  let declenche = false;
  let demonte = false;
  let t1 = null;
  let t2 = null;
  let t3 = null;
  let t4 = null;

  app.scene.particules.etat.clinamen = 0.02;
  app.scene.particules.etat.noirBlanc = 0;
  app.scene.particules.etat.briquets = 0;

  requestAnimationFrame(() => {
    el.classList.add('actif');
    t1 = setTimeout(() => el.classList.add('visible'), 120);
    t2 = setTimeout(() => el.classList.add('pret'), 1100);
  });

  async function devier(nx = 0.5, ny = 0.48) {
    if (declenche) return;
    declenche = true;

    const { ctx, moteur } = await app.assurerAudio('cathedrale');
    if (demonte) return;
    const maintenant = ctx.currentTime + 0.02;

    // Première cloche ré5 légèrement déviée + collision verre
    const midiCloche = 74.18; // ré5 + 18 cents
    const evtCloche = {
      t: 0,
      dur: 5.5,
      organe: 'cloche',
      notes: [{ nom: 'ré5+18c', midi: midiCloche, hz: midiVersHz(midiCloche), cents: 18, dt: 0, devie: true }],
      params: { force: 0.72, resonance: 1.15, pan: (nx * 2 - 1) * 0.6 },
      ecart: { cents: 18, dt: 0, devie: true, collision: false, parent: null },
    };
    const midiCol = midiCloche + 7; // quinte juste
    const evtCol = {
      t: 0.18,
      dur: 3.5,
      organe: 'verre',
      notes: [{ nom: 'la5', midi: midiCol, hz: midiVersHz(midiCol), cents: 0, dt: 0, devie: true }],
      params: { force: 0.45, resonance: 1.0, pan: -(nx * 2 - 1) * 0.5 },
      ecart: { cents: 0, dt: 0, devie: true, collision: true, parent: 'ouverture' },
    };

    moteur.jouer(evtCloche, maintenant);
    moteur.jouer(evtCol, maintenant + 0.18);

    app.scene.particules.etat.clinamen = 0.35;
    app.scene.particules.definirPointeur(nx, ny, true);
    app.scene.particules.injecterEvenement(evtCloche, app.tempsScene());
    t3 = setTimeout(() => {
      if (demonte) return;
      app.scene.particules.injecterEvenement(evtCol, app.tempsScene());
      app.scene.particules.definirPointeur(nx, ny, false);
    }, 180);

    el.classList.remove('actif');
    t4 = setTimeout(() => {
      if (demonte) return;
      app.naviguer('repertoire');
    }, 820);
  }

  function onPointerDown(e) {
    const nx = e.clientX / Math.max(1, window.innerWidth);
    const ny = e.clientY / Math.max(1, window.innerHeight);
    devier(nx, ny);
  }

  function onKeyDown(e) {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      devier(0.5, 0.48);
    }
  }

  el.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('keydown', onKeyDown);

  return function demonter() {
    demonte = true;
    clearTimeout(t1);
    clearTimeout(t2);
    clearTimeout(t3);
    clearTimeout(t4);
    el.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('keydown', onKeyDown);
    el.remove();
  };
}
