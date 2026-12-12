// « Un rien » — la machine à clinamen. Des colonnes de traits tombent, parallèles et muettes. La main en écarte
// un : la rencontre sonne, et ce possible s'alourdit. Quand la main se retire, la page compile le texte de la loi
// ainsi pesée et joue la suite, qui refroidit en quarante secondes jusqu'au possible le plus lourd, puis se tait.
// Aucun réglage à l'écran : les poids et la température se lisent dans la pluie, puis dans le texte.

import { compiler } from '../langue/compile.js';
import { parserNote } from '../solfege.js';
import { MoteurSon } from '../son/moteur.js';
import { HAUTEURS, creerEtat, toucher, toucherVide, chauffer, refroidir, taper, temperatureDe, ecrireLoi, viser } from './loi.js';
import { jouerSuite } from './suite.js';
import { creerPluie } from './pluie.js';
import { adresseEcrire, deposerDansEcrire, nomFichier } from './portes.js';

// La construction écrit la version ; sans elle, la page est le gabarit, servi tel quel par le studio.
const CONSTRUITE = typeof __CLINAMEN_VERSION__ !== 'undefined';
const VERSION = CONSTRUITE ? __CLINAMEN_VERSION__ : 'dev';

// La main s'est retirée quand elle n'a rien fait depuis ce temps.
const REPOS_MS = 2600;
// Agiter : des allers-retours rapprochés. Un revirement se compte après ce chemin, en pixels ; à partir du
// troisième d'une série où chacun suit le précédent d'aussi près, chaque revirement chauffe d'autant. Un geste qui
// dépasse sa cible et y revient fait un revirement, parfois deux : il ne chauffe pas.
const REVIREMENT_PX = 12;
const REVIREMENT_MS = 350;
const REVIREMENTS_AVANT_CHALEUR = 3;
const CHALEUR_PAR_REVIREMENT = 0.1;

// La note que la main fait sonner sur chaque colonne : une ligne de la langue, compilée comme toute partition
// (le verre, « dévie 0 » : la note écrite, sans écart).
const NOTES = HAUTEURS.map((hauteur) => compiler(`à 0s verre ${hauteur} force 0.5 dévie 0`).evenements[0]);
const COLONNE_DE_MIDI = new Map(HAUTEURS.map((hauteur, i) => [parserNote(hauteur).midi, i]));

function demarrer() {
  const canvas = document.getElementById('pluie');
  if (!canvas) return;
  const motEl = document.querySelector('.mot');
  const gesteEl = document.querySelector('.geste');
  const versoEl = document.querySelector('.verso');
  const loiEl = document.querySelector('.loi');
  const avisEl = document.querySelector('.avis');
  const porteEcrire = document.querySelector('[data-act="ecrire"]');
  const porteFichier = document.querySelector('[data-act="telecharger"]');

  const reduit = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || false;
  const pluie = creerPluie(canvas, { colonnes: HAUTEURS.length, reduit });
  const etat = creerEtat();

  // attente : rien n'a été touché · main : la main joue · accord : le texte est compilé, le moteur s'accorde ·
  // suite : la machine joue seule · tu : la suite est finie
  let phase = 'attente';
  let audio = null;
  // La loi telle que la main l'a laissée : { texte }, dès que la main se retire ; puis { texte, compile,
  // ordonnanceur }, une fois le moteur accordé.
  let suite = null;
  let idSuite = 0;
  let minuterie = null;
  let tiragesVus = 0;

  porteEcrire.href = adresseEcrire(window.location.pathname, { construite: CONSTRUITE });

  function assurerAudio() {
    if (!audio) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return null;
      const ctx = new AudioCtor();
      const moteur = new MoteurSon(ctx, { espace: 'cathedrale' });
      audio = { ctx, moteur };
      // Les quinze verres s'accordent d'avance, pour que le premier toucher sonne sans attendre.
      moteur.preparer(NOTES, { ceder: true });
    }
    if (audio.ctx.state === 'suspended') audio.ctx.resume();
    return audio;
  }

  function montrerVerso(visible) {
    versoEl.hidden = !visible;
    if (!visible) avisEl.hidden = true;
  }

  // Tout geste : la suite en cours se tait, le verso se retire, et le repos se compte de nouveau.
  function geste() {
    idSuite++;
    if (suite?.ordonnanceur) suite.ordonnanceur.arreter();
    suite = null;
    phase = 'main';
    montrerVerso(false);
    gesteEl.classList.add('passe');
    clearTimeout(minuterie);
    minuterie = setTimeout(retirer, REPOS_MS);
  }

  function sonner(colonne) {
    const a = assurerAudio();
    if (!a) return;
    const pan = ((colonne + 0.5) / HAUTEURS.length) * 1.3 - 0.65;
    a.moteur.jouer({ ...NOTES[colonne], params: { ...NOTES[colonne].params, pan } }, a.ctx.currentTime + 0.008);
  }

  function devierColonne(colonne, y = null, sens = 0) {
    geste();
    sonner(colonne);
    pluie.ecarter(colonne, y, sens);
  }

  // La main se retire : la page compile le texte de la loi, tel quel, et le joue. Ce texte est le seul objet :
  // c'est lui qui s'affiche, lui qui se télécharge, lui qui passe à « Écrire ».
  async function retirer() {
    clearTimeout(minuterie);
    const a = assurerAudio();
    if (!a || phase === 'attente') return;
    const monId = ++idSuite;
    if (suite?.ordonnanceur) suite.ordonnanceur.arreter();
    // Le texte est fixé ici, avant toute attente : les portes rendent celui-là, et aucun autre.
    const texte = ecrireLoi(etat);
    suite = { texte };
    phase = 'accord';
    // La chaleur de la main est passée dans le texte (« température T→0 ») : la suite la dépense.
    etat.chaleur = 0;
    loiEl.textContent = texte;
    montrerVerso(true);
    const lancee = await jouerSuite({
      ctx: a.ctx,
      moteur: a.moteur,
      texte,
      poursuivre: () => monId === idSuite,
      onFin: () => { if (monId === idSuite) phase = 'tu'; },
    });
    if (monId !== idSuite) return;
    suite = { texte, ...lancee };
    tiragesVus = 0;
    phase = lancee.ordonnanceur ? 'suite' : 'tu';
  }

  // --- La main ---

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    const boite = canvas.getBoundingClientRect();
    const x = e.clientX - boite.left;
    const y = e.clientY - boite.top;
    const colonne = viser(x, pluie.largeur());
    if (colonne >= 0) {
      toucher(etat, colonne);
      devierColonne(colonne, y, Math.sign(x - pluie.xDe(colonne)));
    } else {
      assurerAudio();
      toucherVide(etat);
      geste();
      pluie.taire(x, y);
    }
  });

  // Certains navigateurs n'ouvrent le son qu'au doigt levé : la note attend alors ce moment-là.
  canvas.addEventListener('pointerup', () => {
    if (audio?.ctx.state === 'suspended') audio.ctx.resume();
  });

  // Agiter : la main (ou la souris) va et vient. Un seul mouvement, même ample, ne chauffe pas.
  // Chaque axe compte ses propres revirements : un seul mouvement en biais, qui les retourne tous les deux d'un
  // coup, n'est pas une agitation.
  const va = { x: null, y: null, cumul: { x: 0, y: 0 }, sens: { x: 0, y: 0 }, dernier: { x: -Infinity, y: -Infinity }, serie: { x: 0, y: 0 } };
  function suivre(axe, delta, maintenant) {
    va.cumul[axe] += delta;
    if (Math.abs(va.cumul[axe]) < REVIREMENT_PX) return;
    const sens = Math.sign(va.cumul[axe]);
    va.cumul[axe] = 0;
    if (va.sens[axe] !== 0 && sens !== va.sens[axe]) {
      va.serie[axe] = maintenant - va.dernier[axe] < REVIREMENT_MS ? va.serie[axe] + 1 : 1;
      va.dernier[axe] = maintenant;
      // Sans son ouvert, la page attend encore son premier geste : agiter seul n'ouvre rien.
      if (audio && va.serie[axe] >= REVIREMENTS_AVANT_CHALEUR) {
        chauffer(etat, CHALEUR_PAR_REVIREMENT);
        geste();
      }
    }
    va.sens[axe] = sens;
  }
  window.addEventListener('pointermove', (e) => {
    // Sur une porte, la main ne joue pas : elle choisit.
    if (e.target instanceof Element && e.target.closest('.portes')) {
      leverLaMain();
      return;
    }
    if (va.x !== null) {
      suivre('x', e.clientX - va.x, e.timeStamp);
      suivre('y', e.clientY - va.y, e.timeStamp);
    }
    va.x = e.clientX;
    va.y = e.clientY;
  });
  function leverLaMain() {
    va.x = null;
    va.y = null;
  }
  window.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') leverLaMain(); });
  window.addEventListener('pointercancel', leverLaMain);

  // Épeler : chaque lettre dévie sa colonne ; le mot devient le titre, son hachage la graine.
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
    const surUnePorte = document.activeElement === porteEcrire || document.activeElement === porteFichier;
    if (surUnePorte && (e.key === ' ' || e.key === 'Enter')) return;
    const colonne = taper(etat, e.key);
    motEl.textContent = etat.mot;
    if (colonne >= 0) devierColonne(colonne);
  });

  // --- Les deux portes ---

  const texteCourant = () => suite?.texte ?? ecrireLoi(etat);

  porteFichier.addEventListener('click', () => {
    const texte = texteCourant();
    const url = URL.createObjectURL(new Blob([texte], { type: 'text/plain;charset=utf-8' }));
    const lien = document.createElement('a');
    lien.href = url;
    lien.download = nomFichier(compiler(texte).meta?.titre);
    lien.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  porteEcrire.addEventListener('click', (e) => {
    try {
      deposerDansEcrire(localStorage, texteCourant());
    } catch {
      // Le navigateur ne garde rien d'une page à l'autre : mieux vaut le dire que d'ouvrir « Écrire » sur autre chose.
      e.preventDefault();
      avisEl.textContent = 'Ce navigateur ne garde pas la loi d’une page à l’autre. Téléchargez-la, puis choisissez « Ouvrir » dans Écrire.';
      avisEl.hidden = false;
    }
  });

  // --- La pluie ---

  window.addEventListener('resize', () => pluie.redimensionner());

  // La température que la pluie montre : celle de la main, puis celle du dernier tirage passé, puis zéro.
  function temperatureVisible() {
    if (phase === 'tu') return 0;
    if (phase !== 'suite' || !suite?.ordonnanceur) return temperatureDe(etat);
    return suite.compile.tirages[Math.max(0, tiragesVus - 1)].temperature;
  }

  let dernierMs = performance.now();
  function image(maintenant) {
    requestAnimationFrame(image);
    const dt = Math.min(0.08, Math.max(0, (maintenant - dernierMs) / 1000));
    dernierMs = maintenant;
    if (phase === 'main') refroidir(etat, dt);

    if (phase === 'suite' && suite?.ordonnanceur) {
      // Chaque événement paraît à l'instant où il sonne : une note tirée écarte sa colonne, un fantôme du halo
      // murmure sur la sienne, un silence tiré fait un rond dans le vide.
      for (const evt of suite.ordonnanceur.extraireVisuels()) {
        const colonne = COLONNE_DE_MIDI.get(Math.round(evt.notes?.[0]?.midi));
        if (colonne === undefined) continue;
        if (evt.halo) pluie.murmurer(colonne);
        else pluie.ecarter(colonne);
      }
      const t = suite.ordonnanceur.tempsCourant();
      const tirages = suite.compile.tirages;
      while (tiragesVus < tirages.length && tirages[tiragesVus].t <= t) {
        if (tirages[tiragesVus].valeur === '_') pluie.taire();
        tiragesVus++;
      }
    }
    pluie.dessiner({ poids: etat.poids, silence: etat.silence, temperature: temperatureVisible() }, dt);
  }
  requestAnimationFrame(image);

  // Pour les tests navigateur : l'état, en lecture seule, et la main qui se retire sans attendre.
  window.UN_RIEN._etat = () => ({
    phase,
    poids: [...etat.poids],
    silence: etat.silence,
    chaleur: etat.chaleur,
    mot: etat.mot,
    texte: texteCourant(),
    evenements: suite?.compile?.evenements.length ?? 0,
    joues: suite?.ordonnanceur?.cursor ?? 0,
  });
  window.UN_RIEN._retirer = retirer;
}

window.UN_RIEN = { version: VERSION };

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer);
else demarrer();
